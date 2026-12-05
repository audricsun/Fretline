use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{anyhow, Result as AnyResult};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use uuid::Uuid;

use crate::library::{inspect, scan, store};
use crate::model::{
    DemoManifestEntry, FileInspection, LibraryEntry, LibrarySyncResult, MidiFolderInfo,
    StoredLibrary,
};
use crate::paths;

const LIBRARY_METADATA_VERSION: u32 = 6;

fn read_demo_manifest(app: &AppHandle) -> Vec<DemoManifestEntry> {
    let path = match paths::demos_dir(app) {
        Ok(directory) => directory.join("manifest.json"),
        Err(_) => return Vec::new(),
    };
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

fn apply_inspection(entry: &mut LibraryEntry, inspection: FileInspection) {
    if inspection.bpm.is_some() {
        entry.bpm = inspection.bpm;
    }
    if inspection.duration.is_some() {
        entry.duration = inspection.duration;
    }
    if inspection.key.is_some() {
        entry.key = inspection.key;
    }
    if inspection.time_signature.is_some() {
        entry.time_signature = inspection.time_signature;
    }
    if inspection.note_count.is_some() {
        entry.note_count = inspection.note_count;
    }
    if inspection.difficulty_stars.is_some() {
        entry.difficulty_stars = inspection.difficulty_stars;
    }
    if inspection.has_position_info.is_some() {
        entry.has_position_info = inspection.has_position_info;
    }
    if inspection.instrument_hint.is_some() {
        entry.instrument_hint = inspection.instrument_hint;
    }
    if inspection.format.is_some() {
        entry.format = inspection.format;
    }
    if inspection.capo.is_some() {
        entry.capo = inspection.capo;
    }
}

fn entry_path(entry: &LibraryEntry) -> PathBuf {
    if entry.auto_synced == Some(true) {
        if let Some(path) = entry.source_path.as_ref() {
            return PathBuf::from(path);
        }
    }
    store::stored_import_path(&entry.id, entry.file_name.as_deref())
}

fn demo_entries(app: &AppHandle) -> Vec<LibraryEntry> {
    let demos = read_demo_manifest(app);
    let directory = paths::demos_dir(app).unwrap_or_else(|_| PathBuf::from("."));
    demos
        .into_iter()
        .map(|demo| {
            let mut entry = LibraryEntry {
                id: demo.id,
                kind: "demo".to_string(),
                title: demo.title,
                subtitle: demo.subtitle,
                description: Some(demo.description),
                bpm: Some(demo.bpm),
                key: Some(demo.key),
                time_signature: Some(demo.time_signature),
                format: Some("midi".to_string()),
                has_position_info: Some(false),
                instrument_hint: Some("guitar".to_string()),
                ..Default::default()
            };
            let path = directory.join(&demo.file);
            if let Ok(inspection) = inspect::inspect_file(&path) {
                apply_inspection(&mut entry, inspection);
            }
            entry
        })
        .collect()
}

fn build_entries(app: &AppHandle, store: &StoredLibrary) -> Vec<LibraryEntry> {
    let mut imports = store.imports.clone();
    for entry in &mut imports {
        if entry.difficulty_stars.is_some() && entry.has_position_info.is_some() {
            continue;
        }
        let path = entry_path(entry);
        if !path.exists() {
            continue;
        }
        if let Ok(inspection) = inspect::inspect_file(&path) {
            apply_inspection(entry, inspection);
        }
    }

    let mut entries = demo_entries(app);
    entries.extend(imports);
    entries
}

fn sync_midi_folder(app: &AppHandle) -> AnyResult<LibrarySyncResult> {
    let mut store = store::read_store();
    let folder = scan::resolve_midi_folder(&store);
    let files = scan::find_midi_files(&folder);
    let folder_name = folder
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("Fretline")
        .to_string();

    let mut prior_by_path: HashMap<String, LibraryEntry> = store
        .imports
        .iter()
        .filter(|entry| entry.auto_synced == Some(true) && entry.source_path.is_some())
        .map(|entry| (entry.source_path.clone().unwrap_or_default(), entry.clone()))
        .collect();

    let mut folder_entries = Vec::new();
    for file_path in &files {
        let metadata = match fs::metadata(file_path) {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };
        let source_path = file_path.to_string_lossy().into_owned();
        let prior = prior_by_path.get(&source_path).cloned();

        if let Some(prior) = prior.as_ref() {
            let unchanged = prior.metadata_version == Some(LIBRARY_METADATA_VERSION)
                && prior.file_size == Some(metadata.len())
                && prior.file_mtime_ms == Some(scan::file_mtime_ms(&metadata));
            if unchanged && prior.difficulty_stars.is_some() && prior.has_position_info.is_some() {
                folder_entries.push(prior.clone());
                prior_by_path.remove(&source_path);
                continue;
            }
        }

        let inspection = match inspect::inspect_file(file_path) {
            Ok(inspection) => inspection,
            Err(error) => {
                if scan::is_guitar_pro(file_path) {
                    eprintln!(
                        "[library] using fallback metadata for {}: {error}",
                        file_path.display()
                    );
                    FileInspection {
                        format: Some("guitarPro".to_string()),
                        has_position_info: None,
                        instrument_hint: Some("guitar".to_string()),
                        capo: Some(0),
                        ..Default::default()
                    }
                } else {
                    eprintln!("[library] skipped {}: {error}", file_path.display());
                    continue;
                }
            }
        };
        let is_guitar_pro = inspection.format.as_deref() == Some("guitarPro");
        let track_name = inspection.track_name.clone();
        let file_name = file_path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or_default()
            .to_string();

        let mut entry = LibraryEntry {
            id: scan::folder_file_id(file_path),
            kind: "import".to_string(),
            title: scan::strip_library_name(&file_name),
            subtitle: if is_guitar_pro {
                match track_name.as_deref() {
                    Some(track) if !track.is_empty() => format!("Guitar Pro · {track}"),
                    _ => "Guitar Pro".to_string(),
                }
            } else {
                format!("MIDI folder · {folder_name}")
            },
            file_name: Some(file_name),
            source_path: Some(source_path.clone()),
            auto_synced: Some(true),
            metadata_version: Some(LIBRARY_METADATA_VERSION),
            file_size: Some(metadata.len()),
            file_mtime_ms: Some(scan::file_mtime_ms(&metadata)),
            imported_at: prior.as_ref().and_then(|entry| entry.imported_at),
            description: if is_guitar_pro {
                Some(String::new())
            } else {
                Some(
                    "Scanned from your MIDI folder on startup. Drop a .mid file into the folder to add it to the library."
                        .to_string(),
                )
            },
            ..Default::default()
        };
        if entry.imported_at.is_none() {
            entry.imported_at = Some(scan::now_ms());
        }
        apply_inspection(&mut entry, inspection);
        folder_entries.push(entry);
        prior_by_path.remove(&source_path);
    }

    let manual_imports: Vec<LibraryEntry> = store
        .imports
        .iter()
        .filter(|entry| entry.auto_synced != Some(true))
        .cloned()
        .collect();
    store.imports = manual_imports;
    store.imports.extend(folder_entries.iter().cloned());
    store.midi_folder = Some(folder.to_string_lossy().into_owned());

    let entries = build_entries(app, &store);
    store::write_store(&store)?;

    Ok(LibrarySyncResult {
        entries,
        folder: scan::folder_info(&folder, folder_entries.len()),
    })
}

fn import_file(app: &AppHandle, file_path: &Path) -> AnyResult<LibraryEntry> {
    let extension = scan::extension_lower(file_path);
    if !scan::is_supported(file_path) {
        return Err(anyhow!("Only MIDI and Guitar Pro files are supported."));
    }
    paths::ensure_user_dirs()?;

    let inspection = match inspect::inspect_file(file_path) {
        Ok(inspection) => inspection,
        Err(error) if scan::is_guitar_pro(file_path) => {
            eprintln!(
                "[library] using fallback metadata for {}: {error}",
                file_path.display()
            );
            FileInspection {
                format: Some("guitarPro".to_string()),
                has_position_info: None,
                instrument_hint: Some("guitar".to_string()),
                capo: Some(0),
                ..Default::default()
            }
        }
        Err(error) => return Err(error),
    };
    let is_guitar_pro = inspection.format.as_deref() == Some("guitarPro");
    let track_name = inspection.track_name.clone();
    let id = format!("import-{}", Uuid::new_v4());
    let destination = paths::user_library_dir().join(format!("{id}{extension}"));
    fs::copy(file_path, &destination)?;

    let file_name = file_path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or_default()
        .to_string();
    let mut entry = LibraryEntry {
        id,
        kind: "import".to_string(),
        title: scan::strip_library_name(&file_name),
        subtitle: if is_guitar_pro {
            match track_name.as_deref() {
                Some(track) if !track.is_empty() => format!("Guitar Pro · {track}"),
                _ => "Guitar Pro".to_string(),
            }
        } else {
            "Imported MIDI".to_string()
        },
        file_name: Some(file_name),
        imported_at: Some(scan::now_ms()),
        metadata_version: Some(LIBRARY_METADATA_VERSION),
        description: if is_guitar_pro {
            Some(String::new())
        } else {
            Some("Your imported MIDI arrangement.".to_string())
        },
        ..Default::default()
    };
    apply_inspection(&mut entry, inspection);

    let mut store = store::read_store();
    store.imports.insert(0, entry.clone());
    store::write_store(&store)?;
    let _ = app;
    Ok(entry)
}

fn folder_info(app: &AppHandle) -> MidiFolderInfo {
    let store = store::read_store();
    let folder = scan::resolve_midi_folder(&store);
    let count = store
        .imports
        .iter()
        .filter(|entry| entry.auto_synced == Some(true))
        .count();
    let _ = app;
    scan::folder_info(&folder, count)
}

#[tauri::command]
pub async fn library_list(app: AppHandle) -> Result<Vec<LibraryEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut store = store::read_store();
        store.imports.retain(|entry| {
            if entry.auto_synced == Some(true) {
                entry
                    .source_path
                    .as_deref()
                    .map(Path::new)
                    .map(Path::exists)
                    .unwrap_or(false)
            } else {
                entry_path(entry).exists()
            }
        });
        let entries = build_entries(&app, &store);
        let _ = store::write_store(&store);
        entries
    })
    .await
    .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn library_read(app: AppHandle, id: String) -> Result<tauri::ipc::Response, String> {
    tauri::async_runtime::spawn_blocking(move || -> AnyResult<Vec<u8>> {
        let store = store::read_store();
        let path = if let Some(entry) = store.imports.iter().find(|entry| entry.id == id) {
            entry_path(entry)
        } else {
            let demo = read_demo_manifest(&app)
                .into_iter()
                .find(|demo| demo.id == id)
                .ok_or_else(|| anyhow!("That track could not be found."))?;
            paths::demos_dir(&app)?.join(demo.file)
        };
        if !path.exists() {
            return Err(anyhow!("That track file could not be found."));
        }
        Ok(fs::read(path)?)
    })
    .await
    .map_err(|error| error.to_string())?
    .map(tauri::ipc::Response::new)
    .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn library_import_dialog(app: AppHandle) -> Result<Option<LibraryEntry>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Import a MIDI or Guitar Pro file")
        .add_filter(
            "Music files",
            &["mid", "midi", "gp", "gpx", "gp3", "gp4", "gp5"],
        )
        .add_filter("MIDI", &["mid", "midi"])
        .add_filter("Guitar Pro", &["gp", "gpx", "gp3", "gp4", "gp5"])
        .blocking_pick_file();
    let Some(file) = picked else {
        return Ok(None);
    };
    let path = file.into_path().map_err(|error| error.to_string())?;
    tauri::async_runtime::spawn_blocking(move || import_file(&app, &path))
        .await
        .map_err(|error| error.to_string())?
        .map(Some)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn library_import_path(
    app: AppHandle,
    file_path: String,
) -> Result<LibraryEntry, String> {
    tauri::async_runtime::spawn_blocking(move || import_file(&app, Path::new(&file_path)))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn library_remove(id: String) -> Result<(), String> {
    let mut store = store::read_store();
    let entry = store
        .imports
        .iter()
        .find(|entry| entry.id == id)
        .cloned()
        .ok_or_else(|| "That track could not be found.".to_string())?;
    if entry.auto_synced == Some(true) {
        return Err(
            "This track comes from your library folder. Remove the file from the folder instead."
                .to_string(),
        );
    }
    store.imports.retain(|item| item.id != id);
    store::write_store(&store).map_err(|error| error.to_string())?;
    let _ = fs::remove_file(store::stored_import_path(&id, entry.file_name.as_deref()));
    Ok(())
}

#[tauri::command]
pub fn library_folder(app: AppHandle) -> MidiFolderInfo {
    folder_info(&app)
}

#[tauri::command]
pub async fn library_rescan(app: AppHandle) -> Result<LibrarySyncResult, String> {
    tauri::async_runtime::spawn_blocking(move || sync_midi_folder(&app))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn library_choose_folder(app: AppHandle) -> Result<Option<LibrarySyncResult>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Choose your MIDI library folder")
        .blocking_pick_folder();
    let Some(folder) = picked else {
        return Ok(None);
    };
    let folder = folder.into_path().map_err(|error| error.to_string())?;
    let mut store = store::read_store();
    store.midi_folder = Some(folder.to_string_lossy().into_owned());
    store::write_store(&store).map_err(|error| error.to_string())?;
    tauri::async_runtime::spawn_blocking(move || sync_midi_folder(&app))
        .await
        .map_err(|error| error.to_string())?
        .map(Some)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn library_open_folder(_app: AppHandle) -> Result<(), String> {
    let store = store::read_store();
    let folder = scan::resolve_midi_folder(&store);
    fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    open::that(&folder).map_err(|error| error.to_string())
}
