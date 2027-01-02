//! Native core: SQLite access, files, backups, Keychain and the single allow-listed network client.
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use rusqlite::{params_from_iter, types::ValueRef, Connection};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use std::{fs, io::{Read, Write}, path::{Component, Path, PathBuf}, sync::Mutex, time::{SystemTime, UNIX_EPOCH}};
use tauri::{Manager, State};
#[cfg(target_os = "macos")]
mod pointer;
mod keys;
mod mcp;
mod cloud;
mod google;
mod icloud;
mod broadcast;
mod orders;
mod share;
mod visit;

type R<T> = Result<T, String>;
const DIRS: [&str; 12] = ["Songs", "MarketData", "Screenshots", "Attachments", "Imports/Trades", "Imports/MarketData", "Imports/Processed", "Backups", "Templates", "Exports", "Logs", "Cache"];
const MIGRATIONS: [&str; 6] = [include_str!("../../migrations/001_init.sql"), include_str!("../../migrations/002_seed.sql"), include_str!("../../migrations/003_flow.sql"), include_str!("../../migrations/004_gamma.sql"), include_str!("../../migrations/005_nasdaq.sql"), include_str!("../../migrations/006_options.sql")];
const KEYCHAIN: &str = if cfg!(feature = "trial") { "com.mog.trial" } else { "com.mog.tradingjournal" };
/// The trial build is a separate app on invented data. It never sees the real journal, its keys, Downloads or iCloud.
const FOLDER: &str = if cfg!(feature = "trial") { "MOG Test" } else { "MOG" };
/// The user's own folder. Windows calls it USERPROFILE.
pub(crate) fn user_home() -> R<PathBuf> { std::env::var(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from).map_err(e) }
/// Where the journal lives: Application Support on Apple systems, AppData on Windows.
fn app_home() -> R<PathBuf> {
    if cfg!(windows) { return std::env::var("APPDATA").map(|d| PathBuf::from(d).join(FOLDER)).map_err(e); }
    user_home().map(|h| h.join(if cfg!(target_vendor = "apple") { "Library/Application Support" } else { ".local/share" }).join(FOLDER))
}

pub(crate) struct App { home: PathBuf, inner: Mutex<Inner>, saved: Mutex<Option<i64>> }
struct Inner { dir: PathBuf, db: Option<Connection>, problem: Option<String> }

fn e<T: std::fmt::Display>(x: T) -> String { x.to_string() }
fn now() -> i64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0) }

fn configured_dir(home: &Path) -> PathBuf {
    fs::read_to_string(home.join("config.json")).ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v["data_dir"].as_str().map(PathBuf::from)).unwrap_or_else(|| home.to_path_buf())
}

fn open(home: &Path, dir: &Path) -> R<Connection> {
    let file = dir.join("mog.sqlite");
    // A relocated journal must already exist. Never replace a missing drive with an empty database.
    if dir != home && !file.exists() { return Err(format!("The journal at {} is not available. Reconnect the drive, then try again.", dir.display())); }
    for d in DIRS { fs::create_dir_all(dir.join(d)).map_err(e)?; }
    let mut db = Connection::open(&file).map_err(e)?;
    // WAL needs shared memory, which is unreliable on removable or network volumes.
    let mode = if dir.starts_with("/Volumes") { "DELETE" } else { "WAL" };
    db.execute_batch(&format!("PRAGMA journal_mode={mode}; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA cache_size=-32000; PRAGMA busy_timeout=5000;")).map_err(e)?;
    let v: usize = db.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0)).map_err(e)? as usize;
    if v > MIGRATIONS.len() { return Err("This journal was written by a newer version of MOG. Update the app to open it.".into()); }
    if v > 0 && v < MIGRATIONS.len() { snapshot(&db, &dir.join("Backups").join(format!("pre-migration-{}.sqlite", now())))?; }
    for (i, m) in MIGRATIONS.iter().enumerate().skip(v) {
        let tx = db.transaction().map_err(e)?;
        tx.execute_batch(m).map_err(e)?;
        tx.execute_batch(&format!("PRAGMA user_version={}", i + 1)).map_err(e)?;
        tx.commit().map_err(e)?;
    }
    Ok(db)
}
fn snapshot(db: &Connection, to: &Path) -> R<()> { db.execute("VACUUM INTO ?1", [to.to_string_lossy()]).map(|_| ()).map_err(e) }

fn with_db<T>(s: &State<App>, f: impl FnOnce(&mut Connection, &Path) -> R<T>) -> R<T> {
    let mut g = s.inner.lock().map_err(e)?;
    let dir = g.dir.clone();
    if !dir.join("mog.sqlite").exists() { return Err("The journal drive is disconnected. Reconnect it to continue.".into()); }
    let msg = g.problem.clone().unwrap_or_default();
    f(g.db.as_mut().ok_or(msg)?, &dir)
}
fn bind(v: &Value) -> rusqlite::types::Value {
    use rusqlite::types::Value as V;
    match v { Value::Null => V::Null, Value::Bool(b) => V::Integer(*b as i64), Value::String(s) => V::Text(s.clone()),
        Value::Number(n) => n.as_i64().map(V::Integer).unwrap_or_else(|| V::Real(n.as_f64().unwrap_or(0.0))), o => V::Text(o.to_string()) }
}

#[tauri::command(async)]
fn db_query(s: State<App>, sql: String, params: Vec<Value>) -> R<Vec<Value>> {
    with_db(&s, |db, _| {
        let mut st = db.prepare_cached(&sql).map_err(e)?;
        let names: Vec<String> = st.column_names().iter().map(|c| c.to_string()).collect();
        let mut rows = st.query(params_from_iter(params.iter().map(bind))).map_err(e)?;
        let mut out = vec![];
        while let Some(r) = rows.next().map_err(e)? {
            let mut m = Map::new();
            for (i, n) in names.iter().enumerate() {
                m.insert(n.clone(), match r.get_ref(i).map_err(e)? { ValueRef::Null => Value::Null, ValueRef::Integer(x) => json!(x), ValueRef::Real(x) => json!(x), ValueRef::Text(t) => json!(String::from_utf8_lossy(t)), ValueRef::Blob(b) => json!(B64.encode(b)) });
            }
            out.push(Value::Object(m));
        }
        Ok(out)
    })
}
#[derive(Deserialize)] struct Stmt { sql: String, params: Vec<Value> }
/// Every write goes through one transaction: all statements apply, or none do.
#[tauri::command(async)]
fn db_batch(s: State<App>, stmts: Vec<Stmt>) -> R<usize> {
    with_db(&s, |db, _| {
        let tx = db.transaction().map_err(e)?;
        tx.execute_batch("PRAGMA defer_foreign_keys=ON").map_err(e)?;
        let mut n = 0;
        for q in &stmts { n += tx.prepare_cached(&q.sql).map_err(e)?.execute(params_from_iter(q.params.iter().map(bind))).map_err(e)?; }
        tx.commit().map_err(e)?; Ok(n)
    })
}
/// Compact candle writer: [ts, o, h, l, c, v] rows.
#[tauri::command(async)]
fn put_candles(s: State<App>, contract: String, rows: Vec<[f64; 6]>, src: i64) -> R<usize> {
    with_db(&s, |db, _| {
        let tx = db.transaction().map_err(e)?;
        { let mut st = tx.prepare("INSERT INTO candles(contract_id,ts,o,h,l,c,v,src) VALUES(?1,?2,?3,?4,?5,?6,?7,?8) ON CONFLICT(contract_id,ts) DO UPDATE SET o=excluded.o,h=excluded.h,l=excluded.l,c=excluded.c,v=excluded.v,src=excluded.src WHERE excluded.src>=candles.src").map_err(e)?;
          for r in &rows { st.execute(rusqlite::params![contract, r[0] as i64, r[1], r[2], r[3], r[4], r[5], src]).map_err(e)?; } }
        tx.commit().map_err(e)?; Ok(rows.len())
    })
}

#[tauri::command(async)]
fn app_info(s: State<App>) -> R<Value> {
    let mut g = s.inner.lock().map_err(e)?;
    if g.db.is_none() { match open(&s.home, &g.dir) { Ok(d) => { g.db = Some(d); g.problem = None } Err(x) => g.problem = Some(x) } }
    Ok(json!({"dir": g.dir, "home": s.home, "problem": g.problem, "version": env!("CARGO_PKG_VERSION"), "external": g.dir != s.home, "exe": std::env::current_exe().ok(), "ios": cfg!(target_os = "ios"), "windows": cfg!(windows)}))
}
/// Resolve a journal-relative path and refuse anything that escapes the data directory.
fn inside(dir: &Path, rel: &str) -> R<PathBuf> {
    let p = Path::new(rel);
    if p.is_absolute() || p.components().any(|c| !matches!(c, Component::Normal(_))) { return Err("Invalid path".into()); }
    Ok(dir.join(p))
}
#[tauri::command(async)]
fn file_write(s: State<App>, rel: String, data: String) -> R<()> {
    let p = inside(&s.inner.lock().map_err(e)?.dir, &rel)?;
    if let Some(d) = p.parent() { fs::create_dir_all(d).map_err(e)?; }
    fs::write(p, B64.decode(data).map_err(e)?).map_err(e)
}
#[tauri::command(async)]
fn file_read(s: State<App>, rel: String) -> R<String> { let p = inside(&s.inner.lock().map_err(e)?.dir, &rel)?; Ok(B64.encode(fs::read(p).map_err(e)?)) }
/// Songs of the user's own are the only files the interface may delete.
fn song_path(dir: &Path, rel: &str) -> R<PathBuf> { let p = inside(dir, rel)?; if p.parent() != Some(dir.join("Songs").as_path()) { return Err("Invalid path".into()); } Ok(p) }
#[tauri::command(async)]
fn song_delete(s: State<App>, rel: String) -> R<()> { let p = song_path(&s.inner.lock().map_err(e)?.dir, &rel)?; if p.exists() { fs::remove_file(p).map_err(e)?; } Ok(()) }
#[tauri::command(async)]
fn file_move(s: State<App>, from: String, to: String) -> R<()> {
    let d = s.inner.lock().map_err(e)?.dir.clone(); let t = inside(&d, &to)?;
    if t.exists() { return Err("Target already exists".into()); }
    fs::rename(inside(&d, &from)?, t).map_err(e)
}
#[tauri::command(async)]
fn list_dir(s: State<App>, rel: String) -> R<Vec<Value>> {
    let d = inside(&s.inner.lock().map_err(e)?.dir, &rel)?;
    let mut out = vec![];
    for f in fs::read_dir(d).map_err(e)?.flatten() {
        let m = f.metadata().map_err(e)?; let n = f.file_name().to_string_lossy().to_string();
        if m.is_file() && !n.starts_with('.') { out.push(json!({"name": n, "size": m.len(), "mtime": m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64)})); }
    }
    Ok(out)
}
fn downloads() -> R<PathBuf> { if cfg!(feature = "trial") { return Err("Not available in the test version.".into()); } user_home().map(|h| h.join("Downloads")) }
fn is_performance(n: &str) -> bool { let l = n.to_lowercase(); l.starts_with("performance") && l.ends_with(".csv") && !n.contains('/') }
/// Tradovate Performance files in Downloads. Nothing else in that folder is reported or readable.
#[tauri::command(async)]
fn downloads_list() -> R<Vec<Value>> {
    let mut out = vec![];
    for f in fs::read_dir(downloads()?).map_err(e)?.flatten() { let n = f.file_name().to_string_lossy().to_string(); if !is_performance(&n) { continue; } let Ok(m) = f.metadata() else { continue }; if m.is_file() && m.len() > 0 { out.push(json!({"name": n, "size": m.len(), "mtime": m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64)})); } }
    Ok(out)
}
#[tauri::command(async)]
fn downloads_read(name: String) -> R<String> { if !is_performance(&name) { return Err("Not a Performance file".into()); } Ok(B64.encode(fs::read(downloads()?.join(name)).map_err(e)?)) }
/// Export to a location the user picked in the native save dialog.
#[tauri::command(async)]
fn export_write(path: String, data: String, append: Option<bool>) -> R<()> { let b = B64.decode(data).map_err(e)?; if append != Some(true) { return fs::write(path, b).map_err(e); } std::io::Write::write_all(&mut fs::OpenOptions::new().append(true).open(path).map_err(e)?, &b).map_err(e) }
#[tauri::command(async)]
fn reveal(s: State<App>, rel: Option<String>) -> R<()> {
    let d = s.inner.lock().map_err(e)?.dir.clone(); let p = match rel { Some(r) => inside(&d, &r)?, None => d };
    show(&p)
}
/// Finder on the Mac. On the iPhone the folder is visible in the Files app.
#[cfg(target_os = "macos")]
pub(crate) fn show(p: &Path) -> R<()> { std::process::Command::new("/usr/bin/open").arg(p).spawn().map(|_| ()).map_err(e) }
#[cfg(windows)]
pub(crate) fn show(p: &Path) -> R<()> { std::process::Command::new("explorer").arg(p).spawn().map(|_| ()).map_err(e) }
#[cfg(not(any(target_os = "macos", windows)))]
pub(crate) fn show(_: &Path) -> R<()> { Err("Only available on a computer.".into()) }
/// Sizes of stored images, or null for a file this device does not have.
#[tauri::command(async)]
fn file_sizes(s: State<App>, rels: Vec<String>) -> R<Vec<Option<u64>>> { let d = s.inner.lock().map_err(e)?.dir.clone(); rels.iter().map(|r| Ok(fs::metadata(inside(&d, r)?).ok().filter(|m| m.is_file()).map(|m| m.len()))).collect() }
fn dir_size(p: &Path) -> u64 { fs::read_dir(p).map(|r| r.flatten().map(|f| match f.metadata() { Ok(m) if m.is_dir() => dir_size(&f.path()), Ok(m) => m.len(), _ => 0 }).sum()).unwrap_or(0) }
#[tauri::command(async)]
fn storage(s: State<App>) -> R<Value> {
    let d = s.inner.lock().map_err(e)?.dir.clone();
    Ok(json!({"database": fs::metadata(d.join("mog.sqlite")).map(|m| m.len()).unwrap_or(0), "screenshots": dir_size(&d.join("Screenshots")), "attachments": dir_size(&d.join("Attachments")), "backups": dir_size(&d.join("Backups")), "imports": dir_size(&d.join("Imports"))}))
}

/// Names inside a backup use / everywhere, so a copy from Windows opens on the Mac and the other way round.
fn slashes(p: &Path) -> String { p.to_string_lossy().replace('\\', "/") }
fn add_tree(z: &mut zip::ZipWriter<fs::File>, base: &Path, p: &Path, o: zip::write::FileOptions<()>) -> R<()> {
    if !p.exists() { return Ok(()); }
    for f in fs::read_dir(p).map_err(e)?.flatten() {
        let q = f.path();
        if q.is_dir() { add_tree(z, base, &q, o)?; continue; }
        z.start_file(slashes(q.strip_prefix(base).map_err(e)?), o).map_err(e)?;
        std::io::copy(&mut fs::File::open(&q).map_err(e)?, z).map_err(e)?;
    }
    Ok(())
}
fn make_backup(db: &Connection, dir: &Path, reason: &str, dest: Option<String>, password: Option<String>) -> R<String> {
    let out_dir = dest.map(PathBuf::from).unwrap_or_else(|| dir.join("Backups"));
    if !out_dir.is_dir() { return Err("The backup destination is not available.".into()); }
    let reason: String = reason.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').collect();
    let tmp = dir.join("Cache").join(format!("snap-{}.sqlite", now()));
    snapshot(db, &tmp)?;
    let out = out_dir.join(format!("MOG-{}-{}.mogbackup", now(), reason));
    let r = pack(dir, &tmp, &out, &reason, password, &cloud::FILES);
    let _ = fs::remove_file(&tmp);
    r?; Ok(out.to_string_lossy().into())
}
/// One file with a finished database snapshot and the given folders. It appears under its name only when it is complete.
fn pack(dir: &Path, tmp: &Path, out: &Path, reason: &str, password: Option<String>, dirs: &[&str]) -> R<()> {
    let part = out.with_extension("part");
    let res = (|| -> R<()> {
        let mut z = zip::ZipWriter::new(fs::File::create(&part).map_err(e)?);
        let base = zip::write::FileOptions::<()>::default().compression_method(zip::CompressionMethod::Deflated).large_file(true);
        let pw = password.unwrap_or_default();
        z.start_file("manifest.json", base).map_err(e)?;
        z.write_all(json!({"app": "MOG", "format": 1, "created": now(), "reason": reason}).to_string().as_bytes()).map_err(e)?;
        if pw.is_empty() {
            z.start_file("mog.sqlite", base).map_err(e)?;
            std::io::copy(&mut fs::File::open(tmp).map_err(e)?, &mut z).map_err(e)?;
            for d in dirs { add_tree(&mut z, dir, &dir.join(d), base)?; }
        } else {
            let mut files = vec![(tmp.to_path_buf(), "mog.sqlite".to_string())];
            fn walk(p: &Path, b: &Path, v: &mut Vec<(PathBuf, String)>) { if let Ok(r) = fs::read_dir(p) { for f in r.flatten() { let q = f.path(); if q.is_dir() { walk(&q, b, v) } else if let Ok(n) = q.strip_prefix(b) { v.push((q.clone(), slashes(n))) } } } }
            for d in dirs { walk(&dir.join(d), dir, &mut files); }
            for (p, n) in files {
                z.start_file(n, base.with_aes_encryption(zip::AesMode::Aes256, &pw)).map_err(e)?;
                std::io::copy(&mut fs::File::open(p).map_err(e)?, &mut z).map_err(e)?;
            }
        }
        z.finish().map_err(e)?.sync_all().map_err(e)
    })();
    if let Err(x) = res { let _ = fs::remove_file(&part); return Err(x); }
    fs::rename(&part, out).map_err(e)
}
#[tauri::command(async)]
fn backup_create(s: State<App>, reason: String, dest: Option<String>, password: Option<String>) -> R<String> { with_db(&s, |db, dir| make_backup(db, dir, &reason, dest, password)) }
#[tauri::command(async)]
fn backup_list(s: State<App>) -> R<Vec<Value>> {
    let d = s.inner.lock().map_err(e)?.dir.join("Backups"); let mut v = vec![];
    for f in fs::read_dir(d).map_err(e)?.flatten() { let n = f.file_name().to_string_lossy().to_string(); if n.ends_with(".mogbackup") { v.push(json!({"name": n, "path": f.path(), "size": f.metadata().map(|m| m.len()).unwrap_or(0)})); } }
    v.sort_by_key(|x| std::cmp::Reverse(x["name"].as_str().unwrap_or("").to_string())); Ok(v)
}
fn unpack(path: &str, password: &Option<String>, to: &Path) -> R<()> {
    let mut z = zip::ZipArchive::new(fs::File::open(path).map_err(e)?).map_err(|_| "This is not a readable MOG backup.".to_string())?;
    for i in 0..z.len() {
        let enc = z.by_index_raw(i).map_err(e)?.encrypted();
        let mut f = if enc { z.by_index_decrypt(i, password.as_deref().ok_or("This backup is encrypted. Enter its password.")?.as_bytes()).map_err(|_| "The password does not match this backup.".to_string())? } else { z.by_index(i).map_err(e)? };
        let rel = f.enclosed_name().ok_or("Unsafe path in backup")?; let out = to.join(rel);
        if f.is_dir() { continue; }
        if let Some(p) = out.parent() { fs::create_dir_all(p).map_err(e)?; }
        std::io::copy(&mut f, &mut fs::File::create(out).map_err(e)?).map_err(e)?;
    }
    Ok(())
}
fn check(db: &Path) -> R<Value> {
    if !db.exists() { return Err("The backup does not contain a journal database.".into()); }
    let c = Connection::open(db).map_err(e)?;
    let ok: String = c.query_row("PRAGMA integrity_check", [], |r| r.get(0)).map_err(e)?;
    if ok != "ok" { return Err(format!("Integrity check failed: {ok}")); }
    let v: i64 = c.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(e)?;
    if v < 1 || v as usize > MIGRATIONS.len() { return Err("The backup uses an unsupported journal version.".into()); }
    let n: i64 = c.query_row("SELECT count(*) FROM trades", [], |r| r.get(0)).map_err(e)?;
    let x: i64 = c.query_row("SELECT count(*) FROM executions", [], |r| r.get(0)).map_err(e)?;
    Ok(json!({"ok": true, "trades": n, "executions": x}))
}
#[tauri::command(async)]
fn backup_validate(s: State<App>, path: String, password: Option<String>) -> R<Value> {
    let t = s.inner.lock().map_err(e)?.dir.join("Cache").join(format!("check-{}", now()));
    fs::create_dir_all(&t).map_err(e)?;
    let r = unpack(&path, &password, &t).and_then(|_| check(&t.join("mog.sqlite")));
    let _ = fs::remove_dir_all(&t); r
}
fn copy_tree(a: &Path, b: &Path) -> R<()> {
    if !a.exists() { return Ok(()); }
    fs::create_dir_all(b).map_err(e)?;
    for f in fs::read_dir(a).map_err(e)?.flatten() { let (p, q) = (f.path(), b.join(f.file_name())); if p.is_dir() { copy_tree(&p, &q)? } else if !q.exists() { fs::copy(p, q).map_err(e)?; } }
    Ok(())
}
#[tauri::command(async)]
fn backup_restore(s: State<App>, path: String, password: Option<String>) -> R<Value> { restore(&s, path, password) }
fn restore(s: &App, path: String, password: Option<String>) -> R<Value> {
    let mut g = s.inner.lock().map_err(e)?; let dir = g.dir.clone();
    let t = dir.join("Cache").join(format!("restore-{}", now())); fs::create_dir_all(&t).map_err(e)?;
    let r = (|| -> R<Value> {
        unpack(&path, &password, &t)?; let info = check(&t.join("mog.sqlite"))?; cloud::beside(&path, &t)?;
        if let Some(db) = g.db.as_ref() { make_backup(db, &dir, "before-restore", None, None)?; }
        g.db = None;
        for x in ["mog.sqlite-wal", "mog.sqlite-shm"] { let _ = fs::remove_file(dir.join(x)); }
        fs::rename(t.join("mog.sqlite"), dir.join("mog.sqlite")).map_err(e)?;
        for d in ["Screenshots", "Attachments", "Imports/Processed"] { copy_tree(&t.join(d), &dir.join(d))?; }
        Ok(info)
    })();
    let _ = fs::remove_dir_all(&t);
    if g.db.is_none() { g.db = Some(open(&s.home, &dir)?); }
    r
}
/// Copy, verify, then switch. The original folder is left untouched.
#[tauri::command(async)]
fn move_data_dir(s: State<App>, parent: String) -> R<String> { move_dir(&s, parent) }
fn move_dir(s: &App, parent: String) -> R<String> {
    let mut g = s.inner.lock().map_err(e)?; let to = PathBuf::from(&parent).join("MOG");
    if cloud::synced(&to) { return Err("A journal that is open can be damaged in a synced folder. Keep it on this computer and turn on Save to the cloud instead.".into()); }
    if to == g.dir { return Err("The journal is already stored there.".into()); }
    let existing = to.join("mog.sqlite").exists();
    if existing { check(&to.join("mog.sqlite"))?; } else {
        fs::create_dir_all(&to).map_err(e)?;
        let db = g.db.as_ref().ok_or("The journal is not open.")?;
        snapshot(db, &to.join("mog.sqlite"))?; check(&to.join("mog.sqlite"))?;
        for d in DIRS { if !d.starts_with("Cache") { copy_tree(&g.dir.join(d), &to.join(d))?; } }
    }
    let db = open(&s.home, &to)?;
    fs::write(s.home.join("config.json"), json!({"data_dir": to}).to_string()).map_err(e)?;
    g.db = Some(db); g.dir = to.clone(); g.problem = None;
    Ok(to.to_string_lossy().into())
}

#[tauri::command(async)]
fn secret_set(name: String, value: String) -> R<()> { keys::set(KEYCHAIN, &name, value.trim().as_bytes()).map_err(e) }
#[tauri::command(async)]
fn secret_exists(name: String) -> bool { keys::get(KEYCHAIN, &name).is_ok() }
#[tauri::command(async)]
fn secret_delete(name: String) -> R<()> { keys::delete(KEYCHAIN, &name).map_err(e) }

/// The only outbound client. Host is fixed, the key never reaches the interface, and each call is logged without it.
#[tauri::command(async)]
fn massive_get(s: State<App>, path: String) -> R<Value> {
    let on = with_db(&s, |db, _| Ok(db.query_row("SELECT value FROM settings WHERE key='network'", [], |r| r.get::<_, String>(0)).map(|v| v == "true").unwrap_or(false)))?;
    if !on { return Err("Market data requests are turned off in Data Center.".into()); }
    if !path.starts_with("/futures/v1/") { return Err("Request not allowed".into()); }
    let key = keys::get(KEYCHAIN, "massive").map_err(|_| "No Massive API key is saved.".to_string())?;
    let key = String::from_utf8(key).map_err(e)?;
    let url = format!("https://api.massive.com{path}");
    let c = reqwest::blocking::Client::builder().timeout(std::time::Duration::from_secs(30)).redirect(reqwest::redirect::Policy::none()).build().map_err(e)?;
    let res = c.get(&url).query(&[("apiKey", key.as_str())]).send();
    let (st, body, err) = match res { Ok(r) => { let st = r.status().as_u16(); match r.text() { Ok(b) => (st, b, None), Err(x) => (st, String::new(), Some(x.without_url().to_string())) } } Err(x) => (0, String::new(), Some(x.without_url().to_string())) };
    let n = body.len() as i64;
    with_db(&s, |db, _| db.execute("INSERT INTO network_log(ts,url,status,bytes,error) VALUES(?1,?2,?3,?4,?5)", rusqlite::params![now(), url, st, n, err]).map_err(e))?;
    if let Some(x) = err { return Err(x); }
    Ok(json!({"status": st, "body": serde_json::from_str::<Value>(&body).unwrap_or(Value::Null)}))
}
fn is_day(d: &str) -> bool { d.len() == 10 && d.bytes().enumerate().all(|(i, b)| if i == 4 || i == 7 { b == b'-' } else { b.is_ascii_digit() }) }
fn day_url(source: &str, from: &str, to: &str) -> Option<String> {
    match source {
        "gamma" => Some("https://squeezemetrics.com/monitor/static/DIX.csv".into()),
        "calendar" if is_day(from) && is_day(to) => Some(format!("https://biquote.io/api/calendar?countries=US&limit=500&from={from}&to={to}")),
        // Wikipedia's public page of one day. Only the date is in the address.
        "news" if is_day(from) => { let m = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].get(from[5..7].parse::<usize>().ok()?.checked_sub(1)?)?; Some(format!("https://en.wikipedia.org/w/index.php?title=Portal:Current_events/{}_{}_{}&action=raw", &from[..4], m, from[8..].parse::<u8>().ok()?)) },
        "contracts" => Some("https://marketdata.theocc.com/series-search?symbolType=U&symbol=NDX".into()),
        "vol" => Some("https://cdn.cboe.com/api/global/us_indices/daily_prices/VXN_History.csv".into()),
        "index" if is_day(from) && is_day(to) => Some(format!("https://biquote.io/api/USTEC/ohlc?interval=1h&limit=48&from={from}&to={to}")),
        _ => None,
    }
}
/// Cboe serves its files from changing hosts of its own domain. No other redirect is followed.
fn same_cboe(url: &str) -> bool { url.strip_prefix("https://").and_then(|u| u.split('/').next()).is_some_and(|h| h.ends_with(".cboe.com")) }
/// Fresh minutes from two free sources. Fixed hosts, the symbol is checked and nothing but the time span is added.
fn bars_url(source: &str, symbol: &str, from: &str, to: &str) -> Option<String> {
    let digits = |v: &str, n: usize| v.len() == n && v.bytes().all(|b| b.is_ascii_digit());
    match source {
        "yahoo" if digits(from, 10) && digits(to, 10) => {
            let (c, x) = symbol.split_once('.')?;
            if !["CME", "CBT", "CMX", "NYM"].contains(&x) || c.len() < 5 || c.len() > 6 || !c.bytes().all(|b| b.is_ascii_uppercase() || b.is_ascii_digit()) { return None; }
            Some(format!("https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1m&period1={from}&period2={to}"))
        }
        "cnbc" if digits(from, 14) && digits(to, 14) && ["@ND.1", "@SP.1", "@DJ.1", "@TFS.1", "@GC.1", "@CL.1"].contains(&symbol) => Some(format!("https://ts-api.cnbc.com/harmony/app/bars/{symbol}/1M/{from}/{to}/adjusted/EST5EDT.json")),
        _ => None,
    }
}
#[tauri::command(async)]
fn fresh_bars(s: State<App>, source: String, symbol: String, from: String, to: String) -> R<Value> {
    let on = with_db(&s, |db, _| Ok(setting_on(db, "network")))?;
    if !on { return Err("Market data requests are turned off in Data Center.".into()); }
    fetch_logged(&s, bars_url(&source, &symbol, &from, &to).ok_or("Request not allowed")?)
}
/// Prices and candles for the Trading Floor. One fixed source, every market name is checked and nothing but names and dates is sent.
fn feed_url(what: &str, symbols: &str, span: &str, from: &str, to: &str) -> Option<String> {
    let name = |s: &str| (1..=14).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_uppercase() || b.is_ascii_digit() || b"@.=-".contains(&b)) && !s.contains("..") && s.bytes().any(|b| b.is_ascii_alphanumeric());
    let digits = |v: &str| v.len() == 14 && v.bytes().all(|b| b.is_ascii_digit());
    match what {
        "quotes" => { let l: Vec<&str> = symbols.split(',').collect(); if l.len() > 80 || !l.iter().all(|s| name(s)) { return None; } Some(format!("https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols={}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json", l.join("%7C"))) }
        "bars" if name(symbols) && ["1M", "5M", "1H", "1D", "1W"].contains(&span) && digits(from) && digits(to) => Some(format!("https://ts-api.cnbc.com/harmony/app/bars/{symbols}/{span}/{from}/{to}/adjusted/EST5EDT.json")),
        _ => None,
    }
}
#[tauri::command(async)]
fn market_feed(s: State<App>, what: String, symbols: String, span: Option<String>, from: Option<String>, to: Option<String>) -> R<Value> {
    let on = with_db(&s, |db, _| Ok(setting_on(db, "network")))?;
    if !on { return Err("Market data requests are turned off in Data Center.".into()); }
    fetch_logged(&s, feed_url(&what, &symbols, span.as_deref().unwrap_or(""), from.as_deref().unwrap_or(""), to.as_deref().unwrap_or("")).ok_or("Request not allowed")?)
}
/// Economic calendar and gamma. Five fixed addresses without any key that take nothing but two dates, only while market data requests are on.
#[tauri::command(async)]
fn day_data(s: State<App>, source: String, from: Option<String>, to: Option<String>) -> R<Value> {
    let on = with_db(&s, |db, _| Ok(setting_on(db, "network")))?;
    if !on { return Err("Market data requests are turned off in Data Center.".into()); }
    fetch_logged(&s, day_url(&source, from.as_deref().unwrap_or(""), to.as_deref().unwrap_or("")).ok_or("Request not allowed")?)
}
/// The war room in 3D mode. Fixed addresses of open sources that take nothing at all, only while market data requests are on.
fn world_url(what: &str) -> Option<&'static str> {
    Some(match what {
        "planes" => "https://api.adsb.lol/v2/mil",
        "sats" => "https://celestrak.org/NORAD/elements/gp.php?GROUP=military&FORMAT=json",
        "station" => "https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=json",
        "quakes" => "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson",
        "storms" => "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=14&category=severeStorms,volcanoes,wildfires",
        "news" => "https://api.gdeltproject.org/api/v2/doc/doc?query=(airstrike%20OR%20missile%20OR%20%22drone%20strike%22%20OR%20warship)%20sourcelang:english&mode=artlist&maxrecords=60&timespan=1d&sort=datedesc&format=json",
        "bbc" => "https://feeds.bbci.co.uk/news/world/rss.xml",
        "jazeera" => "https://www.aljazeera.com/xml/rss/all.xml",
        _ => return None,
    })
}
#[tauri::command(async)]
fn world_feed(s: State<App>, what: String) -> R<Value> {
    let on = with_db(&s, |db, _| Ok(setting_on(db, "network") && setting_on(db, "warLive")))?;
    if !on { return Err("The war room is not switched on.".into()); }
    fetch_logged(&s, world_url(&what).ok_or("Request not allowed")?.into())
}
fn fetch_logged(s: &State<App>, url: String) -> R<Value> {
    let c = reqwest::blocking::Client::builder().timeout(std::time::Duration::from_secs(30)).redirect(reqwest::redirect::Policy::custom(|a| if a.previous().len() < 3 && same_cboe(a.url().as_str()) { a.follow() } else { a.stop() })).user_agent(concat!("MOG/", env!("CARGO_PKG_VERSION"))).build().map_err(e)?;
    let (st, body, err) = match c.get(&url).send() {
        Ok(r) => { let st = r.status().as_u16(); let mut t = String::new(); match r.take(8_000_000).read_to_string(&mut t) { Ok(_) => (st, t, None), Err(x) => (st, String::new(), Some(x.to_string())) } }
        Err(x) => (0, String::new(), Some(x.without_url().to_string())),
    };
    let n = body.len() as i64;
    with_db(s, |db, _| db.execute("INSERT INTO network_log(ts,url,status,bytes,error) VALUES(?1,?2,?3,?4,?5)", rusqlite::params![now(), url, st, n, err]).map_err(e))?;
    if let Some(x) = err { return Err(x); }
    Ok(json!({"status": st, "body": body}))
}
/// Questions and pictures from OpenAI. Fixed host, three paths, only while the user has switched it on.
#[tauri::command(async)]
fn openai(s: State<App>, path: String, body: Option<Value>) -> R<Value> {
    let on = with_db(&s, |db, _| Ok(setting_on(db, "openai")))?;
    if !on { return Err("Questions to OpenAI are turned off.".into()); }
    if !["models", "responses", "images/generations"].contains(&path.as_str()) { return Err("Request not allowed".into()); }
    let key = String::from_utf8(keys::get(KEYCHAIN, "openai").map_err(|_| "No OpenAI key is saved.".to_string())?).map_err(e)?;
    let url = format!("https://api.openai.com/v1/{path}");
    let c = reqwest::blocking::Client::builder().timeout(std::time::Duration::from_secs(300)).redirect(reqwest::redirect::Policy::none()).build().map_err(e)?;
    let req = match body { Some(b) if path != "models" => c.post(&url).header("content-type", "application/json").body(b.to_string()), _ => c.get(&url) }.bearer_auth(key.trim());
    let (st, body, err) = match req.send() { Ok(r) => { let st = r.status().as_u16(); match r.text() { Ok(b) => (st, b, None), Err(x) => (st, String::new(), Some(x.to_string())) } } Err(x) => (0, String::new(), Some(x.to_string())) };
    let n = body.len() as i64;
    with_db(&s, |db, _| db.execute("INSERT INTO network_log(ts,url,status,bytes,error) VALUES(?1,?2,?3,?4,?5)", rusqlite::params![now(), url, st, n, err]).map_err(e))?;
    if let Some(x) = err { return Err(x); }
    Ok(json!({"status": st, "body": serde_json::from_str::<Value>(&body).unwrap_or(Value::Null)}))
}
pub(crate) fn setting_on(db: &Connection, k: &str) -> bool { db.query_row("SELECT value FROM settings WHERE key=?1", [k], |r| r.get::<_, String>(0)).map(|v| v == "true").unwrap_or(false) }
fn phone_url(site: &str, what: &str, v: Option<&str>, id: Option<&str>) -> Option<String> {
    let name = site.strip_suffix(".netlify.app")?;
    if name.is_empty() || name.len() > 63 || !name.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-') || !["snap", "inbox", "box", "up", "owner", "all", "full", "blob"].contains(&what) { return None; }
    let mut u = format!("https://{site}/api/sync?what={what}");
    if let Some(v) = v { if v.is_empty() || v.len() > 9 || !v.bytes().all(|b| b.is_ascii_digit()) { return None; } u += &format!("&v={v}"); }
    if let Some(i) = id { if i.len() != 64 || !i.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)) { return None; } u += &format!("&id={i}"); }
    Some(u)
}
/// The key for the phone. It is made in the app and kept in the Keychain.
#[tauri::command(async)]
fn phone_key() -> Option<String> { keys::get(KEYCHAIN, "phone").ok().and_then(|b| String::from_utf8(b).ok()) }
/// The mailbox for the phone on the user's own Netlify site. The body is already encrypted when it arrives here.
#[tauri::command(async)]
fn phone_sync(s: State<App>, method: String, what: String, token: String, body: Option<String>, v: Option<String>, id: Option<String>) -> R<Value> {
    let (on, site) = with_db(&s, |db, _| Ok((setting_on(db, "phone") || setting_on(db, "full"), db.query_row("SELECT value FROM settings WHERE key='phoneSite'", [], |r| r.get::<_, String>(0)).ok().and_then(|v| serde_json::from_str::<String>(&v).ok()).unwrap_or_default())))?;
    if !on { return Err("The connection to the web version is off.".into()); }
    let url = phone_url(&site, &what, v.as_deref(), id.as_deref()).ok_or("The address is not a Netlify address.")?;
    let c = reqwest::blocking::Client::builder().timeout(std::time::Duration::from_secs(40)).redirect(reqwest::redirect::Policy::none()).user_agent(concat!("MOG/", env!("CARGO_PKG_VERSION"))).build().map_err(e)?;
    let bytes = B64.decode(body.unwrap_or_default()).map_err(e)?;
    let req = match method.as_str() { "GET" => c.get(&url), "PUT" => c.put(&url).body(bytes), "DELETE" => c.delete(&url).body(bytes), _ => return Err("Request not allowed".into()) };
    let mut version = None;
    let (st, out, err) = match req.bearer_auth(token).header("content-type", "application/octet-stream").send() {
        Ok(r) => { let st = r.status().as_u16(); version = r.headers().get("x-version").and_then(|h| h.to_str().ok()).map(String::from); let mut b = vec![]; match r.take(8_000_000).read_to_end(&mut b) { Ok(_) => (st, b, None), Err(x) => (st, vec![], Some(x.to_string())) } }
        Err(x) => (0, vec![], Some(x.without_url().to_string())),
    };
    // Looking into an empty mailbox every minute would only flood the log.
    if !(method == "GET" && ((st == 200 && out == b"[]") || st == 204)) { with_db(&s, |db, _| db.execute("INSERT INTO network_log(ts,url,status,bytes,error) VALUES(?1,?2,?3,?4,?5)", rusqlite::params![now(), format!("{method} {}", url.split("&id=").next().unwrap_or("")), st, out.len() as i64, err]).map_err(e))?; }
    if let Some(x) = err { return Err(x); }
    Ok(json!({"status": st, "body": B64.encode(out), "version": version}))
}
/// Optional local language model. Loopback only.
#[tauri::command(async)]
fn ollama(model: String, prompt: String) -> R<String> {
    let c = reqwest::blocking::Client::builder().timeout(std::time::Duration::from_secs(240)).no_proxy().build().map_err(e)?;
    let mut t = String::new();
    c.post("http://127.0.0.1:11434/api/generate").body(json!({"model": model, "prompt": prompt, "stream": false}).to_string()).send().map_err(|_| "Ollama is not running on this computer.".to_string())?.read_to_string(&mut t).map_err(e)?;
    let v: Value = serde_json::from_str(&t).map_err(e)?;
    v["response"].as_str().map(String::from).ok_or_else(|| v["error"].as_str().unwrap_or("No response").to_string())
}

// Hardware check. The test binary never constructs the journal or cloud state.
#[cfg(feature = "floor-check")]
mod floor_check {
    #[tauri::command(async)]
    pub fn broadcast(channel: String) -> super::R<String> {
        use std::io::Write;
        let result=super::broadcast::resolve(&channel);
        if let Ok(mut log)=std::fs::OpenOptions::new().append(true).open(std::env::temp_dir().join("mog-graphics-139.txt")){
            let _=writeln!(log,"resolve {} {}",channel,result.as_ref().err().map(String::as_str).unwrap_or("ok"));
        }
        result
    }
    #[tauri::command]
    pub fn bench_report(fps: u32, feeds: u32, section: u32, frames:Option<u32>, loaded:Option<u32>, blocked:Option<u32>, errors:Option<u32>) {
        use std::io::Write;
        let file = std::env::temp_dir().join("mog-graphics-139.txt");
        if let Ok(mut log) = std::fs::OpenOptions::new().create(true).append(true).open(file) {
            let _ = writeln!(log, "{section} fps={fps} feeds={feeds} frames={} ready={} blocked={} errors={}",frames.unwrap_or(0),loaded.unwrap_or(0),blocked.unwrap_or(0),errors.unwrap_or(0));
        }
        eprintln!("MOG_FLOOR_CHECK {section} fps={fps} feeds={feeds}");
    }
    pub fn start() {
        let _ = std::fs::write(std::env::temp_dir().join("mog-graphics-139.txt"), "Isolated floor check\n");
        tauri::Builder::default()
            .invoke_handler(tauri::generate_handler![broadcast, bench_report])
            .run(tauri::generate_context!()).expect("run graphics check");
    }
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(feature = "floor-check")]
    floor_check::start();
    #[cfg(not(feature = "floor-check"))]
    journal_app();
}
#[cfg(not(feature = "floor-check"))]
fn journal_app() {
    let home = std::env::var("MOG_HOME").map(PathBuf::from).unwrap_or_else(|_| app_home().expect("the folder for app data"));
    if std::env::args().any(|a| a == "--mcp") { mcp::serve(&configured_dir(&home)); return; }
    #[cfg(feature = "probe")]
    if std::env::args().any(|a| a == "--icloud-probe") { icloud::probe(); return; }
    fs::create_dir_all(&home).expect("create application folder");
    #[cfg(feature = "trial")]
    if !home.join("mog.sqlite").exists() { fs::write(home.join("mog.sqlite"), include_bytes!("../../.testenv/trial/mog.sqlite")).expect("write the test journal"); }
    let dir = configured_dir(&home);
    let (db, problem) = match open(&home, &dir) { Ok(d) => (Some(d), None), Err(x) => (None, Some(x)) };
    let b = tauri::Builder::default().plugin(tauri_plugin_notification::init());
    #[cfg(any(target_os = "macos", windows))]
    let b = b.plugin(tauri_plugin_dialog::init());
    b
        .manage(App { home, inner: Mutex::new(Inner { dir, db, problem }), saved: Mutex::new(None) })
        .invoke_handler(tauri::generate_handler![broadcast::broadcast, orders::alpaca, orders::cme_trades, orders::cme_book, fresh_bars, market_feed, world_feed, db_query, db_batch, put_candles, app_info, file_write, file_read, file_sizes, song_delete, share::share_file, share::share_stored, share::phone_theme, file_move, list_dir, downloads_list, downloads_read, export_write, reveal, storage, backup_create, backup_list, backup_validate, backup_restore, move_data_dir, secret_set, secret_exists, secret_delete, massive_get, day_data, openai, ollama, phone_key, phone_sync, icloud::icloud_status, icloud::icloud_login, icloud::icloud_key, icloud::icloud_leave, icloud::icloud_sync, google::google_status, google::google_client, google::google_login, google::google_cancel, google::google_key, google::google_leave, google::google_sync, google::open_link, visit::visit_post, visit::visit_poll, cloud::cloud_status, cloud::cloud_set, cloud::cloud_save, cloud::cloud_reveal])
        .build(tauri::generate_context!()).expect("run MOG")
        .run(|h, ev| match ev {
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Ready => pointer::allow(h),
            tauri::RunEvent::Exit => cloud::last_call(&h.state::<App>()),
            _ => {}
        });
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    pub(crate) fn tmp(n: &str) -> PathBuf { static N: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0); let d = std::env::temp_dir().join(format!("mog-{n}-{}-{}", now(), N.fetch_add(1, std::sync::atomic::Ordering::Relaxed))); fs::create_dir_all(&d).unwrap(); d }
    #[test] fn starts_empty_and_reopens() { let d = tmp("a"); { let c = open(&d, &d).unwrap(); assert_eq!(c.query_row("SELECT count(*) FROM trades", [], |r| r.get::<_, i64>(0)).unwrap(), 0); c.execute("INSERT INTO settings VALUES('k','v')", []).unwrap(); } let c = open(&d, &d).unwrap(); assert_eq!(c.query_row("SELECT value FROM settings WHERE key='k'", [], |r| r.get::<_, String>(0)).unwrap(), "v"); }
    #[test] fn migration_preserves_data() { let d = tmp("m"); { let c = Connection::open(d.join("mog.sqlite")).unwrap(); c.execute_batch(MIGRATIONS[0]).unwrap(); c.execute_batch("PRAGMA user_version=1; INSERT INTO settings VALUES('keep','1');").unwrap(); fs::create_dir_all(d.join("Backups")).unwrap(); } let c = open(&d, &d).unwrap(); assert_eq!(c.query_row("SELECT value FROM settings WHERE key='keep'", [], |r| r.get::<_, String>(0)).unwrap(), "1"); assert!(fs::read_dir(d.join("Backups")).unwrap().count() == 1); }
    #[test] fn long_exports_are_written_in_parts() { let d = tmp("x"); let p = d.join("a.mp4").to_string_lossy().to_string(); export_write(p.clone(), B64.encode(b"old and longer"), None).unwrap(); export_write(p.clone(), B64.encode(b"one"), Some(false)).unwrap(); export_write(p.clone(), B64.encode(b"two"), Some(true)).unwrap(); assert_eq!(fs::read(&p).unwrap(), b"onetwo"); }
    #[test] fn closed_days_are_found() { let d = tmp("j"); let c = open(&d, &d).unwrap(); c.execute_batch("INSERT INTO journal_entries(id,period,day,post,updated_at) VALUES('a','day','2026-12-22','{\"done\":true,\"tomorrow\":\"Wait\"}',1),('b','day','2026-12-23','{}',1)").unwrap(); let q = |s: &str| c.query_row(s, [], |r| r.get::<_, String>(0)).unwrap(); assert_eq!(q("SELECT group_concat(day) FROM journal_entries WHERE period='day' AND json_extract(post,'$.done')"), "2026-12-22"); assert_eq!(q("SELECT group_concat(day) FROM journal_entries WHERE json_extract(post,'$.tomorrow')<>''"), "2026-12-22"); }
    #[test] fn fresh_bars_have_only_fixed_addresses() { let (a, b) = ("1798400000", "1798470000"); assert!(bars_url("yahoo", "MNQH27.CME", a, b).unwrap().starts_with("https://query1.finance.yahoo.com/v8/finance/chart/MNQH27.CME?")); assert!(bars_url("cnbc", "@ND.1", "20261227000000", "20261228235900").unwrap().starts_with("https://ts-api.cnbc.com/harmony/app/bars/@ND.1/")); for (s, x, f) in [("yahoo", "../x.CME", a), ("yahoo", "MNQH27.EVIL", a), ("yahoo", "MNQH27", a), ("yahoo", "MNQH27.CME", "1&x=1"), ("cnbc", "@XX.1", "20261227000000"), ("other", "MNQH27.CME", a)] { assert!(bars_url(s, x, f, b).is_none()); } }
    #[test] fn market_feed_has_only_fixed_addresses() { let (a, b) = ("20261227000000", "20261228235900"); assert!(feed_url("quotes", "@ND.1,.VIX,BTC.CM=,BRK.B", "", "", "").unwrap().starts_with("https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=@ND.1%7C.VIX%7CBTC.CM=%7CBRK.B&")); assert!(feed_url("bars", "NVDA", "5M", a, b).unwrap().starts_with("https://ts-api.cnbc.com/harmony/app/bars/NVDA/5M/")); for (w, s, i, f) in [("bars", "../X", "5M", a), ("bars", "..", "5M", a), ("bars", "A/B", "5M", a), ("bars", "A?B", "5M", a), ("bars", "NVDA", "9M", a), ("bars", "NVDA", "5M", "1&x=1"), ("bars", "", "5M", a), ("quotes", "A&b", "", ""), ("quotes", "", "", ""), ("other", "NVDA", "5M", a)] { assert!(feed_url(w, s, i, f, b).is_none(), "{w} {s}"); } }
    #[test] fn day_data_has_only_fixed_addresses() { let (a, b) = ("2026-12-01", "2026-12-31"); assert!(day_url("calendar", a, b).unwrap().starts_with("https://biquote.io/api/calendar?")); assert!(day_url("gamma", "", "").unwrap().starts_with("https://squeezemetrics.com/")); assert!(day_url("index", a, b).unwrap().starts_with("https://biquote.io/api/USTEC/ohlc?")); assert!(day_url("contracts", "x", "y").unwrap().ends_with("symbol=NDX")); assert!(day_url("vol", "", "").unwrap().ends_with("VXN_History.csv")); assert!(day_url("qqq", a, b).is_none()); assert_eq!(day_url("news", "2026-12-04", "").unwrap(), "https://en.wikipedia.org/w/index.php?title=Portal:Current_events/2026_December_4&action=raw"); assert!(day_url("news", "2026-13-04", "").is_none()); assert!(day_url("news", "x", "").is_none()); assert!(day_url("index", "2026-12-01&x=1", b).is_none()); assert!(day_url("calendar", "", "").is_none()); assert!(day_url("https://example.com", a, b).is_none()); }
    #[test] fn the_phone_mailbox_is_only_on_netlify() { assert_eq!(phone_url("my-mog1.netlify.app", "snap", None, None).unwrap(), "https://my-mog1.netlify.app/api/sync?what=snap"); for s in ["evil.com", "a.evil.com/.netlify.app", "a@b.netlify.app", "x.y.netlify.app", ".netlify.app", "netlify.app", "A.netlify.app", "a:1.netlify.app"] { assert!(phone_url(s, "snap", None, None).is_none(), "{s}"); } assert!(phone_url("a.netlify.app", "snap&x=1", None, None).is_none()); assert_eq!(phone_url("a.netlify.app", "full", Some("12"), None).unwrap(), "https://a.netlify.app/api/sync?what=full&v=12"); assert!(phone_url("a.netlify.app", "full", Some("1&x=2"), None).is_none()); assert!(phone_url("a.netlify.app", "blob", None, Some("../owner")).is_none()); assert!(phone_url("a.netlify.app", "blob", None, Some(&"a".repeat(64))).is_some()); }
    #[test] fn the_war_room_has_only_fixed_addresses() { for (w, h) in [("planes", "https://api.adsb.lol/"), ("sats", "https://celestrak.org/"), ("station", "https://celestrak.org/"), ("quakes", "https://earthquake.usgs.gov/"), ("storms", "https://eonet.gsfc.nasa.gov/"), ("news", "https://api.gdeltproject.org/"), ("bbc", "https://feeds.bbci.co.uk/"), ("jazeera", "https://www.aljazeera.com/")] { assert!(world_url(w).unwrap().starts_with(h)); } assert!(world_url("https://example.com").is_none()); }
    #[test] fn redirects_stay_at_cboe() { assert!(same_cboe("https://cdn-api.cboe.com/api/x.csv")); for u in ["http://cdn.cboe.com/x", "https://cboe.com.evil.io/x", "https://evilcboe.com/x", "https://evil.io/a.cboe.com", "https://a@evil.io/.cboe.com"] { assert!(!same_cboe(u)); } }
    #[test] fn missing_external_drive_never_creates_a_database() { let h = tmp("h"); let x = h.join("gone"); assert!(open(&h, &x).is_err()); assert!(!x.exists()); }
    #[test] fn only_songs_can_be_deleted() { let d = Path::new("/j"); assert!(song_path(d, "Songs/a.mp3").is_ok()); for x in ["mog.sqlite", "Songs", "Songs/../mog.sqlite", "/j/Songs/a.mp3", "Screenshots/a.png", "Songs/x/a.mp3", ""] { assert!(song_path(d, x).is_err(), "{x}"); } }
    #[test] fn encrypted_backup_round_trip() { let d = tmp("b"); let c = open(&d, &d).unwrap(); fs::write(d.join("Screenshots/a.png"), b"img").unwrap(); let p = make_backup(&c, &d, "t", None, Some("pw".into())).unwrap(); let t = tmp("u"); assert!(unpack(&p, &Some("no".into()), &t).is_err()); unpack(&p, &Some("pw".into()), &t).unwrap(); check(&t.join("mog.sqlite")).unwrap(); assert_eq!(fs::read(t.join("Screenshots/a.png")).unwrap(), b"img"); }
    pub(crate) fn app(d: &Path) -> App { App { home: d.into(), inner: Mutex::new(Inner { dir: d.into(), db: Some(open(d, d).unwrap()), problem: None }), saved: Mutex::new(None) } }
    fn put(a: &App, v: &str) { a.inner.lock().unwrap().db.as_ref().unwrap().execute("INSERT INTO settings VALUES('k',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [v]).unwrap(); }
    fn val(a: &App) -> String { a.inner.lock().unwrap().db.as_ref().unwrap().query_row("SELECT value FROM settings WHERE key='k'", [], |r| r.get(0)).unwrap() }
    #[test] fn restore_returns_the_old_state_and_keeps_a_copy() { let d = tmp("r"); let a = app(&d); put(&a, "old"); fs::write(d.join("Screenshots/a.png"), b"img").unwrap(); let p = { let g = a.inner.lock().unwrap(); make_backup(g.db.as_ref().unwrap(), &d, "t", None, Some("pw".into())).unwrap() }; put(&a, "new"); fs::remove_file(d.join("Screenshots/a.png")).unwrap();
        assert!(restore(&a, p.clone(), Some("wrong".into())).is_err()); assert_eq!(val(&a), "new");
        restore(&a, p, Some("pw".into())).unwrap(); assert_eq!(val(&a), "old"); assert!(d.join("Screenshots/a.png").exists());
        assert!(fs::read_dir(d.join("Backups")).unwrap().flatten().any(|f| f.file_name().to_string_lossy().contains("before-restore"))); }
    #[test] fn a_damaged_backup_changes_nothing() { let d = tmp("x"); let a = app(&d); put(&a, "keep"); let f = d.join("bad.mogbackup"); fs::write(&f, b"not a backup").unwrap(); assert!(restore(&a, f.to_string_lossy().into(), None).is_err()); assert_eq!(val(&a), "keep"); }
    #[test] fn moving_the_journal_keeps_data_and_the_original() { let d = tmp("mv"); let e = tmp("drive"); let a = app(&d); put(&a, "v"); move_dir(&a, e.to_string_lossy().into()).unwrap(); assert_eq!(val(&a), "v"); assert!(d.join("mog.sqlite").exists()); assert_eq!(configured_dir(&d), e.join("MOG")); drop(a); /* Windows keeps open files. */ fs::remove_dir_all(&e).unwrap(); assert!(open(&d, &configured_dir(&d)).is_err()); assert!(!e.exists()); }
    #[test] fn downloads_only_offers_performance_files() { assert!(is_performance("Performance.csv") && is_performance("Performance (2).csv")); for n in ["tax.csv", "Performance.pdf", "performance/../x.csv"] { assert!(!is_performance(n)); } }
    #[test] fn paths_cannot_escape() { assert!(inside(Path::new("/x"), "../a").is_err()); assert!(inside(Path::new("/x"), "/a").is_err()); assert!(inside(Path::new("/x"), "a/b").is_ok()); }
    #[test] fn raw_history_is_immutable() { let d = tmp("i"); let c = open(&d, &d).unwrap(); c.execute_batch("INSERT INTO imports VALUES('i','f','s','a','{}',NULL,1,1,0,0,'ok',0); INSERT INTO import_rows VALUES('r','i',1,'x',NULL)").unwrap(); assert!(c.execute("UPDATE import_rows SET raw='y'", []).is_err()); }
}
