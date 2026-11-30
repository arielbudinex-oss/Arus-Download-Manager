use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::engine::general_purpose::STANDARD;
use base64::Engine as _;
use minisign_verify::{PublicKey, Signature};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

const FLAG: &str = "--arus-apply-update";
const PACKAGE_PREFIX: &str = "arus-update-";
const HELPER_PREFIX: &str = "arus-update-helper-";

#[derive(Debug, Deserialize)]
struct UpdateJob {
    package: String,
    target: String,
    parent_pid: u32,
    sha256: String,
    signature: String,
    pubkey: String,
    version: String,
    restart_args: Vec<String>,
    log: String,
}

#[derive(Serialize)]
struct JobFile<'a> {
    package: &'a str,
    target: &'a str,
    parent_pid: u32,
    sha256: &'a str,
    signature: &'a str,
    pubkey: &'a str,
    version: &'a str,
    restart_args: &'a [String],
    log: &'a str,
}

pub struct PreparedUpdate {
    helper: PathBuf,
    job: PathBuf,
}

pub fn prepare(
    package: &[u8],
    target: &Path,
    data_dir: &Path,
    signature: &str,
    pubkey: &str,
    version: &str,
    restart_args: Vec<String>,
) -> Result<PreparedUpdate, String> {
    let source = std::env::current_exe().map_err(|error| format!("Could not locate Arus: {error}"))?;
    let id = format!("{}-{}", std::process::id(), now_ms());
    let temp = std::env::temp_dir();
    let helper = temp.join(format!("{HELPER_PREFIX}{id}.exe"));
    let package_path = temp.join(format!("{PACKAGE_PREFIX}{id}.zip"));
    let job_path = temp.join(format!("{PACKAGE_PREFIX}{id}.json"));
    let log = data_dir.join("update.log");

    cleanup_stale(&temp, &id);
    fs::copy(&source, &helper).map_err(|error| format!("Could not prepare the update helper: {error}"))?;
    fs::write(&package_path, package).map_err(|error| format!("Could not save the update package: {error}"))?;

    let sha256 = hex::encode(Sha256::digest(package));
    let job = JobFile {
        package: &path_text(&package_path),
        target: &path_text(target),
        parent_pid: std::process::id(),
        sha256: &sha256,
        signature,
        pubkey,
        version,
        restart_args: &restart_args,
        log: &path_text(&log),
    };
    let body = serde_json::to_vec(&job).map_err(|error| format!("Could not write the update job: {error}"))?;
    fs::write(&job_path, body).map_err(|error| format!("Could not save the update job: {error}"))?;
    Ok(PreparedUpdate {
        helper,
        job: job_path,
    })
}

pub fn launch(prepared: PreparedUpdate) -> Result<(), String> {
    let mut command = Command::new(&prepared.helper);
    command
        .arg(FLAG)
        .arg(&prepared.job)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    command
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("Could not start the update helper: {error}"))
}

pub fn run_requested() -> bool {
    let mut args = std::env::args_os();
    let _ = args.next();
    let Some(flag) = args.next() else {
        return false;
    };
    if flag != FLAG {
        return false;
    }
    let job = args.next().map(PathBuf::from);
    let result = match job {
        Some(path) => run_job(&path),
        None => Err("The update job path is missing.".to_string()),
    };
    if let Err(error) = result {
        eprintln!("[arus] update helper failed: {error}");
    }
    true
}

fn run_job(job_path: &Path) -> Result<(), String> {
    let body = fs::read(job_path).map_err(|error| format!("Could not read the update job: {error}"))?;
    let job: UpdateJob =
        serde_json::from_slice(&body).map_err(|error| format!("Could not parse the update job: {error}"))?;
    let log_path = PathBuf::from(&job.log);
    log(&log_path, &format!("update {} starting", job.version));

    if !wait_for_parent(job.parent_pid, Duration::from_secs(60)) {
        log(&log_path, "Arus did not exit in time; update cancelled");
        return Err("Arus did not exit in time.".to_string());
    }

    let target = PathBuf::from(&job.target);
    let result = apply_job(&job, job_path);
    if let Err(error) = &result {
        log(&log_path, &format!("update failed: {error}"));
    }
    restart(&target, &job.restart_args, &log_path);
    result
}

fn apply_job(job: &UpdateJob, job_path: &Path) -> Result<(), String> {
    let log_path = PathBuf::from(&job.log);
    let package_path = PathBuf::from(&job.package);
    let target = PathBuf::from(&job.target);
    let package = fs::read(&package_path).map_err(|error| format!("Could not read the update package: {error}"))?;
    let sha256 = hex::encode(Sha256::digest(&package));
    if sha256 != job.sha256 {
        return Err("The update package checksum does not match.".to_string());
    }
    verify_signature(&package, &job.signature, &job.pubkey, &job.version)?;

    let install_dir = target
        .parent()
        .ok_or_else(|| "The Arus executable has no parent folder.".to_string())?
        .to_path_buf();
    let staging = install_dir.join(format!(".arus-update-staging-{}", now_ms()));
    if let Err(error) = extract(&package_path, &staging) {
        let _ = fs::remove_dir_all(&staging);
        return Err(error);
    }
    let staged_exe = staging.join("arus-native.exe");
    if !staged_exe.is_file() {
        let _ = fs::remove_dir_all(&staging);
        return Err("The update package has no Arus executable.".to_string());
    }

    let backup = install_dir.join(format!(".arus-native-{}.old.exe", now_ms()));
    if let Err(error) = fs::rename(&target, &backup) {
        let _ = fs::remove_dir_all(&staging);
        return Err(format!("Could not replace the running Arus executable: {error}"));
    }

    let applied = copy_tree(&staging, &install_dir, true)
        .and_then(|_| fs::copy(&staged_exe, &target).map(|_| ()).map_err(|error| error.to_string()));
    if let Err(error) = applied {
        let _ = fs::remove_file(&target);
        let _ = fs::rename(&backup, &target);
        let _ = fs::remove_dir_all(&staging);
        return Err(format!("Could not apply the update: {error}"));
    }

    let _ = fs::remove_dir_all(&staging);
    let _ = fs::remove_file(&backup);
    let _ = fs::remove_file(&package_path);
    let _ = fs::remove_file(job_path);
    log(&log_path, &format!("update {} applied", job.version));
    Ok(())
}

fn verify_signature(data: &[u8], signature: &str, pubkey: &str, version: &str) -> Result<(), String> {
    let decoded_pubkey = decode_text(pubkey).map_err(|error| format!("Invalid public key: {error}"))?;
    let public_key = PublicKey::decode(&decoded_pubkey).map_err(|error| format!("Invalid public key: {error}"))?;
    let decoded_signature =
        decode_text(signature).map_err(|error| format!("Invalid signature: {error}"))?;
    let signature =
        Signature::decode(&decoded_signature).map_err(|error| format!("Invalid signature: {error}"))?;
    public_key
        .verify(data, &signature, true)
        .map_err(|error| format!("Signature verification failed: {error}"))?;
    let signed = signature
        .trusted_comment()
        .split('\t')
        .find_map(|field| field.strip_prefix("version:"));
    if signed != Some(version) {
        return Err("The update signature does not match the announced version.".to_string());
    }
    Ok(())
}

fn decode_text(value: &str) -> Result<String, String> {
    let bytes = STANDARD
        .decode(value.trim())
        .map_err(|error| error.to_string())?;
    String::from_utf8(bytes).map_err(|error| error.to_string())
}

fn extract(package: &Path, staging: &Path) -> Result<(), String> {
    fs::create_dir_all(staging).map_err(|error| error.to_string())?;
    let file = File::open(package).map_err(|error| error.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|error| error.to_string())?;
    if archive.len() > 2_000 {
        return Err("The update package contains too many files.".to_string());
    }
    let mut total = 0u64;
    for index in 0..archive.len() {
        let mut entry = archive.by_index(index).map_err(|error| error.to_string())?;
        let Some(relative) = entry.enclosed_name() else {
            return Err("The update package contains an unsafe path.".to_string());
        };
        let output = staging.join(&relative);
        if entry.is_dir() {
            fs::create_dir_all(&output).map_err(|error| error.to_string())?;
            continue;
        }
        total = total.saturating_add(entry.size());
        if total > 200 * 1024 * 1024 {
            return Err("The update package is larger than expected.".to_string());
        }
        if let Some(parent) = output.parent() {
            fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        let mut target = File::create(&output).map_err(|error| error.to_string())?;
        io::copy(&mut entry, &mut target).map_err(|error| error.to_string())?;
        target.flush().map_err(|error| error.to_string())?;
    }
    Ok(())
}

fn copy_tree(from: &Path, to: &Path, skip_root_exe: bool) -> Result<(), String> {
    fs::create_dir_all(to).map_err(|error| error.to_string())?;
    for entry in fs::read_dir(from).map_err(|error| error.to_string())? {
        let entry = entry.map_err(|error| error.to_string())?;
        let path = entry.path();
        let name = entry.file_name();
        let dest = to.join(&name);
        if path.is_dir() {
            copy_tree(&path, &dest, false)?;
        } else {
            if skip_root_exe && name == "arus-native.exe" {
                continue;
            }
            fs::copy(&path, &dest).map_err(|error| error.to_string())?;
        }
    }
    Ok(())
}

fn restart(target: &Path, args: &[String], log_path: &Path) {
    let mut command = Command::new(target);
    command
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    match command.spawn() {
        Ok(_) => log(log_path, "Arus restarted"),
        Err(error) => log(log_path, &format!("could not restart Arus: {error}")),
    }
}

#[cfg(windows)]
fn wait_for_parent(pid: u32, timeout: Duration) -> bool {
    use windows_sys::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
    use windows_sys::Win32::Storage::FileSystem::SYNCHRONIZE;
    use windows_sys::Win32::System::Threading::{OpenProcess, WaitForSingleObject};

    let handle = unsafe { OpenProcess(SYNCHRONIZE, 0, pid) };
    if handle.is_null() {
        return true;
    }
    let result = unsafe { WaitForSingleObject(handle, timeout.as_millis().min(u32::MAX as u128) as u32) };
    unsafe { CloseHandle(handle) };
    result == WAIT_OBJECT_0
}

#[cfg(not(windows))]
fn wait_for_parent(_pid: u32, _timeout: Duration) -> bool {
    std::thread::sleep(Duration::from_secs(1));
    true
}

fn cleanup_stale(temp: &Path, current_id: &str) {
    let Ok(entries) = fs::read_dir(temp) else {
        return;
    };
    let cutoff = SystemTime::now().checked_sub(Duration::from_secs(24 * 60 * 60));
    for entry in entries.flatten() {
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if !(name.starts_with(PACKAGE_PREFIX) || name.starts_with(HELPER_PREFIX)) || name.contains(current_id) {
            continue;
        }
        let stale = entry
            .metadata()
            .and_then(|meta| meta.modified())
            .map(|modified| cutoff.map(|cutoff| modified < cutoff).unwrap_or(false))
            .unwrap_or(false);
        if stale {
            let _ = fs::remove_file(entry.path());
        }
    }
}

fn log(path: &Path, message: &str) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "{} {}", now_ms(), message);
    }
}

fn path_text(path: &Path) -> String {
    path.to_string_lossy().to_string()
}

fn now_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or(0)
}
