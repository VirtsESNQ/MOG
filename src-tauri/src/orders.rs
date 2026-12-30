//! Two optional sources with the user's own free key: traded QQQ options (Alpaca), futures trades and order book of CME (Databento).
//! Fixed hosts, checked symbols and times. Databento is asked for the price first, and nothing is loaded beyond the limit.
use crate::{e, now, setting_on, with_db, App, KEYCHAIN, R};
use serde_json::{json, Value};
use std::{collections::BTreeMap, io::{BufRead, BufReader, Read}, time::Duration};
use tauri::State;

const HIST: &str = "https://hist.databento.com/v0/";
/// The free credit is $125 and ends six months after sign-up. MOG stops earlier on both counts.
const MOST: f64 = 120.0;
const DAYS: i64 = 170;

fn key(name: &str, who: &str) -> R<String> { String::from_utf8(security_framework::passwords::get_generic_password(KEYCHAIN, name).map_err(|_| format!("No {who} key is saved."))?).map_err(e) }
fn online(s: &State<App>) -> R<()> { if with_db(s, |db, _| Ok(setting_on(db, "network")))? { Ok(()) } else { Err("Market data requests are turned off in Data Center.".into()) } }
fn log(s: &State<App>, url: &str, st: u16, n: i64, err: Option<&str>) -> R<()> { with_db(s, |db, _| db.execute("INSERT INTO network_log(ts,url,status,bytes,error) VALUES(?1,?2,?3,?4,?5)", rusqlite::params![now(), url, st, n, err]).map_err(e)).map(|_| ()) }
fn client(secs: u64) -> R<reqwest::blocking::Client> { reqwest::blocking::Client::builder().timeout(Duration::from_secs(secs)).redirect(reqwest::redirect::Policy::none()).user_agent(concat!("MOG/", env!("CARGO_PKG_VERSION"))).build().map_err(e) }

fn is_time(t: &str) -> bool { t.len() == 20 && t.bytes().enumerate().all(|(i, b)| match i { 4 | 7 => b == b'-', 10 => b == b'T', 13 | 16 => b == b':', 19 => b == b'Z', _ => b.is_ascii_digit() }) }
fn is_option(s: &str) -> bool { s.len() == 18 && s.starts_with("QQQ") && s.bytes().enumerate().skip(3).all(|(i, b)| if i == 9 { b == b'C' || b == b'P' } else { b.is_ascii_digit() }) }
fn is_page(p: &str) -> bool { p.len() <= 400 && p.bytes().all(|b| b.is_ascii_alphanumeric() || b"+/=_-|".contains(&b)) }
fn alpaca_url(what: &str, symbols: &str, from: &str, to: &str) -> Option<String> {
    if !is_time(from) || !is_time(to) { return None; }
    match what {
        "options" => { let l: Vec<&str> = symbols.split(',').collect(); if l.len() > 100 || !l.iter().all(|x| is_option(x)) { return None; } Some(format!("https://data.alpaca.markets/v1beta1/options/bars?symbols={symbols}&timeframe=5Min&start={from}&end={to}&limit=10000")) }
        "stock" => Some(format!("https://data.alpaca.markets/v2/stocks/bars?symbols=QQQ&timeframe=5Min&start={from}&end={to}&limit=1000&feed=iex")),
        _ => None,
    }
}
/// The saved key is "key id:secret". Both travel only as headers to Alpaca.
#[tauri::command(async)]
pub fn alpaca(s: State<App>, what: String, symbols: String, from: String, to: String, page: Option<String>) -> R<Value> {
    online(&s)?; let url = alpaca_url(&what, &symbols, &from, &to).ok_or("Request not allowed")?; let k = key("alpaca", "Alpaca")?; let (id, secret) = k.split_once(':').ok_or("The Alpaca key is incomplete.")?;
    let mut q = client(40)?.get(&url).header("APCA-API-KEY-ID", id).header("APCA-API-SECRET-KEY", secret); if let Some(p) = &page { if !is_page(p) { return Err("Request not allowed".into()); } q = q.query(&[("page_token", p)]); }
    let (st, body, err) = match q.send() { Ok(r) => { let st = r.status().as_u16(); let mut t = String::new(); match r.take(20_000_000).read_to_string(&mut t) { Ok(_) => (st, t, None), Err(x) => (st, String::new(), Some(x.to_string())) } } Err(x) => (0, String::new(), Some(x.without_url().to_string())) };
    log(&s, &url.chars().take(160).collect::<String>(), st, body.len() as i64, err.as_deref())?; if let Some(x) = err { return Err(x); } Ok(json!({"status": st, "body": body}))
}

/// Only the Nasdaq, S&P, Dow, Russell, gold and oil contracts, as CME writes them: root, month, last digit of the year.
fn is_future(s: &str) -> bool { let n = s.len(); n >= 4 && n <= 6 && ["MNQ", "NQ", "MES", "ES", "MYM", "YM", "M2K", "RTY", "MGC", "GC", "MCL", "CL"].contains(&&s[..n - 2]) && b"FGHJKMNQUVXZ".contains(&s.as_bytes()[n - 2]) && s.as_bytes()[n - 1].is_ascii_digit() }
fn order(schema: &str, symbol: &str, from: i64, to: i64, limit: Option<u32>) -> Vec<(&'static str, String)> {
    let mut f = vec![("dataset", "GLBX.MDP3".to_string()), ("schema", schema.to_string()), ("symbols", symbol.to_string()), ("stype_in", "raw_symbol".to_string()), ("start", format!("{from}000000")), ("end", format!("{to}000000"))];
    if let Some(n) = limit { f.push(("limit", n.to_string())); } f
}
/// Refuses before anything is loaded: over the limit, or after the free credit has ended.
fn allowed(spent: f64, cost: f64, limit: f64, since: i64, at: i64) -> R<()> {
    if !cost.is_finite() || cost < 0.0 { return Err("Databento gave no price, so nothing was loaded.".into()); }
    if since <= 0 || at - since > DAYS * 86_400_000 { return Err("The free Databento credit lasts six months. MOG stopped before it can cost money.".into()); }
    if spent + cost > limit.clamp(0.0, MOST) { return Err(format!("This would go over your limit of ${:.0}. Used so far: ${spent:.2}. Nothing was loaded.", limit.clamp(0.0, MOST))); }
    Ok(())
}
fn why(st: u16, body: &str) -> String { let m = serde_json::from_str::<Value>(body).ok().and_then(|v| v["detail"]["message"].as_str().or(v["detail"].as_str()).map(String::from)).unwrap_or_default(); match st { 401 => "Databento does not accept the key.".into(), 402 => "Databento says the free credit is used up. Nothing was loaded.".into(), _ => format!("Databento answered with {st}. {}", m.chars().take(220).collect::<String>()) } }
fn price(s: &State<App>, c: &reqwest::blocking::Client, k: &str, f: &[(&'static str, String)]) -> R<f64> {
    let url = format!("{HIST}metadata.get_cost"); let r = c.post(&url).basic_auth(k, Some("")).form(f).send().map_err(|x| x.without_url().to_string())?; let st = r.status().as_u16(); let t = r.text().map_err(e)?; log(s, &url, st, t.len() as i64, None)?;
    if st != 200 { return Err(why(st, &t)); } t.trim().parse::<f64>().map_err(|_| "Databento gave no price, so nothing was loaded.".into())
}
fn reserve(s: &State<App>, cost: f64, item: &str) -> R<()> {
    with_db(s, |db, _| { let num = |k: &str| db.query_row("SELECT value FROM settings WHERE key=?1", [k], |r| r.get::<_, String>(0)).ok().and_then(|v| v.parse::<f64>().ok()); let spent: f64 = db.query_row("SELECT coalesce(sum(usd),0) FROM data_spend WHERE provider='databento'", [], |r| r.get(0)).map_err(e)?;
        allowed(spent, cost, num("dbLimit").unwrap_or(100.0), num("dbSince").unwrap_or(0.0) as i64, now())?; db.execute("INSERT INTO data_spend(ts,provider,item,usd) VALUES(?1,'databento',?2,?3)", rusqlite::params![now(), item, cost]).map_err(e)?; Ok(()) })
}
fn load(s: &State<App>, c: &reqwest::blocking::Client, k: &str, f: &[(&'static str, String)]) -> R<reqwest::blocking::Response> {
    let mut f = f.to_vec(); f.extend([("encoding", "csv".to_string()), ("compression", "none".to_string()), ("pretty_px", "true".to_string()), ("pretty_ts", "false".to_string())]);
    let url = format!("{HIST}timeseries.get_range"); let r = c.post(&url).basic_auth(k, Some("")).form(&f).send().map_err(|x| x.without_url().to_string())?; let st = r.status().as_u16(); log(s, &url, st, r.content_length().unwrap_or(0) as i64, None)?;
    if st != 200 && st != 206 { return Err(why(st, &r.text().unwrap_or_default())); } Ok(r)
}
/// Sums trades into minute and price while they arrive. B is an aggressive buyer, A an aggressive seller, N unknown and split.
fn cells(r: impl Read) -> R<(Vec<[f64; 4]>, u64)> {
    let mut l = BufReader::with_capacity(1 << 16, r).lines(); let head = match l.next() { Some(h) => h.map_err(e)?, None => return Ok((vec![], 0)) }; let h: Vec<&str> = head.split(',').collect(); let at = |n: &str| h.iter().position(|x| *x == n).ok_or_else(|| format!("The answer has no column {n}"));
    let (t, p, q, d) = (at("ts_event")?, at("price")?, at("size")?, at("side")?); let mut m: BTreeMap<(i64, i64), (f64, f64)> = BTreeMap::new(); let mut n = 0;
    for x in l { let x = x.map_err(e)?; let v: Vec<&str> = x.split(',').collect(); let (Some(a), Some(b), Some(c), Some(g)) = (v.get(t), v.get(p), v.get(q), v.get(d)) else { continue }; let (Ok(a), Ok(b), Ok(c)) = (a.parse::<i64>(), b.parse::<f64>(), c.parse::<f64>()) else { continue };
        let z = m.entry((a / 60_000_000_000 * 60_000, (b * 10_000.0).round() as i64)).or_default(); match *g { "B" => z.1 += c, "A" => z.0 += c, _ => { z.0 += c / 2.0; z.1 += c / 2.0; } } n += 1; }
    Ok((m.into_iter().map(|((a, b), (x, y))| [a as f64, b as f64 / 10_000.0, x, y]).collect(), n))
}
/// One sample of the book: [[price, size] for bids], [[price, size] for asks], best first.
fn levels(t: &str) -> Option<(Vec<[f64; 2]>, Vec<[f64; 2]>)> {
    let mut l = t.lines(); let h: Vec<&str> = l.next()?.split(',').collect(); let v: Vec<&str> = l.next()?.split(',').collect(); let get = |n: String| h.iter().position(|x| *x == n).and_then(|i| v.get(i)).and_then(|x| x.parse::<f64>().ok());
    let side = |s: &str| (0..10).filter_map(|i| match (get(format!("{s}_px_{i:02}")), get(format!("{s}_sz_{i:02}"))) { (Some(p), Some(z)) if p > 0.0 && z > 0.0 => Some([p, z]), _ => None }).collect::<Vec<_>>(); let (b, a) = (side("bid"), side("ask")); if b.is_empty() || a.is_empty() { None } else { Some((b, a)) }
}
#[tauri::command(async)]
pub fn cme_trades(s: State<App>, symbol: String, from: i64, to: i64) -> R<Value> {
    online(&s)?; if !is_future(&symbol) || from <= 0 || to <= from || to - from > 6 * 3_600_000 { return Err("Request not allowed".into()); }
    let k = key("databento", "Databento")?; let c = client(240)?; let f = order("trades", &symbol, from, to, None); let usd = price(&s, &c, &k, &f)?; reserve(&s, usd, &format!("Trades {symbol}"))?;
    let (l, n) = cells(load(&s, &c, &k, &f)?)?; Ok(json!({"cells": l, "prints": n, "usd": usd}))
}
#[tauri::command(async)]
pub fn cme_book(s: State<App>, symbol: String, times: Vec<i64>) -> R<Value> {
    online(&s)?; if !is_future(&symbol) || times.is_empty() || times.len() > 120 || times.iter().any(|t| *t <= 0) { return Err("Request not allowed".into()); }
    let k = key("databento", "Databento")?; let c = client(30)?; let at = |t: i64| order("mbp-10", &symbol, t, t + 60_000, Some(1)); let usd = price(&s, &c, &k, &at(times[0]))? * times.len() as f64; reserve(&s, usd, &format!("Order book {symbol}"))?;
    let mut out = vec![]; for t in times { let b = load(&s, &c, &k, &at(t))?.text().map_err(e)?; if let Some((b, a)) = levels(&b) { out.push(json!([t, b, a])); } } Ok(json!({"book": out, "usd": usd}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn only_known_symbols_and_times() {
        let (a, b) = ("2026-12-22T14:30:00Z", "2026-12-22T21:00:00Z"); assert!(alpaca_url("options", "QQQ261222C00600000,QQQ261222P00600000", a, b).unwrap().starts_with("https://data.alpaca.markets/v1beta1/options/bars?")); assert!(alpaca_url("stock", "", a, b).unwrap().contains("symbols=QQQ&"));
        for x in ["AAPL261222C0060000", "QQQ261222X00600000", "QQQ261222C0060000&", ""] { assert!(alpaca_url("options", x, a, b).is_none()); } assert!(alpaca_url("options", "QQQ261222C00600000", "2026-12-22", b).is_none()); assert!(!is_page("a&b=c"));
        for x in ["MNQH7", "NQZ6", "ESH7"] { assert!(is_future(x)); } for x in ["MNQH27", "ALL_SYMBOLS", "NQ", "XXH7", "NQA7"] { assert!(!is_future(x), "{x}"); }
    }
    #[test] fn never_beyond_the_free_credit() { let at = 1_800_000_000_000; let ok = at - 86_400_000; assert!(allowed(99.0, 0.5, 100.0, ok, at).is_ok()); assert!(allowed(99.8, 0.5, 100.0, ok, at).is_err()); assert!(allowed(119.9, 0.5, 9999.0, ok, at).is_err()); assert!(allowed(0.0, 0.1, 100.0, at - 171 * 86_400_000, at).is_err()); assert!(allowed(0.0, 0.1, 100.0, 0, at).is_err()); assert!(allowed(0.0, f64::NAN, 100.0, ok, at).is_err()); }
    #[test] fn sums_trades_by_aggressor() { let t = "ts_recv,ts_event,rtype,publisher_id,instrument_id,action,side,depth,price,size,flags,ts_in_delta,sequence\n1,1800000001000000000,0,1,1,T,B,0,25000.25,3,0,0,1\n1,1800000002000000000,0,1,1,T,A,0,25000.25,2,0,0,1\n1,1800000003000000000,0,1,1,T,N,0,25000.50,4,0,0,1\n"; let (c, n) = cells(t.as_bytes()).unwrap(); assert_eq!(n, 3); assert_eq!(c, vec![[1800000000000.0, 25000.25, 2.0, 3.0], [1800000000000.0, 25000.5, 2.0, 2.0]]); assert!(cells("a,b\n1,2\n".as_bytes()).is_err()); }
    #[test] fn reads_one_book() { let (b, a) = levels("ts_event,bid_px_00,ask_px_00,bid_sz_00,ask_sz_00,bid_px_01,ask_px_01,bid_sz_01,ask_sz_01\n1,100.25,100.5,7,9,100,,4,0\n").unwrap(); assert_eq!(b, vec![[100.25, 7.0], [100.0, 4.0]]); assert_eq!(a, vec![[100.5, 9.0]]); assert!(levels("x\n").is_none()); }
}
