use std::io::Write;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::model::{UpdateChannel, UpdateInfo, UpdateProgress};
use crate::paths;
use crate::state::AppState;

const STABLE_MANIFEST: &str =
    "https://github.com/audricsun/Fretline/releases/latest/download/latest.json";
const DEV_MANIFEST: &str =
    "https://github.com/audricsun/Fretline/releases/download/updates-dev/latest.json";
const CHANNEL_FILE: &str = "update-channel";

fn endpoint_for(channel: UpdateChannel) -> &'static str {
    match channel {
        UpdateChannel::Stable => STABLE_MANIFEST,
        UpdateChannel::Dev => DEV_MANIFEST,
    }
}

fn channel_path() -> std::path::PathBuf {
    paths::data_root().join(CHANNEL_FILE)
}

pub fn load_channel() -> UpdateChannel {
    std::fs::read_to_string(channel_path())
        .ok()
        .and_then(|value| UpdateChannel::parse(value.trim()))
        .unwrap_or_default()
}

fn save_channel(channel: UpdateChannel) -> Result<(), String> {
    std::fs::write(channel_path(), channel.as_str())
        .map_err(|error| format!("could not save update channel: {error}"))
}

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
    let channel = app
        .state::<AppState>()
        .update_channel
        .read()
        .map(|channel| *channel)
        .unwrap_or_default();
    let endpoint = endpoint_for(channel);
    let url = tauri::Url::parse(endpoint).map_err(|error| error.to_string())?;
    log_updater(&format!(
        "checking {} update channel: {endpoint}",
        channel.as_str()
    ));

    let updater = match app
        .updater_builder()
        .endpoints(vec![url])
        .and_then(|builder| builder.build())
    {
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
pub fn updater_channel(state: State<'_, AppState>) -> Result<String, String> {
    let channel = *state
        .update_channel
        .read()
        .map_err(|error| error.to_string())?;
    Ok(channel.as_str().to_string())
}

#[tauri::command]
pub fn updater_set_channel(
    state: State<'_, AppState>,
    channel: UpdateChannel,
) -> Result<(), String> {
    save_channel(channel)?;
    *state
        .update_channel
        .write()
        .map_err(|error| error.to_string())? = channel;
    *state
        .pending_update
        .lock()
        .map_err(|error| error.to_string())? = None;
    log_updater(&format!("update channel set to {}", channel.as_str()));
    Ok(())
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn channels_map_to_their_manifests() {
        assert!(
            endpoint_for(UpdateChannel::Stable).ends_with("/releases/latest/download/latest.json")
        );
        assert!(endpoint_for(UpdateChannel::Dev)
            .ends_with("/releases/download/updates-dev/latest.json"));
    }

    #[test]
    fn parses_channel_names() {
        assert_eq!(UpdateChannel::parse("stable"), Some(UpdateChannel::Stable));
        assert_eq!(UpdateChannel::parse("dev"), Some(UpdateChannel::Dev));
        assert_eq!(
            UpdateChannel::parse("development"),
            Some(UpdateChannel::Dev)
        );
        assert_eq!(UpdateChannel::parse("nightly"), None);
    }

    #[test]
    fn serializes_channels_for_the_renderer() {
        assert_eq!(
            serde_json::to_string(&UpdateChannel::Stable).unwrap(),
            "\"stable\""
        );
        assert_eq!(
            serde_json::to_string(&UpdateChannel::Dev).unwrap(),
            "\"dev\""
        );
    }
}
