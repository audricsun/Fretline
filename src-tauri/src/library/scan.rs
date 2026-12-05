use std::fs;
use std::path::{Path, PathBuf};

use sha1::{Digest, Sha1};
use walkdir::WalkDir;

use crate::model::{MidiFolderInfo, StoredLibrary};
use crate::paths;

#[allow(dead_code)]
pub const MIDI_EXTENSIONS: &[&str] = &[".mid", ".midi"];
pub const GUITAR_PRO_EXTENSIONS: &[&str] = &[".gp", ".gpx", ".gp3", ".gp4", ".gp5"];
pub const SUPPORTED_EXTENSIONS: &[&str] = &[".mid", ".midi", ".gp", ".gpx", ".gp3", ".gp4", ".gp5"];

pub fn extension_lower(path: &Path) -> String {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| format!(".{}", ext.to_lowercase()))
        .unwrap_or_default()
}

pub fn is_supported(path: &Path) -> bool {
    SUPPORTED_EXTENSIONS.contains(&extension_lower(path).as_str())
}

pub fn is_guitar_pro(path: &Path) -> bool {
    GUITAR_PRO_EXTENSIONS.contains(&extension_lower(path).as_str())
}

pub fn strip_library_name(file_name: &str) -> String {
    let mut title = file_name.to_string();
    loop {
        let lower = title.to_lowercase();
        let Some(extension) = SUPPORTED_EXTENSIONS
            .iter()
            .find(|extension| lower.ends_with(*extension))
        else {
            break;
        };
        title.truncate(title.len() - extension.len());
    }
    let trimmed = title.trim();
    if trimmed.is_empty() {
        file_name.to_string()
    } else {
        trimmed.to_string()
    }
}

pub fn directory_exists(folder: &Path) -> bool {
    fs::metadata(folder)
        .map(|meta| meta.is_dir())
        .unwrap_or(false)
}

pub fn find_midi_files(folder: &Path) -> Vec<PathBuf> {
    let mut files = Vec::new();
    for entry in WalkDir::new(folder)
        .max_depth(5)
        .into_iter()
        .filter_entry(|entry| {
            !entry
                .file_name()
                .to_str()
                .map(|name| name.starts_with('.'))
                .unwrap_or(false)
        })
        .filter_map(|entry| entry.ok())
    {
        if entry.file_type().is_file() && is_supported(entry.path()) {
            files.push(entry.into_path());
        }
    }
    files.sort_by(|a, b| natord::compare(&a.to_string_lossy(), &b.to_string_lossy()));
    files
}

pub fn resolve_midi_folder(store: &StoredLibrary) -> PathBuf {
    if let Some(folder) = store.midi_folder.as_deref() {
        let folder = PathBuf::from(folder);
        if directory_exists(&folder) {
            return folder;
        }
    }

    let mut first_existing = None;
    for candidate in paths::candidate_midi_folders() {
        if !directory_exists(&candidate) {
            continue;
        }
        if first_existing.is_none() {
            first_existing = Some(candidate.clone());
        }
        if !find_midi_files(&candidate).is_empty() {
            return candidate;
        }
    }
    if let Some(folder) = first_existing {
        return folder;
    }

    let fallback = paths::candidate_midi_folders()
        .into_iter()
        .next()
        .unwrap_or_else(|| paths::home_dir().join("Documents").join("Fretline"));
    let _ = fs::create_dir_all(&fallback);
    fallback
}

pub fn folder_info(folder: &Path, count: usize) -> MidiFolderInfo {
    MidiFolderInfo {
        path: folder.to_string_lossy().into_owned(),
        display_path: paths::folder_display_path(folder),
        name: folder
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("Fretline")
            .to_string(),
        count,
    }
}

pub fn folder_file_id(path: &Path) -> String {
    let mut hasher = Sha1::new();
    hasher.update(path.to_string_lossy().as_bytes());
    let digest = hasher.finalize();
    let hex = format!("{digest:x}");
    format!("folder-{}", &hex[..16])
}

pub fn file_mtime_ms(metadata: &fs::Metadata) -> f64 {
    metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis() as f64)
        .unwrap_or(0.0)
}

pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or(0)
}
