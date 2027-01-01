//! The mailbox between Mac and iPhone in the user's own iCloud. The system does the sign-in, so MOG never sees a password.
//! It speaks the same language as the site in `web/api.ts`: numbered journals and pieces with names that say nothing. Everything arrives here already encrypted.
use crate::{e, now, setting_on, with_db, App, R, B64, KEYCHAIN};
use base64::Engine;
use serde_json::{json, Value};
use tauri::State;

/// Answers in the numbers of the site, so both mailboxes can be read the same way.
pub(crate) struct Reply { status: u16, body: Vec<u8>, version: Option<i64> }
fn reply(status: u16) -> Reply { Reply { status, body: vec![], version: None } }
fn is_id(i: &str) -> bool { i.len() == 64 && i.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)) }
/// Tests use a mailbox and a Keychain entry of their own.
fn zone() -> String { std::env::var("MOG_ICLOUD_ZONE").ok().filter(|z| z.len() < 40 && z.bytes().all(|b| b.is_ascii_alphanumeric())).unwrap_or_else(|| "MOG".into()) }
fn secret() -> String { if zone() == "MOG" { "icloud".into() } else { format!("icloud-{}", zone()) } }

/// state: ok, none (no Apple Account), restricted, wait, missing (this build has no right to use iCloud). user: a name Apple makes up for this app.
#[tauri::command(async)]
pub fn icloud_status() -> Value { let (state, user) = ck::status(); json!({"state": state, "user": user}) }
/// Runs only when the user signs in. The first device stores the key in iCloud, every other one finds it there.
#[tauri::command(async)]
pub fn icloud_login(fresh: String) -> R<()> {
    if fresh.len() != 43 || !fresh.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') { return Err("Invalid key".into()); }
    let k = ck::key(&fresh)?;
    crate::keys::set(KEYCHAIN, &secret(), k.as_bytes()).map_err(e)
}
#[tauri::command(async)]
pub fn icloud_key() -> Option<String> { crate::keys::get(KEYCHAIN, &secret()).ok().and_then(|b| String::from_utf8(b).ok()) }
/// wipe: also deletes the copy and the key in iCloud.
#[tauri::command(async)]
pub fn icloud_leave(wipe: bool) -> R<()> { if wipe { ck::wipe()?; } let _ = crate::keys::delete(KEYCHAIN, &secret()); Ok(()) }
#[tauri::command(async)]
pub fn icloud_sync(s: State<App>, method: String, what: String, body: Option<String>, v: Option<String>, id: Option<String>) -> R<Value> {
    if !with_db(&s, |db, _| Ok(setting_on(db, "full") && db.query_row("SELECT value FROM settings WHERE key='syncVia'", [], |r| r.get::<_, String>(0)).is_ok_and(|x| x == "\"icloud\"")))? { return Err("iCloud sync is off.".into()); }
    let bytes = B64.decode(body.unwrap_or_default()).map_err(e)?; let sent = bytes.len();
    let n = match v { Some(x) => Some(x.parse::<i64>().map_err(e)?), None => None };
    let blob = || id.as_deref().filter(|i| is_id(i)).map(|i| format!("b-{i}")).ok_or("Request not allowed");
    let r = match (method.as_str(), what.as_str()) {
        ("GET", "full") => ck::get_full(n),
        ("PUT", "full") => ck::put_full(n.ok_or("Request not allowed")?, &bytes),
        ("GET", "blob") => ck::get(&blob()?),
        ("PUT", "blob") => ck::put(&blob()?, &bytes),
        ("DELETE", "blob") => ck::delete(&blob()?),
        _ => return Err("Request not allowed".into()),
    };
    let (r, err) = match r { Ok(r) => (r, None), Err(x) => (reply(0), Some(x)) };
    if r.status != 204 || method != "GET" { with_db(&s, |db, _| db.execute("INSERT INTO network_log(ts,url,status,bytes,error) VALUES(?1,?2,?3,?4,?5)", rusqlite::params![now(), format!("{method} iCloud {what}"), r.status, r.body.len().max(sent) as i64, err]).map_err(e))?; }
    if let Some(x) = err { return Err(x); }
    Ok(json!({"status": r.status, "body": B64.encode(r.body), "version": r.version.map(|x| x.to_string())}))
}

#[cfg(feature = "probe")]
pub fn probe() {
    assert_ne!(zone(), "MOG", "only in a test zone");
    if std::env::args().any(|a| a == "wipe") { println!("wipe {:?}", icloud_leave(true)); return; }
    let show = |n: &str, r: R<Reply>| println!("{n}: {}", match r { Ok(r) => format!("{} v{:?} {} bytes", r.status, r.version, r.body.len()), Err(x) => x });
    let (st, user) = ck::status(); println!("status {st} user {}", user.clone().unwrap_or_default());
    println!("login {:?}", icloud_login("a".repeat(43))); if std::env::args().any(|a| a == "login") { return; } println!("second login keeps the key: {:?}", ck::key(&"b".repeat(43)).map(|k| k == icloud_key().unwrap_or_default()));
    show("empty", ck::get_full(None)); show("put 1", ck::put_full(1, b"one")); show("put 1 again", ck::put_full(1, b"two")); show("get", ck::get_full(None)); show("get same", ck::get_full(Some(1)));
    let h = [std::thread::spawn(|| ck::put_full(2, b"a")), std::thread::spawn(|| ck::put_full(2, b"b"))]; for t in h { show("race for 2", t.join().unwrap()); }
    show("piece", ck::put("b-x", &vec![7; 3_000_000])); show("piece again", ck::put("b-x", b"new")); show("piece get", ck::get("b-x")); show("delete", ck::delete("b-x")); show("gone", ck::get("b-x"));
}
#[cfg(any(target_os = "macos", target_os = "ios"))]
mod ck {
    use super::{reply, Reply, R};
    use block2::RcBlock;
    use objc2::{rc::Retained, runtime::ProtocolObject, AnyThread, Message};
    use objc2_cloud_kit::*;
    use objc2_foundation::{NSError, NSNumber, NSString, NSURL};
    use std::{sync::mpsc, time::Duration};
    const BOX: &str = "iCloud.com.mog.tradingjournal";
    /// Handed over once, from the queue of CloudKit to the waiting thread, and never used on both.
    struct Pass<T>(T);
    unsafe impl<T> Send for Pass<T> {}
    /// code of the error, seconds after which iCloud wants to be asked again
    type Fail = (isize, f64);
    fn allowed() -> bool {
        // Without the right in the signature, the system ends the app as soon as it asks for the container.
        let Some(d) = std::env::current_exe().ok().and_then(|x| x.parent().map(|p| p.to_path_buf())) else { return false };
        !cfg!(feature = "trial") && ["embedded.mobileprovision", "../embedded.provisionprofile"].iter().any(|f| std::fs::read(d.join(f)).is_ok_and(|b| b.windows(BOX.len()).any(|w| w == BOX.as_bytes())))
    }
    fn s(x: &str) -> Retained<NSString> { NSString::from_str(x) }
    fn container() -> R<Retained<CKContainer>> { if allowed() { Ok(unsafe { CKContainer::containerWithIdentifier(&s(BOX)) }) } else { Err("This build of MOG is not allowed to use iCloud.".into()) } }
    fn db() -> R<Retained<CKDatabase>> { Ok(unsafe { container()?.privateCloudDatabase() }) }
    fn zone_id() -> Retained<CKRecordZoneID> { unsafe { CKRecordZoneID::initWithZoneName_ownerName(CKRecordZoneID::alloc(), &s(&super::zone()), CKCurrentUserDefaultName) } }
    fn rid(name: &str) -> Retained<CKRecordID> { unsafe { CKRecordID::initWithRecordName_zoneID(CKRecordID::alloc(), &s(name), &zone_id()) } }
    fn fail(x: *mut NSError) -> Option<Fail> { let x = unsafe { x.as_ref() }?; let after = unsafe { x.userInfo().objectForKey(CKErrorRetryAfterKey) }.and_then(|v| v.downcast::<NSNumber>().ok()).map_or(0., |n| n.doubleValue()); Some((x.code(), after)) }
    /// Starts one request and waits for its answer.
    fn wait<T: 'static>(start: impl FnOnce(mpsc::Sender<Pass<Result<T, Fail>>>)) -> Result<T, Fail> { let (tx, rx) = mpsc::channel(); start(tx); rx.recv_timeout(Duration::from_secs(90)).map(|p| p.0).unwrap_or(Err((4, 0.))) }
    /// iCloud asks for a pause when many pieces arrive at once.
    fn patient<T>(f: impl Fn() -> Result<T, Fail>) -> Result<T, Fail> { let mut i = 0; loop { match f() { Err((6 | 7 | 23, after)) if i < 4 && after <= 40. => { i += 1; std::thread::sleep(Duration::from_secs_f64(after.max(2.))); } r => return r } } }
    fn text(c: isize) -> String {
        match c {
            3 | 4 | 34 => "No connection. Changes stay on this device and are sent later.".into(),
            9 => "This device is not signed in to iCloud. Sign in with your Apple Account in the system settings.".into(),
            25 => "Your iCloud storage is full. Changes stay on this device until there is room.".into(),
            28 => "The copy in iCloud was deleted. Sign in again to make a new one.".into(),
            32 => "This Apple Account may not use iCloud here.".into(),
            36 => "iCloud needs your attention. Open the system settings and confirm your Apple Account.".into(),
            6 | 7 | 23 => "iCloud is busy. MOG tries again in a minute.".into(),
            c => format!("iCloud answered with error {c}."),
        }
    }
    fn fetch(name: &str) -> Result<Option<Retained<CKRecord>>, Fail> {
        let d = db().map_err(|_| (8, 0.))?; let id = rid(name);
        match patient(|| wait(|tx| unsafe { d.fetchRecordWithID_completionHandler(&id, &RcBlock::new(move |r: *mut CKRecord, x: *mut NSError| { let _ = tx.send(Pass(match r.as_ref() { Some(r) => Ok(r.retain()), None => Err(fail(x).unwrap_or((1, 0.))) })); })) })) { Ok(r) => Ok(Some(r)), Err((11 | 26, _)) => Ok(None), Err(x) => Err(x) }
    }
    fn save(r: &CKRecord) -> Result<(), Fail> { let d = db().map_err(|_| (8, 0.))?; patient(|| wait(|tx| unsafe { d.saveRecord_completionHandler(r, &RcBlock::new(move |_: *mut CKRecord, x: *mut NSError| { let _ = tx.send(Pass(fail(x).map_or(Ok(()), Err))); })) })) }
    fn new(kind: &str, name: &str) -> Retained<CKRecord> { unsafe { CKRecord::initWithRecordType_recordID(CKRecord::alloc(), &s(kind), &rid(name)) } }
    /// The bytes travel as a file. It stays until the record is saved.
    struct File(std::path::PathBuf);
    impl Drop for File { fn drop(&mut self) { let _ = std::fs::remove_file(&self.0); } }
    fn attach(r: &CKRecord, b: &[u8]) -> R<File> {
        static N: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
        let f = File(std::env::temp_dir().join(format!("mog-{}-{}.box", std::process::id(), N.fetch_add(1, std::sync::atomic::Ordering::Relaxed)))); std::fs::write(&f.0, b).map_err(crate::e)?;
        unsafe { let a = CKAsset::initWithFileURL(CKAsset::alloc(), &NSURL::fileURLWithPath(&s(&f.0.to_string_lossy()))); r.setObject_forKey(Some(ProtocolObject::from_ref(&*a)), &s("d")); } Ok(f)
    }
    fn bytes(r: &CKRecord) -> R<Vec<u8>> { let p = unsafe { r.objectForKey(&s("d")) }.and_then(|v| { let o: &objc2::runtime::AnyObject = (*v).as_ref(); o.downcast_ref::<CKAsset>().and_then(|a| unsafe { a.fileURL() }) }).and_then(|u| u.path()).ok_or("A part in iCloud has no content.")?; std::fs::read(p.to_string()).map_err(crate::e) }
    fn number(r: &CKRecord) -> i64 { unsafe { r.objectForKey(&s("n")) }.and_then(|v| { let o: &objc2::runtime::AnyObject = (*v).as_ref(); o.downcast_ref::<NSNumber>().map(|n| n.longLongValue()) }).unwrap_or(0) }

    pub fn status() -> (&'static str, Option<String>) {
        let Ok(c) = container() else { return ("missing", None) };
        let st = wait(|tx| unsafe { c.accountStatusWithCompletionHandler(&RcBlock::new(move |a: CKAccountStatus, _: *mut NSError| { let _ = tx.send(Pass(Ok(a))); })) });
        match st { Ok(CKAccountStatus::Available) => {} Ok(CKAccountStatus::NoAccount) => return ("none", None), Ok(CKAccountStatus::Restricted) => return ("restricted", None), _ => return ("wait", None) }
        ("ok", wait(|tx| unsafe { c.fetchUserRecordIDWithCompletionHandler(&RcBlock::new(move |r: *mut CKRecordID, x: *mut NSError| { let _ = tx.send(Pass(match r.as_ref() { Some(r) => Ok(r.recordName().to_string()), None => Err(fail(x).unwrap_or((1, 0.))) })); })) }).ok())
    }
    fn make_zone() -> Result<(), Fail> { let d = db().map_err(|_| (8, 0.))?; let z = unsafe { CKRecordZone::initWithZoneID(CKRecordZone::alloc(), &zone_id()) }; patient(|| wait(|tx| unsafe { d.saveRecordZone_completionHandler(&z, &RcBlock::new(move |_: *mut CKRecordZone, x: *mut NSError| { let _ = tx.send(Pass(fail(x).map_or(Ok(()), Err))); })) })) }
    pub fn key(fresh: &str) -> R<String> {
        container()?; make_zone().map_err(|x| text(x.0))?;
        for _ in 0..2 {
            // An encrypted field: Apple stores it, but it opens only on devices of this Apple Account.
            if let Some(r) = fetch("key").map_err(|x| text(x.0))? { return unsafe { r.encryptedValues().objectForKey(&s("k")) }.and_then(|v| { let o: &objc2::runtime::AnyObject = (*v).as_ref(); o.downcast_ref::<NSString>().map(|x| x.to_string()) }).filter(|k| k.len() == 43).ok_or("The key in your iCloud cannot be read. Delete the copy in iCloud and sign in again.".into()); }
            let r = new("Key", "key"); unsafe { r.encryptedValues().setObject_forKey(Some(ProtocolObject::from_ref(&*s(fresh))), &s("k")); }
            match save(&r) { Ok(()) => return Ok(fresh.into()), Err((14, _)) => continue, Err(x) => return Err(text(x.0)) }
        }
        Err("Another device is signing in at the moment. Try again.".into())
    }
    pub fn wipe() -> R<()> { let d = db()?; match patient(|| wait(|tx| unsafe { d.deleteRecordZoneWithID_completionHandler(&zone_id(), &RcBlock::new(move |_: *mut CKRecordZoneID, x: *mut NSError| { let _ = tx.send(Pass(fail(x).map_or(Ok(()), Err))); })) })) { Ok(()) | Err((26 | 28, _)) => Ok(()), Err(x) => Err(text(x.0)) } }
    pub fn get_full(have: Option<i64>) -> R<Reply> { let Some(r) = fetch("journal").map_err(|x| text(x.0))? else { return Ok(reply(404)) }; let n = number(&r); Ok(if have == Some(n) { Reply { version: Some(n), ..reply(204) } } else { Reply { status: 200, body: bytes(&r)?, version: Some(n) } }) }
    /// iCloud only takes a change to the state it was based on. So two devices never overwrite each other.
    pub fn put_full(n: i64, b: &[u8]) -> R<Reply> {
        let r = match fetch("journal").map_err(|x| text(x.0))? { Some(r) => r, None => new("Journal", "journal") }; if number(&r) + 1 != n { return Ok(reply(409)); }
        let _f = attach(&r, b)?; unsafe { r.setObject_forKey(Some(ProtocolObject::from_ref(&*NSNumber::new_i64(n))), &s("n")); }
        match save(&r) { Ok(()) => Ok(Reply { version: Some(n), ..reply(204) }), Err((14, _)) => Ok(reply(409)), Err(x) => Err(text(x.0)) }
    }
    pub fn get(name: &str) -> R<Reply> { Ok(match fetch(name).map_err(|x| text(x.0))? { Some(r) => Reply { status: 200, body: bytes(&r)?, version: None }, None => reply(404) }) }
    pub fn put(name: &str, b: &[u8]) -> R<Reply> {
        let mut r = new("Piece", name);
        for _ in 0..3 { let _f = attach(&r, b)?; match save(&r) { Ok(()) => return Ok(reply(204)), Err((14, _)) => r = fetch(name).map_err(|x| text(x.0))?.unwrap_or_else(|| new("Piece", name)), Err(x) => return Err(text(x.0)) } }
        Err("Another device is saving at the moment. MOG tries again in a minute.".into())
    }
    pub fn delete(name: &str) -> R<Reply> { let d = db()?; match patient(|| wait(|tx| unsafe { d.deleteRecordWithID_completionHandler(&rid(name), &RcBlock::new(move |_: *mut CKRecordID, x: *mut NSError| { let _ = tx.send(Pass(fail(x).map_or(Ok(()), Err))); })) })) { Ok(()) | Err((11 | 26, _)) => Ok(reply(204)), Err(x) => Err(text(x.0)) } }
}

/// Windows has no iCloud of its own for apps. Everything answers "missing", so the rest of MOG needs no special case.
#[cfg(not(any(target_os = "macos", target_os = "ios")))]
mod ck {
    use super::{Reply, R};
    const NO: &str = "iCloud sign-in works on Mac, iPhone and iPad. On Windows, sign in with Google.";
    pub fn status() -> (&'static str, Option<String>) { ("missing", None) }
    pub fn key(_: &str) -> R<String> { Err(NO.into()) }
    pub fn wipe() -> R<()> { Err(NO.into()) }
    pub fn get_full(_: Option<i64>) -> R<Reply> { Err(NO.into()) }
    pub fn put_full(_: i64, _: &[u8]) -> R<Reply> { Err(NO.into()) }
    pub fn get(_: &str) -> R<Reply> { Err(NO.into()) }
    pub fn put(_: &str, _: &[u8]) -> R<Reply> { Err(NO.into()) }
    pub fn delete(_: &str) -> R<Reply> { Err(NO.into()) }
}
#[cfg(test)]
mod tests {
    #[test] fn piece_names_are_checked() { assert!(super::is_id(&"a1".repeat(32))); for x in ["", "../key", "journal"] { assert!(!super::is_id(x)); } assert!(!super::is_id(&"A".repeat(64))); }
    #[test] fn a_build_without_the_right_never_touches_icloud() { assert_eq!(super::ck::status(), ("missing", None)); assert!(super::ck::key(&"a".repeat(43)).is_err()); assert!(super::ck::wipe().is_err()); assert!(super::ck::get_full(None).is_err()); }
}
