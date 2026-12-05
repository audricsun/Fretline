use std::sync::Mutex;

use tauri_plugin_updater::Update;

#[derive(Default)]
pub struct AppState {
    pub pending_update: Mutex<Option<Update>>,
}
