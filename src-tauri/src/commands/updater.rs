use std::io::Write;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::model::{UpdateInfo, UpdateProgress};
use crate::paths;
use crate::state::AppState;

fn log_updater(message: &str) {
    let path = paths::data_root().join("updater.log");
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0);
    if let Ok(mut file) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
    {
        let _ = writeln!(file, "[{timestamp}] {message}");
    }
    eprintln!("[updater] {message}");
}

fn info_for(update: &Update) -> UpdateInfo {
    UpdateInfo {
        version: update.version.clone(),
        current_version: update.current_version.clone(),
        body: update.body.clone(),
        date: update.date.map(|date| date.to_string()),
    }
}

async fn check(app: &AppHandle) -> Result<Option<Update>, String> {
    let updater = match app.updater() {
        Ok(updater) => updater,
        Err(error) => {
            log_updater(&format!("could not initialize updater: {error}"));
            return Err(error.to_string());
        }
    };

    match updater.check().await {
        Ok(update) => Ok(update),
        // A release without `latest.json` is the normal state until the first
        // Tauri release is published. Treat it as "no update" rather than a
        // user-visible failure.
        Err(error @ tauri_plugin_updater::Error::ReleaseNotFound) => {
            log_updater(&format!(
                "no usable release manifest (this is expected before the first Tauri release): {error}"
            ));
            Ok(None)
        }
        Err(error) => {
            log_updater(&format!("update check failed: {error}"));
            Err(error.to_string())
        }
    }
}

#[tauri::command]
pub async fn updater_check(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<UpdateInfo>, String> {
    let update = check(&app).await?;
    if let Some(update) = &update {
        *state
            .pending_update
            .lock()
            .map_err(|error| error.to_string())? = Some(update.clone());
    }
    Ok(update.as_ref().map(info_for))
}

#[tauri::command]
pub async fn updater_download_and_install(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let update = state
        .pending_update
        .lock()
        .map_err(|error| error.to_string())?
        .take();
    let update = match update {
        Some(update) => update,
        None => check(&app)
            .await?
            .ok_or_else(|| "No update is available.".to_string())?,
    };

    let progress_app = app.clone();
    let mut downloaded = 0usize;
    update
        .download_and_install(
            move |chunk, total| {
                downloaded += chunk;
                let _ = progress_app.emit("update:progress", UpdateProgress { downloaded, total });
            },
            || {},
        )
        .await
        .map_err(|error| error.to_string())?;

    let _ = app.emit("update:installed", ());
    Ok(())
}

#[tauri::command]
pub fn updater_restart(app: AppHandle) {
    app.restart();
}

/// Check once shortly after launch, then every six hours while the app runs.
pub fn spawn_periodic_check(app: AppHandle) {
    if cfg!(debug_assertions) {
        return;
    }

    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(10)).await;
        loop {
            match check(&app).await {
                Ok(Some(update)) => {
                    if let Ok(mut pending) = app.state::<AppState>().pending_update.lock() {
                        *pending = Some(update.clone());
                    }
                    let _ = app.emit("update:available", info_for(&update));
                }
                Ok(None) => {}
                // Background checks are intentionally quiet. The underlying
                // cause is written to `updater.log` for diagnosis.
                Err(_) => {}
            }
            tokio::time::sleep(Duration::from_secs(6 * 60 * 60)).await;
        }
    });
}
