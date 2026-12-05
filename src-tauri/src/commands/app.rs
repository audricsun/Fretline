use tauri::AppHandle;

use crate::model::AppInfo;
use crate::paths;

#[tauri::command]
pub fn app_info(app: AppHandle) -> AppInfo {
    AppInfo {
        name: app.package_info().name.clone(),
        version: app.package_info().version.to_string(),
    }
}

#[tauri::command]
pub fn resource_path(app: AppHandle, relative: String) -> Result<String, String> {
    paths::resource_path(&app, &relative)
        .map(|path| path.to_string_lossy().into_owned())
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn legacy_settings() -> Option<String> {
    let root = paths::data_root();
    let mut candidates = vec![root.join("settings-export.json")];
    if let Some(parent) = root.parent() {
        for name in ["fretline", "Fretline"] {
            candidates.push(parent.join(name).join("settings-export.json"));
        }
    }
    candidates
        .into_iter()
        .find_map(|path| std::fs::read_to_string(path).ok())
}

#[tauri::command]
pub fn media_request_microphone() -> bool {
    // WKWebView/WebView2/WebKitGTK prompt through getUserMedia. The macOS usage
    // string is supplied by Info.plist. No Electron-style preflight is needed.
    true
}
