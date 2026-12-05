use std::fs;
use std::path::{Component, Path, PathBuf};

use anyhow::{anyhow, Result};
use tauri::{AppHandle, Manager};

/// Electron stored its data under the app name (`Fretline` / `fretline`) next
/// to the platform config/data directory. Tauri's default data dir uses the
/// bundle identifier, so resolve the legacy-compatible path explicitly.
pub fn data_root() -> PathBuf {
    let base = if cfg!(target_os = "linux") {
        dirs::config_dir()
    } else {
        dirs::data_dir()
    }
    .or_else(dirs::home_dir)
    .unwrap_or_else(|| PathBuf::from("."));

    let candidates = [base.join("fretline"), base.join("Fretline")];

    // Prefer the directory that actually holds the Electron library. A fresh
    // Tauri profile may have already created the capitalised directory.
    for candidate in &candidates {
        if candidate.join("library.json").exists() {
            return candidate.clone();
        }
    }
    for candidate in &candidates {
        if candidate.exists() {
            return candidate.clone();
        }
    }

    let root = base.join("Fretline");
    let _ = fs::create_dir_all(&root);
    root
}

pub fn home_dir() -> PathBuf {
    dirs::home_dir().unwrap_or_else(|| PathBuf::from("."))
}

pub fn user_library_dir() -> PathBuf {
    data_root().join("midi")
}

pub fn library_store_path() -> PathBuf {
    data_root().join("library.json")
}

pub fn ensure_user_dirs() -> Result<()> {
    fs::create_dir_all(user_library_dir())?;
    Ok(())
}

pub fn candidate_midi_folders() -> Vec<PathBuf> {
    let home = home_dir();
    vec![
        home.join("Documents").join("Fretline"),
        home.join("Documents").join("Midi-Library"),
        home.join("Music").join("Midi-Library"),
        home.join("Music").join("MIDI"),
        home.join("Music").join("Midi"),
        home.join("Documents").join("MIDI"),
        home.join("Desktop").join("Midi-Library"),
    ]
}

pub fn folder_display_path(folder: &Path) -> String {
    let home = home_dir();
    if let Ok(relative) = folder.strip_prefix(&home) {
        format!("~/{}", relative.to_string_lossy())
    } else {
        folder.to_string_lossy().into_owned()
    }
}

fn dev_resources_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("resources")
}

pub fn resources_dir(app: &AppHandle) -> Result<PathBuf> {
    let dev = dev_resources_dir();
    if cfg!(debug_assertions) && dev.exists() {
        // `CARGO_MANIFEST_DIR/../resources` contains `..`; the asset protocol
        // rejects encoded parent segments, so hand the webview a canonical path.
        return Ok(dev.canonicalize().unwrap_or(dev));
    }
    app.path()
        .resource_dir()
        .map_err(|error| anyhow!("could not resolve resource dir: {error}"))
}

pub fn demos_dir(app: &AppHandle) -> Result<PathBuf> {
    Ok(resources_dir(app)?.join("demos"))
}

/// Resolve a path under the bundled resources without allowing traversal.
pub fn resource_path(app: &AppHandle, relative: &str) -> Result<PathBuf> {
    let relative = Path::new(relative);
    if relative.is_absolute()
        || relative
            .components()
            .any(|component| matches!(component, Component::ParentDir))
    {
        return Err(anyhow!("invalid resource path"));
    }
    let root = resources_dir(app)?;
    let path = root.join(relative);
    if !path.starts_with(&root) {
        return Err(anyhow!("invalid resource path"));
    }
    Ok(path)
}
