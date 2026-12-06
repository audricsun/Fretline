use std::sync::{Mutex, RwLock};

use tauri_plugin_updater::Update;

use crate::model::UpdateChannel;

#[derive(Default)]
pub struct AppState {
    pub pending_update: Mutex<Option<Update>>,
    pub update_channel: RwLock<UpdateChannel>,
}
