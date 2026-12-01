use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use std::time::Duration;

use parking_lot::Mutex;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::sync::Arc;
use tauri::{AppHandle, State};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::{update_apply, AppState, Backend};

const ACTIVE_DOWNLOADS: &str = "Finish or pause active downloads before updating.";
const ACTIVE_SHARE: &str = "Stop sharing before updating.";

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum UpdateStatus {
    #[default]
    Idle,
    Checking,
    Downloading,
    Ready,
    Installing,
    Error,
}

#[derive(Clone, Debug, Default, Serialize)]
pub struct UpdateProgress {
    pub status: UpdateStatus,
    pub downloaded: u64,
    pub total: u64,
    pub fingerprint: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct UpdateInfo {
    pub available: bool,
    pub current: String,
    pub latest: String,
    pub notes: String,
}

impl UpdateInfo {
    fn from_update(update: &Update) -> Self {
        Self {
            available: true,
            current: update.current_version.clone(),
            latest: update.version.clone(),
            notes: update.body.clone().unwrap_or_default(),
        }
    }
}

#[derive(Default)]
struct UpdateInner {
    pending: Option<Update>,
    bytes: Option<Vec<u8>>,
    status: UpdateStatus,
    downloaded: u64,
    total: u64,
    fingerprint: Option<String>,
}

fn fingerprint(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}

fn cache_file(data_dir: &Path, version: &str) -> PathBuf {
    let safe: String = version
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '+'))
        .collect();
    data_dir.join("updates").join(format!("{safe}.zip"))
}

fn load_cached(data_dir: &Path, update: &Update) -> Option<Vec<u8>> {
    let path = cache_file(data_dir, &update.version);
    let bytes = std::fs::read(&path).ok()?;
    if update.verify(&bytes).is_ok() {
        Some(bytes)
    } else {
        let _ = std::fs::remove_file(path);
        None
    }
}

fn store_cached(data_dir: &Path, version: &str, bytes: &[u8]) -> Result<(), String> {
    let path = cache_file(data_dir, version);
    let parent = path.parent().ok_or_else(|| "Invalid update cache path.".to_string())?;
    std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    let temp = path.with_extension("zip.part");
    std::fs::write(&temp, bytes).map_err(|error| error.to_string())?;
    std::fs::rename(&temp, &path).map_err(|error| error.to_string())?;
    if let Ok(entries) = std::fs::read_dir(parent) {
        for entry in entries.flatten() {
            if entry.path() != path {
                let _ = std::fs::remove_file(entry.path());
            }
        }
    }
    Ok(())
}

#[derive(Default)]
pub struct UpdateState {
    operation: tokio::sync::Mutex<()>,
    inner: Arc<Mutex<UpdateInner>>,
}

struct InstallBarrier {
    state: Arc<AppState>,
    armed: bool,
}

impl InstallBarrier {
    fn disarm(mut self) {
        self.armed = false;
    }
}

impl Drop for InstallBarrier {
    fn drop(&mut self) {
        if self.armed {
            self.state.install_barrier.store(false, Ordering::Release);
            self.state.schedule();
        }
    }
}

impl UpdateState {
    fn progress(&self) -> UpdateProgress {
        let inner = self.inner.lock();
        UpdateProgress {
            status: inner.status,
            downloaded: inner.downloaded,
            total: inner.total,
            fingerprint: inner.fingerprint.clone(),
        }
    }

    fn set_status(&self, status: UpdateStatus) {
        self.inner.lock().status = status;
    }

    fn clear(&self) {
        let mut inner = self.inner.lock();
        inner.bytes = None;
        inner.downloaded = 0;
        inner.total = 0;
        inner.fingerprint = None;
    }

    fn set_ready(&self, bytes: Vec<u8>) -> UpdateProgress {
        let mut inner = self.inner.lock();
        inner.downloaded = bytes.len() as u64;
        if inner.total == 0 {
            inner.total = inner.downloaded;
        }
        inner.fingerprint = Some(fingerprint(&bytes));
        inner.bytes = Some(bytes);
        inner.status = UpdateStatus::Ready;
        UpdateProgress {
            status: inner.status,
            downloaded: inner.downloaded,
            total: inner.total,
            fingerprint: inner.fingerprint.clone(),
        }
    }
}

#[tauri::command]
pub async fn check_app_update(
    app: AppHandle,
    state: State<'_, UpdateState>,
) -> Result<UpdateInfo, String> {
    let _operation = state.operation.lock().await;
    {
        let inner = state.inner.lock();
        if let (Some(update), Some(_)) = (&inner.pending, &inner.bytes) {
            return Ok(UpdateInfo::from_update(update));
        }
    }

    state.set_status(UpdateStatus::Checking);
    let current = app.package_info().version.to_string();
    let updater = match app
        .updater_builder()
        .timeout(Duration::from_secs(60))
        .build()
    {
        Ok(updater) => updater,
        Err(error) => {
            state.set_status(UpdateStatus::Error);
            return Err(format!("Could not check for updates: {error}"));
        }
    };
    let result = updater.check().await;

    match result {
        Ok(Some(update)) => {
            let info = UpdateInfo::from_update(&update);
            state.clear();
            state.inner.lock().pending = Some(update);
            state.set_status(UpdateStatus::Idle);
            Ok(info)
        }
        Ok(None) => {
            state.clear();
            state.inner.lock().pending = None;
            state.set_status(UpdateStatus::Idle);
            Ok(UpdateInfo {
                available: false,
                current: current.clone(),
                latest: current,
                notes: String::new(),
            })
        }
        Err(error) => {
            state.set_status(UpdateStatus::Error);
            Err(format!("Could not check for updates: {error}"))
        }
    }
}

#[tauri::command]
pub async fn download_app_update(
    backend: State<'_, Backend>,
    state: State<'_, UpdateState>,
) -> Result<UpdateProgress, String> {
    let _operation = state.operation.lock().await;
    let mut update = {
        let inner = state.inner.lock();
        if inner.status == UpdateStatus::Ready && inner.bytes.is_some() {
            return Ok(UpdateProgress {
                status: UpdateStatus::Ready,
                downloaded: inner.downloaded,
                total: inner.total,
                fingerprint: inner.fingerprint.clone(),
            });
        }
        inner
            .pending
            .clone()
            .ok_or_else(|| "No update is available to download.".to_string())?
    };

    if let Some(bytes) = load_cached(&backend.state.data_dir, &update) {
        return Ok(state.set_ready(bytes));
    }

    update.timeout = Some(Duration::from_secs(120));
    let progress_state = state.inner.clone();
    {
        let mut inner = progress_state.lock();
        inner.status = UpdateStatus::Downloading;
        inner.downloaded = 0;
        inner.total = 0;
        inner.fingerprint = None;
    }

    let result = update
        .download(
            move |chunk, total| {
                let mut inner = progress_state.lock();
                inner.downloaded = inner.downloaded.saturating_add(chunk as u64);
                if let Some(total) = total {
                    inner.total = total;
                }
            },
            || {},
        )
        .await;

    match result {
        Ok(bytes) => {
            if let Err(error) = store_cached(&backend.state.data_dir, &update.version, &bytes) {
                eprintln!("[arus] could not cache the update package: {error}");
            }
            Ok(state.set_ready(bytes))
        }
        Err(error) => {
            state.set_status(UpdateStatus::Error);
            Err(format!("Could not download the update: {error}"))
        }
    }
}

#[tauri::command]
pub fn app_update_progress(state: State<'_, UpdateState>) -> UpdateProgress {
    state.progress()
}

#[tauri::command]
pub async fn install_app_update(
    app: AppHandle,
    backend: State<'_, Backend>,
    state: State<'_, UpdateState>,
) -> Result<UpdateProgress, String> {
    let _operation = state.operation.lock().await;
    let (update, bytes) = {
        let inner = state.inner.lock();
        (
            inner
                .pending
                .clone()
                .ok_or_else(|| "No update is available to install.".to_string())?,
            inner
                .bytes
                .clone()
                .ok_or_else(|| "No downloaded update is ready to install.".to_string())?,
        )
    };

    if backend
        .state
        .install_barrier
        .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
        .is_err()
    {
        return Err("Another update installation is already in progress.".to_string());
    }
    let barrier = InstallBarrier {
        state: backend.state.clone(),
        armed: true,
    };

    let downloading = backend
        .state
        .core
        .lock()
        .downloads
        .iter()
        .any(|download| download.status == "downloading");
    if downloading {
        return Err(ACTIVE_DOWNLOADS.to_string());
    }
    if backend.state.share.status().await.is_active() {
        return Err(ACTIVE_SHARE.to_string());
    }

    update
        .verify(&bytes)
        .map_err(|error| format!("Could not verify the update: {error}"))?;
    let pubkey = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|value| value.get("pubkey"))
        .and_then(|value| value.as_str())
        .ok_or_else(|| "The updater public key is missing.".to_string())?
        .to_string();
    let target = std::env::current_exe().map_err(|error| format!("Could not locate Arus: {error}"))?;
    let restart_args = std::env::args()
        .skip(1)
        .filter(|arg| !matches!(arg.as_str(), "--background" | "--hidden" | "--silent" | "/onboot"))
        .collect::<Vec<_>>();
    let prepared = update_apply::prepare(
        &bytes,
        &target,
        &backend.state.data_dir,
        &update.signature,
        &pubkey,
        &update.version,
        restart_args,
    )?;
    update_apply::launch(prepared).map_err(|error| {
        state.set_status(UpdateStatus::Error);
        error
    })?;

    backend.state.persist();
    state.set_status(UpdateStatus::Installing);
    barrier.disarm();
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(350)).await;
        handle.exit(0);
    });

    Ok(state.progress())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn progress_is_zeroed_for_a_new_download() {
        let state = UpdateState::default();
        state.set_status(UpdateStatus::Downloading);
        let progress = state.progress();
        assert_eq!(progress.status, UpdateStatus::Downloading);
        assert_eq!(progress.downloaded, 0);
        assert_eq!(progress.total, 0);
        assert_eq!(progress.fingerprint, None);
    }

    #[test]
    fn ready_progress_carries_the_sha256_fingerprint() {
        let state = UpdateState::default();
        let progress = state.set_ready(b"arus".to_vec());
        assert_eq!(progress.downloaded, 4);
        assert_eq!(progress.total, 4);
        assert_eq!(
            progress.fingerprint.as_deref(),
            Some("5f6c03d9af4a7efcad768af9efb1c93072b4200d509e83818509883fd90f3dea")
        );
    }

    #[test]
    fn cache_names_stay_inside_the_updates_folder() {
        let path = cache_file(Path::new("C:/data"), "1.2.3/../../evil");
        let name = path.file_name().and_then(|name| name.to_str()).unwrap_or("");
        assert!(path.starts_with(Path::new("C:/data").join("updates")));
        assert!(!name.contains('/'));
        assert!(!name.contains('\\'));
        assert!(name.ends_with(".zip"));
    }
}
