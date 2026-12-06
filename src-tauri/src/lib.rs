mod commands;
mod difficulty;
mod library;
mod model;
mod paths;
mod state;

use tauri::Manager;
use tauri_plugin_single_instance::init as single_instance;

use state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(single_instance(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState::default())
        .setup(|app| {
            let _ = paths::ensure_user_dirs();
            if let Ok(mut channel) = app.state::<AppState>().update_channel.write() {
                *channel = commands::updater::load_channel();
            }
            // The configured glob scope cannot match resources that live under a
            // hidden directory (for example an OpenCode worktree under
            // ~/.local/share). Allow the resolved resource directory explicitly
            // so samples load from both dev and packaged builds.
            if let Ok(resources) = paths::resources_dir(app.handle()) {
                let _ = app.asset_protocol_scope().allow_directory(&resources, true);
            }
            commands::updater::spawn_periodic_check(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app::app_info,
            commands::app::legacy_settings,
            commands::app::resource_path,
            commands::app::media_request_microphone,
            commands::library::library_list,
            commands::library::library_read,
            commands::library::library_import_dialog,
            commands::library::library_import_path,
            commands::library::library_remove,
            commands::library::library_folder,
            commands::library::library_rescan,
            commands::library::library_choose_folder,
            commands::library::library_open_folder,
            commands::updater::updater_check,
            commands::updater::updater_channel,
            commands::updater::updater_set_channel,
            commands::updater::updater_download_and_install,
            commands::updater::updater_restart,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Fretline");
}
