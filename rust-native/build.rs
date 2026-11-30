fn main() {
    let attributes = tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "window_action",
            "pick_folder",
            "notify",
            "launch_at_login",
            "sync_settings",
            "check_app_update",
            "download_app_update",
            "app_update_progress",
            "install_app_update",
        ]),
    );
    tauri_build::try_build(attributes).expect("failed to run tauri-build");
}
