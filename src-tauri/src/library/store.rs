use std::fs;
use std::path::Path;

use anyhow::Result;

use crate::model::StoredLibrary;
use crate::paths;

pub fn read_store() -> StoredLibrary {
    let path = paths::library_store_path();
    let raw = match fs::read_to_string(&path) {
        Ok(raw) => raw,
        Err(_) => return StoredLibrary::default(),
    };
    serde_json::from_str::<StoredLibrary>(&raw).unwrap_or_default()
}

pub fn write_store(store: &StoredLibrary) -> Result<()> {
    let path = paths::library_store_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let temp = path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(store)?;
    fs::write(&temp, json)?;
    if path.exists() {
        let _ = fs::remove_file(&path);
    }
    fs::rename(temp, &path)?;
    Ok(())
}

pub fn stored_import_path(id: &str, file_name: Option<&str>) -> std::path::PathBuf {
    let extension = file_name
        .and_then(|name| Path::new(name).extension())
        .and_then(|ext| ext.to_str())
        .map(|ext| format!(".{ext}"))
        .unwrap_or_else(|| ".mid".to_string());
    let preferred = paths::user_library_dir().join(format!("{id}{extension}"));
    if preferred.exists() {
        preferred
    } else {
        paths::user_library_dir().join(format!("{id}.mid"))
    }
}
