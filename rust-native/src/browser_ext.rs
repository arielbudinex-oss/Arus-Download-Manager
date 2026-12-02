// Browser extension auto-install through user-level browser policy.
//
// Chrome and Edge only install store-hosted extensions silently on regular
// Windows PCs. After the user approves once in Arus, the app writes the
// public store entry to HKCU\Software\Policies\<vendor>\<browser>\
// ExtensionInstallForcelist. The browser installs the extension on its next
// start; removing the value uninstalls it again. Off-store force installs are
// restricted to domain or enterprise managed machines, so this module lists
// only browsers whose extension is published on their official store.

use serde_json::{json, Value};

struct BrowserDef {
    id: &'static str,
    name: &'static str,
    policy_key: &'static str,
    update_url: &'static str,
    store_id: &'static str,
}

const BROWSERS: &[BrowserDef] = &[
    BrowserDef {
        id: "chrome",
        name: "Chrome",
        policy_key: r"Software\Policies\Google\Chrome\ExtensionInstallForcelist",
        update_url: "https://clients2.google.com/service/update2/crx",
        // Fill in with the Chrome Web Store item ID after review approval.
        store_id: "",
    },
    BrowserDef {
        id: "edge",
        name: "Edge",
        policy_key: r"Software\Policies\Microsoft\Edge\ExtensionInstallForcelist",
        update_url: "https://edge.microsoft.com/extensionwebstorebase/v1/crx",
        // Fill in with the Edge Add-ons product ID after review approval.
        store_id: "",
    },
];

fn find(id: &str) -> Option<&'static BrowserDef> {
    BROWSERS.iter().find(|browser| browser.id == id)
}

pub fn valid_extension_id(value: &str) -> bool {
    value.len() == 32 && value.bytes().all(|byte| (b'a'..=b'p').contains(&byte))
}

fn store_id(browser: &BrowserDef) -> Option<String> {
    let env_key = match browser.id {
        "chrome" => "ARUS_CHROME_EXT_ID",
        _ => "ARUS_EDGE_EXT_ID",
    };
    let candidate = std::env::var(env_key)
        .ok()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| browser.store_id.to_string());
    let candidate = candidate.trim().to_string();
    valid_extension_id(&candidate).then_some(candidate)
}

fn browser_installed(id: &str) -> bool {
    if !cfg!(windows) {
        return false;
    }
    let parts: &[&str] = match id {
        "chrome" => &["Google", "Chrome", "Application", "chrome.exe"],
        "edge" => &["Microsoft", "Edge", "Application", "msedge.exe"],
        _ => return false,
    };
    ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"]
        .iter()
        .filter_map(|name| std::env::var_os(name))
        .any(|root| {
            let mut path = std::path::PathBuf::from(root);
            for part in parts {
                path.push(part);
            }
            path.is_file()
        })
}

pub fn snapshot() -> Value {
    let browsers: Vec<Value> = BROWSERS
        .iter()
        .map(|browser| {
            let store = store_id(browser);
            let enabled = store
                .as_deref()
                .map(|id| registry::has_entry(browser.policy_key, id))
                .unwrap_or(false);
            json!({
                "id": browser.id,
                "name": browser.name,
                "detected": browser_installed(browser.id),
                "storeReady": store.is_some(),
                "enabled": enabled,
            })
        })
        .collect();
    let supported = cfg!(windows);
    let store_ready = supported
        && browsers
            .iter()
            .any(|browser| browser["storeReady"].as_bool() == Some(true));
    json!({
        "supported": supported,
        "storeReady": store_ready,
        "browsers": browsers,
    })
}

pub fn enable(browser_id: &str) -> Result<bool, String> {
    let browser = find(browser_id).ok_or_else(|| "Unknown browser".to_string())?;
    if !cfg!(windows) {
        return Err("Automatic extension install is only available on Windows".to_string());
    }
    let id = store_id(browser)
        .ok_or_else(|| "This extension is not available in the store yet".to_string())?;
    registry::add_entry(browser.policy_key, &id, browser.update_url)
}

pub fn disable(browser_id: &str) -> Result<bool, String> {
    let browser = find(browser_id).ok_or_else(|| "Unknown browser".to_string())?;
    if !cfg!(windows) {
        return Err("Automatic extension install is only available on Windows".to_string());
    }
    let id = store_id(browser)
        .ok_or_else(|| "This extension is not available in the store yet".to_string())?;
    registry::remove_entry(browser.policy_key, &id)
}

#[cfg(windows)]
mod registry {
    use winreg::enums::{HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_SZ};
    use winreg::RegKey;

    fn value_has_id(value: &str, id: &str) -> bool {
        value
            .split(';')
            .next()
            .map(str::trim)
            .is_some_and(|first| first.eq_ignore_ascii_case(id))
    }

    pub(super) fn read_entries(key_path: &str) -> Result<Vec<(String, String)>, String> {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let key = match hkcu.open_subkey_with_flags(key_path, KEY_READ) {
            Ok(key) => key,
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(err) => return Err(err.to_string()),
        };
        let mut entries = Vec::new();
        for item in key.enum_values() {
            let Ok((name, value)) = item else { continue };
            if value.vtype != REG_SZ {
                continue;
            }
            if let Ok(text) = key.get_value::<String, _>(&name) {
                entries.push((name, text));
            }
        }
        Ok(entries)
    }

    pub fn has_entry(key_path: &str, id: &str) -> bool {
        read_entries(key_path)
            .map(|entries| entries.iter().any(|(_, value)| value_has_id(value, id)))
            .unwrap_or(false)
    }

    pub fn add_entry(key_path: &str, id: &str, update_url: &str) -> Result<bool, String> {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let (key, _) = hkcu.create_subkey(key_path).map_err(|err| err.to_string())?;
        let entries = read_entries(key_path)?;
        if entries.iter().any(|(_, value)| value_has_id(value, id)) {
            return Ok(false);
        }
        let next = entries
            .iter()
            .filter_map(|(name, _)| name.parse::<u32>().ok())
            .max()
            .unwrap_or(0)
            + 1;
        key.set_value(next.to_string(), &format!("{id};{update_url}"))
            .map_err(|err| err.to_string())?;
        Ok(true)
    }

    pub fn remove_entry(key_path: &str, id: &str) -> Result<bool, String> {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let key = match hkcu.open_subkey_with_flags(key_path, KEY_READ | KEY_WRITE) {
            Ok(key) => key,
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(false),
            Err(err) => return Err(err.to_string()),
        };
        let entries = read_entries(key_path)?;
        let removed = entries.iter().any(|(_, value)| value_has_id(value, id));
        if !removed {
            return Ok(false);
        }
        let mut kept_numbers = Vec::new();
        for (name, value) in &entries {
            if value_has_id(value, id) {
                let _ = key.delete_value(name);
                continue;
            }
            if let Ok(number) = name.parse::<u32>() {
                kept_numbers.push((number, value.clone()));
                let _ = key.delete_value(name);
            }
        }
        kept_numbers.sort_by_key(|(number, _)| *number);
        for (index, (_, value)) in kept_numbers.iter().enumerate() {
            key.set_value((index + 1).to_string(), value)
                .map_err(|err| err.to_string())?;
        }
        let remaining = read_entries(key_path)?.len();
        if remaining == 0 {
            drop(key);
            let _ = hkcu.delete_subkey(key_path);
        }
        Ok(true)
    }
}

#[cfg(not(windows))]
mod registry {
    pub fn has_entry(_key_path: &str, _id: &str) -> bool {
        false
    }

    pub fn add_entry(_key_path: &str, _id: &str, _update_url: &str) -> Result<bool, String> {
        Err("Automatic extension install is only available on Windows".to_string())
    }

    pub fn remove_entry(_key_path: &str, _id: &str) -> Result<bool, String> {
        Err("Automatic extension install is only available on Windows".to_string())
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    const A: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const B: &str = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

    struct Scratch(String);

    impl Scratch {
        fn new(tag: &str) -> Self {
            let path = format!(
                r"Software\Arus\PolicyTest-{}-{tag}",
                std::process::id()
            );
            let hkcu = RegKey::predef(HKEY_CURRENT_USER);
            let _ = hkcu.delete_subkey_all(&path);
            Self(path)
        }
    }

    impl Drop for Scratch {
        fn drop(&mut self) {
            let hkcu = RegKey::predef(HKEY_CURRENT_USER);
            let _ = hkcu.delete_subkey_all(&self.0);
        }
    }

    #[test]
    fn add_and_remove_roundtrip() {
        let scratch = Scratch::new("roundtrip");
        assert!(!registry::has_entry(&scratch.0, A));
        assert!(registry::add_entry(&scratch.0, A, "https://example.test/crx").unwrap());
        assert!(registry::has_entry(&scratch.0, A));
        assert!(!registry::add_entry(&scratch.0, A, "https://example.test/crx").unwrap());
        assert!(registry::remove_entry(&scratch.0, A).unwrap());
        assert!(!registry::has_entry(&scratch.0, A));
    }

    #[test]
    fn remove_keeps_other_browsers_entries() {
        let scratch = Scratch::new("others");
        assert!(registry::add_entry(&scratch.0, A, "https://example.test/crx").unwrap());
        assert!(registry::add_entry(&scratch.0, B, "https://example.test/crx").unwrap());
        assert!(registry::remove_entry(&scratch.0, A).unwrap());
        assert!(!registry::has_entry(&scratch.0, A));
        assert!(registry::has_entry(&scratch.0, B));
        let entries = registry::read_entries(&scratch.0).unwrap();
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].0, "1");
    }

    #[test]
    fn extension_id_validation() {
        assert!(valid_extension_id(A));
        assert!(!valid_extension_id(""));
        assert!(!valid_extension_id("zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz"));
        assert!(!valid_extension_id("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"));
    }
}
