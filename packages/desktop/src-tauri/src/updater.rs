//! Background desktop updates: check the feed at startup and every few hours,
//! download a newer build quietly, then let the user restart into it — or
//! install it on quit, the way the goose desktop's electron-updater does.

use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::Update;

pub const STATUS_EVENT: &str = "desktop-update-status";
const FIRST_CHECK_DELAY: Duration = Duration::from_secs(15);
const CHECK_INTERVAL: Duration = Duration::from_secs(6 * 60 * 60);

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum UpdateStatus {
    Idle,
    Checking,
    UpToDate,
    #[serde(rename_all = "camelCase")]
    Downloading {
        version: String,
        percent: Option<u8>,
    },
    #[serde(rename_all = "camelCase")]
    Ready {
        version: String,
    },
    #[serde(rename_all = "camelCase")]
    Installing {
        version: String,
    },
    #[serde(rename_all = "camelCase")]
    Error {
        message: String,
    },
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSnapshot {
    pub current_version: String,
    pub status: UpdateStatus,
}

struct ReadyUpdate {
    update: Update,
    bytes: Vec<u8>,
}

#[derive(Default)]
pub struct UpdateManager {
    status: Mutex<Option<UpdateStatus>>,
    ready: Mutex<Option<ReadyUpdate>>,
    cycle_running: AtomicBool,
}

impl UpdateManager {
    pub fn snapshot(&self, app: &AppHandle) -> UpdateSnapshot {
        UpdateSnapshot {
            current_version: app.package_info().version.to_string(),
            status: crate::lock(&self.status)
                .clone()
                .unwrap_or(UpdateStatus::Idle),
        }
    }

    fn set_status(&self, app: &AppHandle, status: UpdateStatus) {
        *crate::lock(&self.status) = Some(status);
        let _ = app.emit(STATUS_EVENT, self.snapshot(app));
    }

    fn ready_version(&self) -> Option<String> {
        crate::lock(&self.ready)
            .as_ref()
            .map(|ready| ready.update.version.clone())
    }
}

pub fn spawn_background_checks(app: AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(FIRST_CHECK_DELAY);
        loop {
            tauri::async_runtime::block_on(run_cycle(&app));
            std::thread::sleep(CHECK_INTERVAL);
        }
    });
}

/// One check → download pass. Concurrent callers (the timer and a manual
/// "Check now") share a single pass instead of downloading twice.
pub async fn run_cycle(app: &AppHandle) {
    let manager = app.state::<UpdateManager>();
    if manager.cycle_running.swap(true, Ordering::AcqRel) {
        return;
    }
    let result = cycle(app, &manager).await;
    if let Err(message) = result {
        crate::append_desktop_log(app, &format!("update failed: {message}"));
        manager.set_status(app, UpdateStatus::Error { message });
    }
    manager.cycle_running.store(false, Ordering::Release);
}

async fn cycle(app: &AppHandle, manager: &UpdateManager) -> Result<(), String> {
    let ready_version = manager.ready_version();
    manager.set_status(app, UpdateStatus::Checking);
    let Some(mut update) = crate::check_for_update(app).await? else {
        manager.set_status(
            app,
            match ready_version {
                Some(version) => UpdateStatus::Ready { version },
                None => UpdateStatus::UpToDate,
            },
        );
        return Ok(());
    };
    if ready_version.as_deref() == Some(update.version.as_str()) {
        manager.set_status(
            app,
            UpdateStatus::Ready {
                version: update.version,
            },
        );
        return Ok(());
    }
    // The manifest check is short; the archive is ~100 MB, so the download
    // must not inherit the check timeout (reqwest applies it to the body).
    update.timeout = None;
    let version = update.version.clone();
    manager.set_status(
        app,
        UpdateStatus::Downloading {
            version: version.clone(),
            percent: None,
        },
    );
    let mut received: u64 = 0;
    let mut last_percent: Option<u8> = None;
    let bytes = update
        .download(
            |chunk, total| {
                received += chunk as u64;
                let percent = total
                    .filter(|total| *total > 0)
                    .map(|total| ((received.min(total) * 100) / total) as u8);
                if percent != last_percent {
                    last_percent = percent;
                    manager.set_status(
                        app,
                        UpdateStatus::Downloading {
                            version: version.clone(),
                            percent,
                        },
                    );
                }
            },
            || {},
        )
        .await
        .map_err(|error| format!("Failed to download 10Router {version}: {error}"))?;
    *crate::lock(&manager.ready) = Some(ReadyUpdate { update, bytes });
    manager.set_status(app, UpdateStatus::Ready { version });
    Ok(())
}

/// Installs the downloaded build now and restarts into it. Falls back to a
/// fresh check + download when nothing has been downloaded yet.
pub async fn install_now(app: &AppHandle) -> Result<(), String> {
    let manager = app.state::<UpdateManager>();
    if manager.ready_version().is_none() {
        run_cycle(app).await;
    }
    let Some(ready) = crate::lock(&manager.ready).take() else {
        return Err(match manager.snapshot(app).status {
            UpdateStatus::Error { message } => message,
            _ => "No desktop update is available.".to_string(),
        });
    };
    manager.set_status(
        app,
        UpdateStatus::Installing {
            version: ready.update.version.clone(),
        },
    );
    crate::stop_runtime(app);
    if let Err(error) = ready.update.install(&ready.bytes) {
        let message = format!("Failed to install update: {error}");
        crate::append_desktop_log(app, &message);
        manager.set_status(
            app,
            UpdateStatus::Error {
                message: message.clone(),
            },
        );
        return Err(message);
    }
    app.request_restart();
    Ok(())
}

/// Applies a downloaded update while the app quits, so an ignored "restart
/// to update" still lands on the next launch.
pub fn install_on_quit(app: &AppHandle) {
    let Some(manager) = app.try_state::<UpdateManager>() else {
        return;
    };
    let Some(ready) = crate::lock(&manager.ready).take() else {
        return;
    };
    if let Err(error) = ready.update.install(&ready.bytes) {
        crate::append_desktop_log(app, &format!("failed to install update on quit: {error}"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_serializes_for_the_web_shell() {
        let downloading = serde_json::to_value(UpdateStatus::Downloading {
            version: "0.1.4".into(),
            percent: Some(42),
        })
        .unwrap();
        assert_eq!(
            downloading,
            serde_json::json!({"state": "downloading", "version": "0.1.4", "percent": 42})
        );
        assert_eq!(
            serde_json::to_value(UpdateStatus::UpToDate).unwrap(),
            serde_json::json!({"state": "upToDate"})
        );
        assert_eq!(
            serde_json::to_value(UpdateStatus::Ready {
                version: "0.1.4".into()
            })
            .unwrap(),
            serde_json::json!({"state": "ready", "version": "0.1.4"})
        );
    }
}
