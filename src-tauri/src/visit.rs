//! Visits on the trading floor. Two copies of MOG talk to each other directly; to find each other they leave two short notes at a public relay.
//! The notes are sealed with the code only the two people know. The relay sees neither names nor trades, and nothing is sent before someone opens a door or knocks.
use crate::{e, now, with_db, App, R};
use std::{io::Read, time::Duration};
use tauri::State;

const RELAY: &str = "https://ntfy.sh";
fn is_box(b: &str) -> bool { b.len() == 51 && b.starts_with("mog") && b.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit()) }
fn is_note(b: &str) -> bool { (40..=4000).contains(&b.len()) && b.bytes().all(|c| c.is_ascii_alphanumeric() || b"+/=".contains(&c)) }
fn client() -> R<reqwest::blocking::Client> { reqwest::blocking::Client::builder().timeout(Duration::from_secs(20)).redirect(reqwest::redirect::Policy::none()).build().map_err(e) }
fn log(s: &State<App>, what: &str, st: u16, n: usize, err: Option<&str>) -> R<()> { with_db(s, |db, _| db.execute("INSERT INTO network_log(ts,url,status,bytes,error) VALUES(?1,?2,?3,?4,?5)", rusqlite::params![now(), format!("{what} {RELAY} (visit)"), st, n as i64, err]).map(|_| ()).map_err(e)) }
/// The notes in the answer of the relay, one JSON line each.
fn notes(text: &str) -> Vec<String> { text.lines().filter_map(|l| serde_json::from_str::<serde_json::Value>(l).ok()).filter(|v| v["event"] == "message").filter_map(|v| v["message"].as_str().filter(|m| is_note(m)).map(String::from)).take(60).collect() }

#[tauri::command(async)]
pub fn visit_post(s: State<App>, r#box: String, body: String) -> R<()> {
    if !is_box(&r#box) || !is_note(&body) { return Err("Request not allowed".into()); }
    let n = body.len(); let r = client()?.post(format!("{RELAY}/{}", r#box)).header("firebase", "no").body(body).send();
    match r { Ok(a) => { let st = a.status().as_u16(); log(&s, "POST", st, n, None)?; if st == 200 { Ok(()) } else if st == 429 { Err("The relay needs a break. Try again in a few minutes.".into()) } else { Err(format!("The relay answered with {st}.")) } } Err(x) => { let t = x.without_url().to_string(); log(&s, "POST", 0, n, Some(&t))?; Err("No connection to the relay.".into()) } }
}
#[tauri::command(async)]
pub fn visit_poll(s: State<App>, r#box: String) -> R<Vec<String>> {
    if !is_box(&r#box) { return Err("Request not allowed".into()); }
    let a = client()?.get(format!("{RELAY}/{}/json", r#box)).query(&[("poll", "1"), ("since", "2m")]).send().map_err(|_| "No connection to the relay.".to_string())?; let st = a.status().as_u16();
    if st != 200 { log(&s, "GET", st, 0, None)?; return Err(if st == 429 { "The relay needs a break. MOG tries again.".into() } else { format!("The relay answered with {st}.") }); }
    let mut t = String::new(); a.take(600_000).read_to_string(&mut t).map_err(e)?; let l = notes(&t);
    // Looking into an empty mailbox every few seconds would only flood the log.
    if !l.is_empty() { log(&s, "GET", st, t.len(), None)?; } Ok(l)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn only_sealed_notes_pass() {
        let b = format!("mog{}", "a1".repeat(24)); assert!(is_box(&b)); assert!(!is_box("mog/../x")); assert!(!is_box(&b.to_uppercase())); assert!(!is_note("{\"name\":\"x\"}")); assert!(is_note(&"QUJD".repeat(40))); assert!(!is_note(&"A".repeat(4001)));
        let n = "QUJD".repeat(20); assert_eq!(notes(&format!("{{\"event\":\"open\"}}\n{{\"event\":\"message\",\"message\":\"{n}\"}}\nrubbish\n{{\"event\":\"message\",\"message\":\"hello there\"}}")), vec![n]);
    }
}
