//! Copies of the journal in the user's own iCloud Drive or Google Drive folder. MOG only writes files; the system uploads them.
//! The open database never lives in such a folder: syncing a live SQLite file can damage it.
use crate::{copy_tree, e, inside, now, pack, snapshot, App, R};
use serde_json::{json, Value};
use std::{fs, path::{Path, PathBuf}, time::UNIX_EPOCH};
use tauri::State;

const EVERY: i64 = 5 * 60_000;
const DAY: i64 = 86_400_000;
const KEEP: usize = 14;
const LATEST: &str = "MOG latest.mogbackup";
pub const FILES: [&str; 3] = ["Screenshots", "Attachments", "Imports/Processed"];

struct Root { id: String, name: String, path: PathBuf }

fn base() -> R<PathBuf> { if cfg!(feature = "trial") { return Ok("/nonexistent".into()); } std::env::var("MOG_CLOUD").map(PathBuf::from).or_else(|_| crate::user_home()) }
fn roots(base: &Path) -> Vec<Root> {
    let mut v = vec![];
    let ic = base.join("Library/Mobile Documents/com~apple~CloudDocs");
    if ic.is_dir() { v.push(Root { id: "icloud".into(), name: "iCloud Drive".into(), path: ic }); }
    let mut g: Vec<_> = fs::read_dir(base.join("Library/CloudStorage")).map(|r| r.flatten().map(|f| f.path()).collect()).unwrap_or_default();
    g.sort();
    for p in g {
        let n = p.file_name().unwrap_or_default().to_string_lossy().to_string();
        let Some(mail) = n.strip_prefix("GoogleDrive-") else { continue };
        // The folder name follows the language of Google Drive. Shared drives are never used.
        let Some(d) = ["My Drive", "Meine Ablage"].iter().map(|x| p.join(x)).find(|x| x.is_dir()) else { continue };
        v.push(Root { name: format!("Google Drive ({mail})"), id: n, path: d });
    }
    #[cfg(windows)]
    pc(base, &mut v);
    v
}
/// On Windows the same services use folders in the user folder, and Google Drive a drive letter of its own.
#[cfg(windows)]
fn pc(base: &Path, v: &mut Vec<Root>) {
    for (id, name, dir) in [("icloud", "iCloud Drive", "iCloudDrive"), ("onedrive", "OneDrive", "OneDrive")] { let p = base.join(dir); if p.is_dir() && !v.iter().any(|r| r.id == id) { v.push(Root { id: id.into(), name: name.into(), path: p }); } }
    if std::env::var("MOG_CLOUD").is_ok() || cfg!(test) { return; }
    for l in b'D'..=b'Z' { if let Some(d) = ["My Drive", "Meine Ablage"].iter().map(|x| PathBuf::from(format!("{}:\\{x}", l as char))).find(|x| x.is_dir()) { v.push(Root { id: "gdrive".into(), name: "Google Drive".into(), path: d }); break; } }
}
/// iCloud leaves its folder behind after signing out, so a file there may never be uploaded. None: the system does not say.
#[cfg(target_os = "macos")]
fn upload(p: &Path) -> (Option<bool>, Option<bool>, Option<String>) {
    use objc2_foundation::{NSArray, NSError, NSNumber, NSString, NSURL, NSURLIsUbiquitousItemKey, NSURLUbiquitousItemIsUploadedKey, NSURLUbiquitousItemUploadingErrorKey};
    let url = NSURL::fileURLWithPath(&NSString::from_str(&p.to_string_lossy()));
    unsafe {
        let keys = NSArray::from_slice(&[NSURLIsUbiquitousItemKey, NSURLUbiquitousItemIsUploadedKey, NSURLUbiquitousItemUploadingErrorKey]);
        let Ok(m) = url.resourceValuesForKeys_error(&keys) else { return (None, None, None) };
        // The key is simply missing for a file no cloud takes care of.
        let b = |k| m.objectForKey(k).and_then(|x| x.downcast::<NSNumber>().ok()).map(|x| x.boolValue());
        (Some(b(NSURLIsUbiquitousItemKey).unwrap_or(false)), b(NSURLUbiquitousItemIsUploadedKey), m.objectForKey(NSURLUbiquitousItemUploadingErrorKey).and_then(|x| x.downcast::<NSError>().ok()).map(|x| x.localizedDescription().to_string()))
    }
}
#[cfg(not(target_os = "macos"))]
fn upload(_: &Path) -> (Option<bool>, Option<bool>, Option<String>) { (None, None, None) }

/// Kept beside the journal, not in it, so a restored journal on another Mac does not switch anything on.
fn conf(home: &Path) -> Value { fs::read_to_string(home.join("cloud.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_else(|| json!({})) }
fn keep(home: &Path, c: &Value) -> R<()> { let t = home.join("cloud.json.tmp"); fs::write(&t, c.to_string()).map_err(e)?; fs::rename(t, home.join("cloud.json")).map_err(e) }
/// Every Mac gets a folder of its own, so two Macs never overwrite each other.
fn machine() -> String {
    let n = if cfg!(windows) { std::env::var("COMPUTERNAME").unwrap_or_default() } else { std::process::Command::new("/usr/sbin/scutil").args(["--get", "ComputerName"]).output().ok().map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string()).unwrap_or_default() };
    let n: String = n.chars().filter(|c| c.is_alphanumeric() || " -_’'".contains(*c)).take(40).collect();
    format!("{} {:04x}", if n.trim().is_empty() { if cfg!(windows) { "PC" } else { "Mac" } } else { n.trim() }, now() & 0xffff)
}
fn plain(x: std::io::Error) -> String {
    match x.raw_os_error() {
        Some(5) if cfg!(windows) => "Windows did not let MOG use the cloud folder. Check that you may write to it.".into(),
        Some(1) | Some(13) if !cfg!(windows) => "macOS did not let MOG use the cloud folder. Allow it in System Settings, Privacy & Security, Files and Folders.".into(),
        Some(28) if !cfg!(windows) => "There is not enough space on this device.".into(),
        Some(112) if cfg!(windows) => "There is not enough space on this computer.".into(),
        _ => x.to_string(),
    }
}
fn target(home: &Path, base: &Path) -> R<Option<PathBuf>> {
    let c = conf(home);
    let (Some(id), Some(m)) = (c["provider"].as_str(), c["machine"].as_str()) else { return Ok(None) };
    let r = roots(base).into_iter().find(|r| r.id == id).ok_or("The cloud folder is not available. Check that you are signed in.")?;
    Ok(Some(inside(&r.path.join("MOG"), m)?))
}
fn age(p: &Path) -> i64 { fs::metadata(p).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0) }
fn dailies(d: &Path) -> Vec<(i64, PathBuf)> {
    let mut v: Vec<(i64, PathBuf)> = fs::read_dir(d).map(|r| r.flatten().filter_map(|f| { let n = f.file_name().to_string_lossy().to_string(); n.strip_prefix("MOG-")?.strip_suffix("-daily.mogbackup")?.parse().ok().map(|t| (t, f.path())) }).collect()).unwrap_or_default();
    v.sort_by_key(|x| std::cmp::Reverse(x.0)); v
}
/// Puts a finished file in place in one step, so the cloud never sees half a backup.
fn place(from: &Path, to: &Path) -> R<()> {
    if fs::rename(from, to).is_ok() { return Ok(()); }
    let t = to.with_extension("part");
    let r = fs::copy(from, &t).and_then(|_| fs::rename(&t, to)).map_err(plain);
    if r.is_err() { let _ = fs::remove_file(&t); }
    r
}
/// Images and original files are copied once each. Files deleted here stay there, because older copies may need them.
fn mirror(a: &Path, b: &Path) -> R<()> {
    let Ok(l) = fs::read_dir(a) else { return Ok(()) };
    for f in l.flatten() {
        let (p, q) = (f.path(), b.join(f.file_name()));
        if f.file_name().to_string_lossy().starts_with('.') { continue; }
        if p.is_dir() { mirror(&p, &q)?; continue; }
        if fs::metadata(&q).map(|m| m.len()).ok() == fs::metadata(&p).map(|m| m.len()).ok() { continue; }
        fs::create_dir_all(b).map_err(plain)?;
        let t = b.join(format!("{}.part", f.file_name().to_string_lossy()));
        fs::copy(&p, &t).and_then(|_| fs::rename(&t, &q)).map_err(plain)?;
    }
    Ok(())
}
fn write(s: &App, base: &Path, force: bool) -> R<bool> {
    let mut saved = s.saved.lock().map_err(e)?;
    let Some(to) = target(&s.home, base)? else { return Ok(false) };
    let (tmp, dir, seen) = {
        let g = s.inner.lock().map_err(e)?;
        let Some(db) = g.db.as_ref() else { return Ok(false) };
        let changes = || db.query_row("SELECT total_changes()", [], |r| r.get::<_, i64>(0)).map_err(e);
        if !force && *saved == Some(changes()?) { return Ok(false); }
        // A new, empty journal must not become the newest copy.
        let n: i64 = db.query_row("SELECT (SELECT count(*) FROM trades)+(SELECT count(*) FROM journal_entries)", [], |r| r.get(0)).map_err(e)?;
        if n == 0 { return Ok(false); }
        let t = g.dir.join("Cache").join(format!("cloud-{}.sqlite", now()));
        snapshot(db, &t)?;
        (t, g.dir.clone(), changes()?)
    };
    // The journal is free again from here on. Packing and copying do not hold up the app.
    let zip = tmp.with_extension("mogbackup");
    let r = (|| -> R<()> {
        pack(&dir, &tmp, &zip, "cloud", None, &[])?;
        fs::create_dir_all(&to).map_err(plain)?;
        for d in FILES { mirror(&dir.join(d), &to.join("Files").join(d))?; }
        let old = dailies(&to);
        if old.first().is_none_or(|x| now() - x.0 >= DAY) {
            let day = zip.with_extension("day"); fs::copy(&zip, &day).map_err(plain)?;
            let r = place(&day, &to.join(format!("MOG-{}-daily.mogbackup", now()))); let _ = fs::remove_file(&day); r?;
            for x in dailies(&to).into_iter().skip(KEEP) { let _ = fs::remove_file(x.1); }
        }
        place(&zip, &to.join(LATEST))
    })();
    let _ = fs::remove_file(&tmp); let _ = fs::remove_file(&zip);
    r?; *saved = Some(seen); Ok(true)
}
pub fn save(s: &App, base: &Path, force: bool) -> R<bool> {
    let c = conf(&s.home);
    if c["provider"].is_null() || (!force && c["error"].is_null() && now() - c["last"].as_i64().unwrap_or(0) < EVERY) { return Ok(false); }
    run(s, base, force)
}
fn run(s: &App, base: &Path, force: bool) -> R<bool> {
    let r = write(s, base, force);
    let mut c = conf(&s.home);
    match &r { Ok(true) => { c["last"] = json!(now()); c["error"] = Value::Null } Ok(false) => return r, Err(x) => c["error"] = json!(x) }
    keep(&s.home, &c)?; r
}
/// Called when MOG quits: whatever changed since the last copy still goes out.
pub fn last_call(s: &App) { if let Ok(b) = base() { let _ = run(s, &b, false); } }

fn status(home: &Path, base: &Path) -> R<Value> {
    let c = conf(home); let rs = roots(base); let mut copies = vec![]; let mut file = Value::Null;
    if let Some(r) = rs.iter().find(|r| Some(r.id.as_str()) == c["provider"].as_str()) {
        let me = c["machine"].as_str().unwrap_or("");
        for m in fs::read_dir(r.path.join("MOG")).map(|r| r.flatten().collect::<Vec<_>>()).unwrap_or_default() {
            let mac = m.file_name().to_string_lossy().to_string();
            for f in fs::read_dir(m.path()).map(|r| r.flatten().collect::<Vec<_>>()).unwrap_or_default() {
                let n = f.file_name().to_string_lossy().to_string(); if !n.ends_with(".mogbackup") { continue; }
                copies.push(json!({"mac": mac.rsplit_once(' ').map(|x| x.0).unwrap_or(&mac), "mine": mac == me, "latest": n == LATEST, "path": f.path(), "size": f.metadata().map(|m| m.len()).unwrap_or(0), "at": age(&f.path())}));
            }
        }
        copies.sort_by_key(|x| std::cmp::Reverse((x["at"].as_i64().unwrap_or(0), x["latest"].as_bool())));
        let l = r.path.join("MOG").join(me).join(LATEST);
        if l.exists() { let (cloud, up, err) = upload(&l); file = json!({"cloud": cloud, "uploaded": up, "error": err}); }
    }
    Ok(json!({"options": rs.iter().map(|r| json!({"id": r.id, "name": r.name})).collect::<Vec<_>>(), "on": c["provider"], "last": c["last"], "error": c["error"], "file": file, "copies": copies}))
}
fn choose(s: &App, base: &Path, id: Option<String>) -> R<()> {
    let _g = s.saved.lock().map_err(e)?;
    let mut c = conf(&s.home);
    if let Some(i) = &id { if !roots(base).iter().any(|r| &r.id == i) { return Err("This cloud folder is not available on this computer.".into()); } }
    if c["machine"].is_null() { c["machine"] = json!(machine()); }
    c["provider"] = json!(id); c["last"] = Value::Null; c["error"] = Value::Null;
    keep(&s.home, &c)
}

#[tauri::command(async)]
pub fn cloud_status(s: State<App>) -> R<Value> { status(&s.home, &base()?) }
/// Turning it off only stops new copies. Nothing in the cloud is deleted.
#[tauri::command(async)]
pub fn cloud_set(s: State<App>, provider: Option<String>) -> R<Value> { let b = base()?; let on = provider.is_some(); choose(&s, &b, provider)?; if on { let _ = save(&s, &b, true); } status(&s.home, &b) }
#[tauri::command(async)]
pub fn cloud_save(s: State<App>, force: bool) -> R<bool> { save(&s, &base()?, force) }
#[tauri::command(async)]
pub fn cloud_reveal(s: State<App>) -> R<()> { let p = target(&s.home, &base()?)?.ok_or("Cloud saving is off.")?; crate::show(&p) }

/// Images that belong to a cloud copy lie beside it.
pub fn beside(path: &str, to: &Path) -> R<()> {
    let p = Path::new(path); let n = p.file_name().unwrap_or_default().to_string_lossy();
    if n != LATEST && !n.ends_with("-daily.mogbackup") { return Ok(()); }
    if let Some(f) = p.parent().map(|x| x.join("Files")) { for d in FILES { copy_tree(&f.join(d), &to.join(d))?; } }
    Ok(())
}
/// Known by the name of the folder. OneDrive for work adds the company ("OneDrive - Firm"), Dropbox the kind of account ("Dropbox (Personal)").
pub fn synced(p: &Path) -> bool {
    p.components().filter_map(|c| c.as_os_str().to_str()).map(str::to_lowercase).any(|n| matches!(n.as_str(), "mobile documents" | "cloudstorage" | "onedrive" | "iclouddrive" | "my drive" | "meine ablage" | "dropbox") || n.starts_with("onedrive - ") || n.starts_with("dropbox ("))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tests::{app, tmp};
    fn fake() -> PathBuf { let b = tmp("cloud"); fs::create_dir_all(b.join("Library/Mobile Documents/com~apple~CloudDocs")).unwrap(); fs::create_dir_all(b.join("Library/CloudStorage/GoogleDrive-a@b.c/Meine Ablage")).unwrap(); fs::create_dir_all(b.join("Library/CloudStorage/Dropbox")).unwrap(); b }
    fn note(a: &App, id: &str) { a.inner.lock().unwrap().db.as_ref().unwrap().execute("INSERT INTO journal_entries(id,period,day,post,updated_at) VALUES(?1,'day',?1,'{}',1)", [id]).unwrap(); }
    fn notes(a: &App) -> i64 { a.inner.lock().unwrap().db.as_ref().unwrap().query_row("SELECT count(*) FROM journal_entries", [], |r| r.get(0)).unwrap() }
    fn due(a: &App) { let mut c = conf(&a.home); c["last"] = json!(0); keep(&a.home, &c).unwrap(); }
    #[test] fn finds_icloud_and_google_only() { let b = fake(); assert_eq!(roots(&b).iter().map(|r| r.id.as_str()).collect::<Vec<_>>(), ["icloud", "GoogleDrive-a@b.c"]); assert!(roots(&tmp("none")).is_empty()); }
    #[test] fn off_until_chosen_and_never_saves_an_empty_journal() { let (b, a) = (fake(), app(&tmp("c1"))); note(&a, "x"); assert!(!save(&a, &b, true).unwrap()); let a = app(&tmp("c2")); choose(&a, &b, Some("icloud".into())).unwrap(); assert!(!save(&a, &b, true).unwrap()); assert!(status(&a.home, &b).unwrap()["copies"].as_array().unwrap().is_empty()); assert!(choose(&a, &b, Some("nope".into())).is_err()); }
    #[test] fn saves_only_after_changes_and_waits_between() { let (b, a) = (fake(), app(&tmp("c3"))); note(&a, "x"); choose(&a, &b, Some("icloud".into())).unwrap(); assert!(save(&a, &b, false).unwrap()); note(&a, "y"); assert!(!save(&a, &b, false).unwrap(), "too soon"); due(&a); assert!(save(&a, &b, false).unwrap()); due(&a); assert!(!save(&a, &b, false).unwrap(), "nothing new"); assert_eq!(status(&a.home, &b).unwrap()["copies"].as_array().unwrap().len(), 2); assert_eq!(fs::read_dir(a.home.join("Cache")).unwrap().count(), 0); }
    #[test] fn quitting_saves_the_rest() { let (b, a) = (fake(), app(&tmp("c4"))); note(&a, "x"); choose(&a, &b, Some("GoogleDrive-a@b.c".into())).unwrap(); save(&a, &b, true).unwrap(); note(&a, "y"); assert!(run(&a, &b, false).unwrap()); let l = conf(&a.home)["last"].clone(); assert!(!run(&a, &b, false).unwrap()); assert_eq!(conf(&a.home)["last"], l); let n = app(&tmp("c5")); choose(&n, &b, Some("GoogleDrive-a@b.c".into())).unwrap(); let p = status(&n.home, &b).unwrap()["copies"].as_array().unwrap().iter().find(|x| x["latest"] == json!(true)).unwrap()["path"].as_str().unwrap().to_string(); crate::restore(&n, p, None).unwrap(); assert_eq!(notes(&n), 2); }
    #[test] fn another_mac_gets_everything_and_has_its_own_folder() { let (b, a) = (fake(), app(&tmp("c6"))); note(&a, "x"); fs::create_dir_all(a.home.join("Screenshots/2026-12")).unwrap(); fs::write(a.home.join("Screenshots/2026-12/s.png"), b"img").unwrap(); choose(&a, &b, Some("icloud".into())).unwrap(); save(&a, &b, true).unwrap();
        let n = app(&tmp("c7")); choose(&n, &b, Some("icloud".into())).unwrap(); let mut c = conf(&n.home); c["machine"] = json!("Other 0001"); keep(&n.home, &c).unwrap(); let st = status(&n.home, &b).unwrap(); let x = st["copies"][0].clone(); assert_eq!(x["mine"], json!(false)); crate::restore(&n, x["path"].as_str().unwrap().into(), None).unwrap(); assert_eq!(notes(&n), 1); assert_eq!(fs::read(n.home.join("Screenshots/2026-12/s.png")).unwrap(), b"img"); save(&n, &b, true).unwrap(); assert_eq!(fs::read_dir(b.join("Library/Mobile Documents/com~apple~CloudDocs/MOG")).unwrap().count(), 2); }
    #[cfg(target_os = "macos")]
    #[test] fn a_file_outside_the_cloud_is_not_called_uploaded() { let f = tmp("up").join("a"); fs::write(&f, b"x").unwrap(); let u = upload(&f); assert_eq!(u.0, Some(false)); assert_ne!(u.1, Some(true)); }
    /// Needs a Mac with iCloud Drive turned on. Reads the state of the folder and writes nothing.
    #[cfg(target_os = "macos")]
    #[test] #[ignore] fn icloud_drive_is_recognised() { let r = roots(Path::new(&std::env::var("HOME").unwrap())); assert_eq!(upload(&r[0].path).0, Some(true)); }
    #[test] fn keeps_fourteen_days() { let (b, a) = (fake(), app(&tmp("c8"))); note(&a, "x"); choose(&a, &b, Some("icloud".into())).unwrap(); let t = target(&a.home, &b).unwrap().unwrap(); fs::create_dir_all(&t).unwrap(); for i in 1..=20 { fs::write(t.join(format!("MOG-{}-daily.mogbackup", now() - i * DAY)), b"x").unwrap(); } fs::write(t.join("mine.txt"), b"x").unwrap(); save(&a, &b, true).unwrap(); assert_eq!(dailies(&t).len(), KEEP); assert!(now() - dailies(&t)[0].0 < 60_000); assert!(t.join("mine.txt").exists()); }
    #[test] fn a_missing_cloud_folder_is_reported_and_the_journal_stays() { let (b, a) = (fake(), app(&tmp("c9"))); note(&a, "x"); choose(&a, &b, Some("icloud".into())).unwrap(); fs::remove_dir_all(b.join("Library/Mobile Documents")).unwrap(); assert!(save(&a, &b, true).is_err()); assert!(conf(&a.home)["error"].is_string()); assert!(!b.join("Library/Mobile Documents").exists()); assert_eq!(notes(&a), 1); }
    #[test] fn work_and_dropbox_folders_count_as_synced() { for x in ["OneDrive", "onedrive", "OneDrive - Firm", "Dropbox", "Dropbox (Personal)", "iCloudDrive", "My Drive"] { assert!(synced(&Path::new("Users").join("a").join(x).join("MOG")), "{x}"); } for x in ["Trading", "OneDriveBackup", "My Dropbox notes"] { assert!(!synced(&Path::new("Users").join("a").join(x).join("MOG")), "{x}"); } }
    #[test] fn the_live_journal_never_moves_into_a_synced_folder() { let (b, a) = (fake(), app(&tmp("c10"))); assert!(crate::move_dir(&a, b.join("Library/CloudStorage/GoogleDrive-a@b.c/Meine Ablage").to_string_lossy().into()).is_err()); assert!(!synced(Path::new("/Volumes/T7/MOG"))); }
}
