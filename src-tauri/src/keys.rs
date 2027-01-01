//! API keys and sync keys, always in the store of the system: Keychain on Apple systems, Credential Manager on Windows. Never in a file or the database.
#[cfg(target_vendor = "apple")]
pub use security_framework::passwords::{delete_generic_password as delete, get_generic_password as get, set_generic_password as set};

#[cfg(windows)]
mod win {
    use crate::{e, R};
    fn at(service: &str, name: &str) -> R<keyring::Entry> { keyring::Entry::new(service, name).map_err(e) }
    pub fn get(service: &str, name: &str) -> R<Vec<u8>> { at(service, name)?.get_secret().map_err(e) }
    pub fn set(service: &str, name: &str, v: &[u8]) -> R<()> { at(service, name)?.set_secret(v).map_err(e) }
    pub fn delete(service: &str, name: &str) -> R<()> { at(service, name)?.delete_credential().map_err(e) }
}
#[cfg(windows)]
pub use win::{delete, get, set};

#[cfg(not(any(target_vendor = "apple", windows)))]
mod none {
    use crate::R;
    const NO: &str = "Keys can only be saved on Mac, iPhone, iPad and Windows.";
    pub fn get(_: &str, _: &str) -> R<Vec<u8>> { Err(NO.into()) }
    pub fn set(_: &str, _: &str, _: &[u8]) -> R<()> { Err(NO.into()) }
    pub fn delete(_: &str, _: &str) -> R<()> { Err(NO.into()) }
}
#[cfg(not(any(target_vendor = "apple", windows)))]
pub use none::{delete, get, set};
