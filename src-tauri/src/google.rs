//! The mailbox in the user's own Google Drive, for Mac and Windows. The sign-in happens on Google's page in the browser, so MOG never sees a password.
//! MOG may only see its own hidden folder there. It speaks the same language as `icloud.rs`, and everything arrives here already encrypted.
use crate::{e, keys, now, setting_on, with_db, App, B64, KEYCHAIN, R};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD as URL64, Engine};
use reqwest::{blocking::{Client, RequestBuilder, Response}, Url};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{io::{Read, Write}, net::TcpListener, sync::{atomic::{AtomicU64, Ordering}, Mutex}, time::{Duration, Instant}};
use tauri::State;

const SCOPE: &str = "https://www.googleapis.com/auth/drive.appdata";
const CLIENT: &str = "google-client";
const LOGIN: &str = "google";
const MAX: u64 = 60_000_000;
/// Fixed addresses. Only the tests use others.
struct Net { token: String, api: String }
fn net() -> Net { Net { token: "https://oauth2.googleapis.com/token".into(), api: "https://www.googleapis.com".into() } }
fn http() -> R<Client> { Client::builder().timeout(Duration::from_secs(90)).redirect(reqwest::redirect::Policy::none()).user_agent(concat!("MOG/", env!("CARGO_PKG_VERSION"))).build().map_err(e) }
fn random(n: usize) -> R<String> { let mut b = vec![0u8; n]; getrandom::fill(&mut b).map_err(e)?; Ok(URL64.encode(b)) }
fn load(name: &str) -> Option<Value> { keys::get(KEYCHAIN, name).ok().and_then(|b| serde_json::from_slice(&b).ok()) }
fn is_key(k: &str) -> bool { k.len() == 43 && k.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') }
fn is_id(i: &str) -> bool { i.len() == 64 && i.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)) }

/// The access of this run: it ends after an hour and is never written down.
static ACCESS: Mutex<Option<(String, Instant)>> = Mutex::new(None);
/// A new sign-in, or cancelling, ends one that is still waiting for the browser.
static TURN: AtomicU64 = AtomicU64::new(0);

/// Reads the file Google offers for download. Only the kind for desktop apps works here.
fn client_of(text: &str) -> R<Value> {
    let v: Value = serde_json::from_str(text).map_err(|_| "This is not the file from Google. It ends in .json.".to_string())?;
    if v["web"].is_object() { return Err("This file is for a website. Create a client of the type “Desktop app” at Google and use that file.".into()); }
    let (id, secret) = (v["installed"]["client_id"].as_str().unwrap_or(""), v["installed"]["client_secret"].as_str().unwrap_or(""));
    if !id.ends_with(".apps.googleusercontent.com") || secret.is_empty() { return Err("This is not the file from Google. Download it again under Clients.".into()); }
    Ok(json!({"id": id, "secret": secret}))
}
#[tauri::command(async)]
pub fn google_client(text: Option<String>) -> R<()> { match text { Some(t) => keys::set(KEYCHAIN, CLIENT, client_of(&t)?.to_string().as_bytes()).map_err(e), None => { let _ = keys::delete(KEYCHAIN, CLIENT); Ok(()) } } }
/// state: ok, none (not signed in), setup (the file from Google is missing).
#[tauri::command(async)]
pub fn google_status() -> Value { match load(LOGIN) { Some(l) => json!({"state": "ok", "user": l["user"], "name": l["name"]}), None => json!({"state": if load(CLIENT).is_some() { "none" } else { "setup" }, "user": null, "name": null}) } }
#[tauri::command(async)]
pub fn google_key() -> Option<String> { load(LOGIN).and_then(|l| l["key"].as_str().map(String::from)) }
#[tauri::command(async)]
pub fn google_cancel() { TURN.fetch_add(1, Ordering::SeqCst); }

fn token(n: &Net, form: &[(&str, &str)]) -> R<Value> {
    let r = http()?.post(&n.token).form(form).send().map_err(|x| format!("Google does not answer: {}", x.without_url()))?; let st = r.status().as_u16();
    let v: Value = serde_json::from_str(&r.text().map_err(e)?).unwrap_or(Value::Null);
    if st == 200 { return Ok(v); }
    Err(match v["error"].as_str() { Some("invalid_grant") => "Google has signed MOG out. Sign in with Google again.".into(), Some("invalid_client") => "Google does not know this client file any more. Choose a new one.".into(), x => format!("Google refused the sign-in ({}).", x.unwrap_or(&st.to_string())) })
}
fn keep(v: &Value) -> R<String> { let t = v["access_token"].as_str().ok_or("Google sent no access.")?.to_string(); *ACCESS.lock().map_err(e)? = Some((t.clone(), Instant::now() + Duration::from_secs(v["expires_in"].as_u64().unwrap_or(3600).saturating_sub(120)))); Ok(t) }
fn access() -> R<String> {
    if let Some((t, until)) = ACCESS.lock().map_err(e)?.as_ref() { if Instant::now() < *until { return Ok(t.clone()); } }
    let (l, c) = (load(LOGIN).ok_or("Sign in with Google again.")?, load(CLIENT).ok_or("The client file from Google is missing.")?);
    keep(&token(&net(), &[("grant_type", "refresh_token"), ("refresh_token", l["refresh"].as_str().unwrap_or("")), ("client_id", c["id"].as_str().unwrap_or("")), ("client_secret", c["secret"].as_str().unwrap_or(""))])?)
}

/// One answer from the browser: the code, or why there is none. None for anything that is not the answer.
fn answer(line: &str, state: &str) -> Option<R<String>> {
    let path = line.strip_prefix("GET ")?.split(' ').next()?; let u = Url::parse("http://127.0.0.1").ok()?.join(path).ok()?; let get = |k: &str| u.query_pairs().find(|(a, _)| a == k).map(|(_, v)| v.to_string());
    if get("state")? != state { return None; }
    Some(get("code").ok_or_else(|| if get("error").as_deref() == Some("access_denied") { "You cancelled the sign-in at Google.".into() } else { "Google did not finish the sign-in.".into() }))
}
fn wait(l: &TcpListener, state: &str, turn: u64) -> R<String> {
    l.set_nonblocking(true).map_err(e)?; let end = Instant::now() + Duration::from_secs(300);
    while Instant::now() < end {
        if TURN.load(Ordering::SeqCst) != turn { return Err("Sign-in cancelled.".into()); }
        let Ok((mut s, _)) = l.accept() else { std::thread::sleep(Duration::from_millis(120)); continue };
        let _ = s.set_nonblocking(false); let _ = s.set_read_timeout(Some(Duration::from_secs(3))); let mut b = [0u8; 8192]; let mut n = 0;
        while n < b.len() && !b[..n].contains(&b'\n') { match s.read(&mut b[n..]) { Ok(0) | Err(_) => break, Ok(k) => n += k } }
        let a = answer(String::from_utf8_lossy(&b[..n]).lines().next().unwrap_or(""), state);
        let text = match &a { Some(Ok(_)) => "Signed in. You can close this page and go back to MOG.", Some(Err(_)) => "Not signed in. Go back to MOG.", None => "" };
        let page = format!("<!doctype html><meta charset=utf-8><title>MOG</title><body style=\"margin:0;height:100vh;display:grid;place-items:center;background:#0b0d10;color:#fff;font:500 20px system-ui\"><p>{text}</p>");
        let _ = s.write_all(format!("HTTP/1.1 {}\r\ncontent-type: text/html; charset=utf-8\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{page}", if a.is_some() { "200 OK" } else { "404 Not Found" }, page.len()).as_bytes());
        if let Some(a) = a { return a; }
    }
    Err("Nobody signed in within five minutes. Try again.".into())
}
/// Runs only when the user signs in. The first device stores the key in the hidden folder, every other one finds it there.
#[tauri::command(async)]
pub fn google_login(s: State<App>, fresh: String) -> R<()> {
    if cfg!(target_os = "ios") { return Err("Google sign-in works in MOG on Mac and Windows.".into()); }
    if !is_key(&fresh) { return Err("Invalid key".into()); }
    let c = load(CLIENT).ok_or("Choose the client file from Google first.")?; let (id, secret) = (c["id"].as_str().unwrap_or(""), c["secret"].as_str().unwrap_or(""));
    let turn = TURN.fetch_add(1, Ordering::SeqCst) + 1; let l = TcpListener::bind("127.0.0.1:0").map_err(e)?; let back = format!("http://127.0.0.1:{}", l.local_addr().map_err(e)?.port());
    let (verifier, state) = (random(48)?, random(24)?); let challenge = URL64.encode(Sha256::digest(verifier.as_bytes()));
    let u = Url::parse_with_params("https://accounts.google.com/o/oauth2/v2/auth", &[("client_id", id), ("redirect_uri", &back), ("response_type", "code"), ("scope", SCOPE), ("code_challenge", &challenge), ("code_challenge_method", "S256"), ("state", &state), ("access_type", "offline"), ("prompt", "consent select_account")]).map_err(e)?;
    browse(u.as_str())?; let code = wait(&l, &state, turn)?;
    let r = (|| -> R<()> {
        let t = token(&net(), &[("grant_type", "authorization_code"), ("code", &code), ("code_verifier", &verifier), ("redirect_uri", &back), ("client_id", id), ("client_secret", secret)])?;
        if !t["scope"].as_str().unwrap_or("").split(' ').any(|x| x == SCOPE) { return Err("Google did not allow the folder for MOG. Sign in again and leave the tick there.".into()); }
        let refresh = t["refresh_token"].as_str().ok_or("Google sent no lasting sign-in. Try again.")?.to_string(); let d = Drive { n: net(), t: keep(&t)? };
        let who = d.json(d.get("/drive/v3/about").query(&[("fields", "user(permissionId,emailAddress)")]))?; let key = d.key(&fresh)?;
        keys::set(KEYCHAIN, LOGIN, json!({"refresh": refresh, "user": who["user"]["permissionId"], "name": who["user"]["emailAddress"], "key": key}).to_string().as_bytes()).map_err(e)
    })();
    with_db(&s, |db, _| db.execute("INSERT INTO network_log(ts,url,status,bytes,error) VALUES(?1,'Google sign-in',?2,0,?3)", rusqlite::params![now(), if r.is_ok() { 200 } else { 0 }, r.as_ref().err()]).map_err(e))?; r
}
/// wipe: also deletes the copy and the key in Google Drive.
#[tauri::command(async)]
pub fn google_leave(wipe: bool) -> R<()> { TURN.fetch_add(1, Ordering::SeqCst); if wipe { Drive { n: net(), t: access()? }.wipe()?; } *ACCESS.lock().map_err(e)? = None; let _ = keys::delete(KEYCHAIN, LOGIN); Ok(()) }
#[tauri::command(async)]
pub fn google_sync(s: State<App>, method: String, what: String, body: Option<String>, v: Option<String>, id: Option<String>) -> R<Value> {
    if !with_db(&s, |db, _| Ok(setting_on(db, "full") && db.query_row("SELECT value FROM settings WHERE key='syncVia'", [], |r| r.get::<_, String>(0)).is_ok_and(|x| x == "\"google\"")))? { return Err("Google sync is off.".into()); }
    let bytes = B64.decode(body.unwrap_or_default()).map_err(e)?; let sent = bytes.len(); let n = match v { Some(x) => Some(x.parse::<i64>().map_err(e)?), None => None };
    let blob = || id.as_deref().filter(|i| is_id(i)).map(|i| format!("b-{i}")).ok_or_else(|| "Request not allowed".to_string());
    let run = || -> R<Reply> { let d = Drive { n: net(), t: access()? }; match (method.as_str(), what.as_str()) { ("GET", "full") => d.get_full(n), ("PUT", "full") => d.put_full(n.ok_or("Request not allowed")?, &bytes), ("GET", "blob") => d.get_blob(&blob()?), ("PUT", "blob") => d.put_blob(&blob()?, &bytes), ("DELETE", "blob") => d.delete_blob(&blob()?), _ => Err("Request not allowed".into()) } };
    let r = run(); let (st, len, err) = match &r { Ok(r) => (r.0, r.1.len().max(sent), None), Err(x) => (0, sent, Some(x.clone())) };
    if st != 204 || method != "GET" { with_db(&s, |db, _| db.execute("INSERT INTO network_log(ts,url,status,bytes,error) VALUES(?1,?2,?3,?4,?5)", rusqlite::params![now(), format!("{method} Google Drive {what}"), st, len as i64, err]).map_err(e))?; }
    let r = r?; Ok(json!({"status": r.0, "body": B64.encode(r.1), "version": r.2.map(|x| x.to_string())}))
}

/// Status, content, number: the numbers of the site, so all mailboxes can be read the same way.
type Reply = (u16, Vec<u8>, Option<i64>);
#[derive(Clone)]
struct Item { id: String, made: String, n: i64, next: String }
struct Drive { n: Net, t: String }
impl Drive {
    fn get(&self, p: &str) -> RequestBuilder { http().expect("client").get(format!("{}{p}", self.n.api)).bearer_auth(&self.t) }
    /// Google asks for a pause now and then. 404 and 409 mean something and go back to the caller.
    fn send(&self, r: RequestBuilder) -> R<Response> {
        for turn in 0.. {
            let a = r.try_clone().ok_or("Request not allowed")?.send().map_err(|x| format!("No connection to Google: {}", x.without_url()))?; let st = a.status().as_u16();
            if a.status().is_success() || st == 404 || st == 409 { return Ok(a); }
            if st == 401 { *ACCESS.lock().map_err(e)? = None; return Err("Google asks again who you are. MOG tries again in a minute.".into()); }
            let text = a.text().unwrap_or_default();
            if text.contains("storageQuotaExceeded") { return Err("Your Google Drive is full.".into()); }
            if text.contains("accessNotConfigured") || text.contains("SERVICE_DISABLED") { return Err("The Google Drive API is off in your Google project. Turn it on there and try again.".into()); }
            if turn < 4 && (st == 429 || st >= 500 || (st == 403 && text.contains("ateLimitExceeded"))) { std::thread::sleep(Duration::from_millis(700 << turn)); continue; }
            return Err(format!("Google Drive answered with {st}."));
        } unreachable!()
    }
    fn json(&self, r: RequestBuilder) -> R<Value> { let a = self.send(r)?; let st = a.status().as_u16(); if st >= 400 { return Err(format!("Google Drive answered with {st}.")); } serde_json::from_str(&a.text().map_err(e)?).map_err(e) }
    /// Oldest first, so that every device picks the same one if two were made at once.
    fn list(&self, name: &str) -> R<Vec<Item>> {
        let v = self.json(self.get("/drive/v3/files").query(&[("spaces", "appDataFolder"), ("pageSize", "100"), ("fields", "files(id,createdTime,appProperties)"), ("q", &format!("name='{name}' and trashed=false"))]))?;
        let mut l: Vec<Item> = v["files"].as_array().map(|a| a.iter().map(|f| Item { id: f["id"].as_str().unwrap_or("").into(), made: f["createdTime"].as_str().unwrap_or("").into(), n: f["appProperties"]["n"].as_str().and_then(|x| x.parse().ok()).unwrap_or(0), next: f["appProperties"]["next"].as_str().unwrap_or("").into() }).collect()).unwrap_or_default();
        l.sort_by(|a, b| (&a.made, &a.id).cmp(&(&b.made, &b.id))); Ok(l)
    }
    fn load(&self, id: &str) -> R<Option<Vec<u8>>> { let a = self.send(self.get(&format!("/drive/v3/files/{id}")).query(&[("alt", "media")]))?; if a.status().as_u16() == 404 { return Ok(None); } let mut b = vec![]; a.take(MAX).read_to_end(&mut b).map_err(e)?; Ok(Some(b)) }
    fn remove(&self, id: &str) -> R<()> { self.send(http()?.delete(format!("{}/drive/v3/files/{id}", self.n.api)).bearer_auth(&self.t)).map(|_| ()) }
    /// None: this id is taken, so somebody else was faster.
    fn create(&self, meta: Value, b: &[u8]) -> R<Option<String>> {
        let url = format!("{}/upload/drive/v3/files", self.n.api);
        let a = if b.len() < 4_500_000 {
            let edge = format!("mog{}", random(18)?); let mut body = format!("--{edge}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n{meta}\r\n--{edge}\r\ncontent-type: application/octet-stream\r\n\r\n").into_bytes(); body.extend_from_slice(b); body.extend_from_slice(format!("\r\n--{edge}--").as_bytes());
            self.send(http()?.post(&url).query(&[("uploadType", "multipart"), ("fields", "id")]).bearer_auth(&self.t).header("content-type", format!("multipart/related; boundary={edge}")).body(body))?
        } else {
            let a = self.send(http()?.post(&url).query(&[("uploadType", "resumable"), ("fields", "id")]).bearer_auth(&self.t).header("content-type", "application/json; charset=UTF-8").body(meta.to_string()))?; if a.status().as_u16() == 409 { return Ok(None); }
            let to = a.headers().get("location").and_then(|h| h.to_str().ok()).filter(|u| u.starts_with(&format!("{}/", self.n.api))).ok_or("Google Drive gave no place for the file.")?.to_string(); self.send(http()?.put(to).bearer_auth(&self.t).body(b.to_vec()))?
        };
        match a.status().as_u16() { 409 => Ok(None), 404 => Err("Google Drive answered with 404.".into()), _ => { let v: Value = serde_json::from_str(&a.text().map_err(e)?).map_err(e)?; v["id"].as_str().map(|x| Some(x.to_string())).ok_or_else(|| "Google Drive gave no name for the file.".into()) } }
    }
    fn key(&self, fresh: &str) -> R<String> {
        if self.list("key")?.is_empty() { self.create(json!({"name": "key", "parents": ["appDataFolder"]}), fresh.as_bytes())?; }
        let first = self.list("key")?.into_iter().next().ok_or("The key could not be stored.")?; let k = self.load(&first.id)?.and_then(|b| String::from_utf8(b).ok()).filter(|k| is_key(k)); k.ok_or_else(|| "The key in Google Drive is damaged.".into())
    }
    fn newest(&self) -> R<Option<Item>> { Ok(self.list("full")?.into_iter().rev().max_by_key(|x| x.n)) }
    fn get_full(&self, have: Option<i64>) -> R<Reply> { let Some(x) = self.newest()? else { return Ok((404, vec![], None)) }; if have == Some(x.n) { return Ok((204, vec![], Some(x.n))); } Ok(match self.load(&x.id)? { Some(b) => (200, b, Some(x.n)), None => (409, vec![], None) }) }
    /// Drive has no “only if nobody changed it”. So every version already carries the id of the next one, and Google gives an id away only once.
    fn put_full(&self, n: i64, b: &[u8]) -> R<Reply> {
        let (late, last) = ((409, vec![], None), self.newest()?); if n != last.as_ref().map_or(0, |x| x.n) + 1 { return Ok(late); }
        let next = self.json(self.get("/drive/v3/files/generateIds").query(&[("count", "1"), ("space", "appDataFolder")]))?; let mut meta = json!({"name": "full", "parents": ["appDataFolder"], "appProperties": {"n": n.to_string(), "next": next["ids"][0].as_str().ok_or("Google Drive gave no name for the file.")?}});
        if let Some(x) = last.as_ref().filter(|x| !x.next.is_empty()) { meta["id"] = json!(x.next); }
        let Some(mine) = self.create(meta, b)? else { return Ok(late) }; let all = self.list("full")?;
        if last.is_none() && all.iter().find(|x| x.n == n).is_some_and(|x| x.id != mine) { self.remove(&mine)?; return Ok(late); }
        for x in all.iter().filter(|x| x.n < n - 1) { let _ = self.remove(&x.id); } Ok((204, vec![], Some(n)))
    }
    fn get_blob(&self, name: &str) -> R<Reply> { for x in self.list(name)? { if let Some(b) = self.load(&x.id)? { return Ok((200, b, None)); } } Ok((404, vec![], None)) }
    /// The name is the check sum of the content, so a piece that is there already is never sent twice. Pictures are the exception and never change.
    fn put_blob(&self, name: &str, b: &[u8]) -> R<Reply> { let old = self.list(name)?; self.create(json!({"name": name, "parents": ["appDataFolder"]}), b)?; for x in old { let _ = self.remove(&x.id); } Ok((204, vec![], None)) }
    fn delete_blob(&self, name: &str) -> R<Reply> { for x in self.list(name)? { self.remove(&x.id)?; } Ok((204, vec![], None)) }
    fn wipe(&self) -> R<()> { loop { let v = self.json(self.get("/drive/v3/files").query(&[("spaces", "appDataFolder"), ("pageSize", "200"), ("fields", "files(id)")]))?; let l: Vec<&str> = v["files"].as_array().map(|a| a.iter().filter_map(|f| f["id"].as_str()).collect()).unwrap_or_default(); if l.is_empty() { return Ok(()); } for i in l { self.remove(i)?; } } }
}

/// Shows a page in the browser of the system. Only web addresses, never a file or a program.
pub(crate) fn browse(url: &str) -> R<()> {
    let u = Url::parse(url).map_err(|_| "This is not a web address.".to_string())?; if !matches!(u.scheme(), "https" | "http") || u.host_str().is_none() { return Err("This is not a web address.".into()); }
    #[cfg(target_os = "macos")] { std::process::Command::new("/usr/bin/open").arg(u.as_str()).status().map_err(e).and_then(|s| if s.success() { Ok(()) } else { Err("The browser could not be opened.".into()) }) }
    #[cfg(windows)] { std::process::Command::new("rundll32.exe").args(["url.dll,FileProtocolHandler", u.as_str()]).spawn().map(|_| ()).map_err(e) }
    #[cfg(target_os = "ios")] { crate::share::browse(u.as_str()) }
    #[cfg(not(any(target_os = "macos", target_os = "ios", windows)))] { Err("Links open on Mac, iPhone, iPad and Windows.".into()) }
}
#[tauri::command(async)]
pub fn open_link(url: String) -> R<()> { browse(&url) }

#[cfg(test)]
mod tests {
    use super::*;
    use std::{collections::BTreeMap, sync::Arc};
    type Files = Arc<Mutex<BTreeMap<String, (Value, Vec<u8>)>>>;
    /// A small stand-in for Google Drive with the same rules: an id is given away once, names may appear twice.
    fn fake() -> (Drive, Files) {
        let l = TcpListener::bind("127.0.0.1:0").unwrap(); let at = format!("http://{}", l.local_addr().unwrap()); let f: Files = Default::default(); let (g, n, here) = (f.clone(), Arc::new(AtomicU64::new(0)), at.clone());
        std::thread::spawn(move || for s in l.incoming() { let (g, n, here) = (g.clone(), n.clone(), here.clone()); std::thread::spawn(move || {
            let mut s = s.unwrap(); let (mut b, mut t) = (vec![], [0u8; 65536]); let cut = loop { let k = s.read(&mut t).unwrap(); if k == 0 { return; } b.extend_from_slice(&t[..k]); if let Some(i) = b.windows(4).position(|w| w == b"\r\n\r\n") { break i + 4; } };
            let head = String::from_utf8_lossy(&b[..cut]).to_string(); let low = head.to_lowercase(); let len: usize = low.split("content-length: ").nth(1).and_then(|x| x.split("\r\n").next()).and_then(|x| x.parse().ok()).unwrap_or(0); while b.len() < cut + len { let k = s.read(&mut t).unwrap(); b.extend_from_slice(&t[..k]); }
            let body = b[cut..].to_vec(); let mut w = head.split(' '); let (m, p) = (w.next().unwrap().to_string(), w.next().unwrap().to_string()); let u = Url::parse(&here).unwrap().join(&p).unwrap(); let q = |k: &str| u.query_pairs().find(|(a, _)| a == k).map(|(_, v)| v.to_string()).unwrap_or_default(); let id = u.path().rsplit('/').next().unwrap().to_string(); let mut more = String::new();
            let store = |mut meta: Value, data: Vec<u8>| -> (u16, Vec<u8>) { let mut g = g.lock().unwrap(); let i = meta["id"].as_str().map(String::from).unwrap_or_else(|| format!("auto{}", n.fetch_add(1, Ordering::SeqCst))); if g.contains_key(&i) { return (409, b"{}".to_vec()); } meta["createdTime"] = json!(format!("{:09}", n.fetch_add(1, Ordering::SeqCst))); meta["id"] = json!(i); g.insert(i.clone(), (meta, data)); (200, json!({"id": i}).to_string().into_bytes()) };
            let (st, out) = match (m.as_str(), u.path()) {
                ("GET", "/drive/v3/files/generateIds") => (200, json!({"ids": [format!("gen{}", n.fetch_add(1, Ordering::SeqCst))]}).to_string().into_bytes()),
                ("GET", "/drive/v3/files") => { let want = q("q").split('\'').nth(1).map(String::from); let l: Vec<Value> = g.lock().unwrap().values().filter(|(m, _)| m["name"] != "gone" && want.as_ref().is_none_or(|w| m["name"] == json!(w))).map(|(m, _)| m.clone()).collect(); (200, json!({"files": l}).to_string().into_bytes()) }
                ("GET", _) => g.lock().unwrap().get(&id).filter(|(m, _)| m["name"] != "gone").map_or((404, vec![]), |(_, d)| (200, d.clone())),
                ("DELETE", _) => { if let Some(x) = g.lock().unwrap().get_mut(&id) { *x = (json!({"name": "gone"}), vec![]); } (204, vec![]) }
                ("POST", _) if q("uploadType") == "multipart" => { let edge = head.split("boundary=").nth(1).unwrap().split("\r\n").next().unwrap(); let find = |h: &[u8], n: &[u8], from: usize| h[from..].windows(n.len()).position(|w| w == n).unwrap() + from; let a = find(&body, b"\r\n\r\n", 0) + 4; let z = find(&body, format!("\r\n--{edge}").as_bytes(), a); let c = find(&body, b"\r\n\r\n", z) + 4; store(serde_json::from_slice(&body[a..z]).unwrap(), body[c..body.len() - edge.len() - 6].to_vec()) }
                ("POST", _) => { more = format!("location: {here}/session?m={}\r\n", URL64.encode(&body)); (200, vec![]) }
                ("PUT", _) => store(serde_json::from_slice(&URL64.decode(q("m")).unwrap()).unwrap(), body), _ => (400, vec![]) };
            let _ = s.write_all(format!("HTTP/1.1 {st} X\r\n{more}content-length: {}\r\nconnection: close\r\n\r\n", out.len()).as_bytes()); let _ = s.write_all(&out);
        }); });
        (Drive { n: Net { token: format!("{at}/token"), api: at }, t: "t".into() }, f)
    }
    #[test] fn versions_follow_each_other_and_only_one_wins() {
        let (d, f) = fake(); assert_eq!(d.get_full(None).unwrap().0, 404); assert_eq!(d.put_full(2, b"x").unwrap().0, 409); assert_eq!(d.put_full(1, b"one").unwrap().0, 204); assert_eq!(d.put_full(1, b"two").unwrap().0, 409);
        assert_eq!(d.get_full(None).unwrap(), (200, b"one".to_vec(), Some(1))); assert_eq!(d.get_full(Some(1)).unwrap().0, 204);
        for n in 2..8 { let w: Vec<u16> = std::thread::scope(|s| (0..3).map(|i| { let d = &d; s.spawn(move || d.put_full(n, format!("{n}-{i}").as_bytes()).unwrap().0) }).collect::<Vec<_>>().into_iter().map(|h| h.join().unwrap()).collect()); assert_eq!(w.iter().filter(|x| **x == 204).count(), 1, "{w:?}"); }
        assert_eq!(d.get_full(None).unwrap().2, Some(7)); assert!(f.lock().unwrap().values().filter(|(m, _)| m["name"] == "full").count() <= 2);
    }
    #[test] fn pieces_large_files_and_the_key() {
        let (d, f) = fake(); let big = vec![7u8; 5_000_000]; assert_eq!(d.put_full(1, &big).unwrap().0, 204); assert_eq!(d.get_full(None).unwrap().1, big);
        assert_eq!(d.get_blob("b-1").unwrap().0, 404); d.put_blob("b-1", b"a\r\n--x").unwrap(); d.put_blob("b-1", b"b").unwrap(); assert_eq!(d.get_blob("b-1").unwrap(), (200, b"b".to_vec(), None)); d.delete_blob("b-1").unwrap(); assert_eq!(d.get_blob("b-1").unwrap().0, 404);
        let (a, b) = ("a".repeat(43), "b".repeat(43)); assert_eq!(d.key(&a).unwrap(), a); assert_eq!(d.key(&b).unwrap(), a); d.wipe().unwrap(); assert!(f.lock().unwrap().values().all(|(m, _)| m["name"] == "gone"));
    }
    #[test] fn only_the_right_file_and_the_right_answer() {
        assert!(client_of("{}").is_err()); assert!(client_of(r#"{"web":{"client_id":"a.apps.googleusercontent.com","client_secret":"x"}}"#).unwrap_err().contains("Desktop")); assert_eq!(client_of(r#"{"installed":{"client_id":"a.apps.googleusercontent.com","client_secret":"x"}}"#).unwrap()["id"], "a.apps.googleusercontent.com");
        assert_eq!(answer("GET /?state=s&code=4%2Fab HTTP/1.1", "s"), Some(Ok("4/ab".into()))); assert!(answer("GET /?state=other&code=x HTTP/1.1", "s").is_none()); assert!(answer("GET /favicon.ico HTTP/1.1", "s").is_none()); assert!(answer("GET /?state=s&error=access_denied HTTP/1.1", "s").unwrap().is_err());
        for u in ["file:///etc/passwd", "javascript:alert(1)", "mog", "C:\\x.exe"] { assert!(browse(u).is_err()); }
    }
}
