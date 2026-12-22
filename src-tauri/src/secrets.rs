use crate::error::{AppError, Result};
use std::sync::Mutex;

// The app's first name. Changing it would lose the keys people have saved.
const SERVICE: &str = "YouTube Deep Search";
const ACCOUNT: &str = "openrouter-api-key";

/// The OpenRouter key. Read from the OS keychain once, then held in memory so the
/// system does not prompt on every request. Never sent to the webview.
pub struct KeyStore {
    cached: Mutex<Option<Option<String>>>,
    persistent: bool,
}

fn denied(e: keyring::Error) -> AppError {
    AppError::new("keychain", format!("The system keychain refused access: {e}"))
}

impl KeyStore {
    pub fn system() -> Self {
        Self { cached: Mutex::new(None), persistent: true }
    }
    /// For tests: nothing touches the real keychain.
    pub fn in_memory(key: Option<String>) -> Self {
        Self { cached: Mutex::new(Some(key)), persistent: false }
    }
    pub fn get(&self) -> Result<Option<String>> {
        let mut cached = self.cached.lock().unwrap_or_else(|e| e.into_inner());
        if cached.is_none() {
            *cached = Some(match keyring::Entry::new(SERVICE, ACCOUNT).and_then(|e| e.get_password()) {
                Ok(k) => Some(k),
                Err(keyring::Error::NoEntry) => None,
                Err(e) => return Err(denied(e)),
            });
        }
        Ok(cached.clone().flatten())
    }
    pub fn require(&self) -> Result<String> {
        self.get()?.ok_or_else(|| AppError::new("no_key", "Add your OpenRouter API key in Settings to use AI features."))
    }
    pub fn set(&self, key: Option<String>) -> Result<()> {
        if self.persistent {
            let entry = keyring::Entry::new(SERVICE, ACCOUNT).map_err(denied)?;
            match &key {
                Some(k) => entry.set_password(k).map_err(denied)?,
                None => match entry.delete_credential() {
                    Ok(()) | Err(keyring::Error::NoEntry) => {}
                    Err(e) => return Err(denied(e)),
                },
            }
        }
        *self.cached.lock().unwrap_or_else(|e| e.into_inner()) = Some(key);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_key_is_a_clear_error() {
        let s = KeyStore::in_memory(None);
        assert_eq!(s.require().unwrap_err().code, "no_key");
        s.set(Some("k".into())).unwrap();
        assert_eq!(s.require().unwrap(), "k");
        s.set(None).unwrap();
        assert_eq!(s.get().unwrap(), None);
    }
}
