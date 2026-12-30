//! Read-only MCP server over stdio. Opens the journal without write access and answers only while the user allows it.
use rusqlite::{types::ValueRef, Connection, OpenFlags};
use serde_json::{json, Map, Value};
use std::{io::{BufRead, Write}, path::Path};

const H: i64 = 3_600_000; const DAY: i64 = 24 * H;
fn days(y: i64, m: i64, d: i64) -> i64 { let y = if m <= 2 { y - 1 } else { y }; let era = y.div_euclid(400); let yoe = y - era * 400; let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1; era * 146097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719468 }
fn civil(z: i64) -> (i64, i64, i64) { let z = z + 719468; let era = z.div_euclid(146097); let doe = z - era * 146097; let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365; let doy = doe - (365 * yoe + yoe / 4 - yoe / 100); let mp = (5 * doy + 2) / 153; let m = if mp < 10 { mp + 3 } else { mp - 9 }; (yoe + era * 400 + i64::from(m <= 2), m, doy - (153 * mp + 2) / 5 + 1) }
fn sunday(y: i64, m: i64, n: i64) -> i64 { let f = days(y, m, 1); f + (7 - (f + 4).rem_euclid(7)) % 7 + (n - 1) * 7 }
/// New York offset under the US rule in force since 2007.
fn offset(ts: i64) -> i64 { let y = civil(ts.div_euclid(DAY)).0; if ts >= sunday(y, 3, 2) * DAY + 7 * H && ts < sunday(y, 11, 1) * DAY + 6 * H { -4 * H } else { -5 * H } }
pub fn ny(ts: i64) -> String { let l = ts + offset(ts); let (y, m, d) = civil(l.div_euclid(DAY)); let s = l.rem_euclid(DAY) / 1000; format!("{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}", s / 3600, s / 60 % 60, s % 60) }
/// Reads "YYYY-MM-DD" or "YYYY-MM-DD HH:MM" as New York time.
pub fn parse(s: &str) -> Option<i64> { let n: Vec<i64> = s.split(|c: char| !c.is_ascii_digit()).filter(|x| !x.is_empty()).map(|x| x.parse().ok()).collect::<Option<_>>()?; if n.len() < 3 || !(1..=12).contains(&n[1]) || !(1..=31).contains(&n[2]) { return None; } let w = days(n[0], n[1], n[2]) * DAY + n.get(3).unwrap_or(&0) * H + n.get(4).unwrap_or(&0) * 60_000; let a = w - offset(w + 5 * H); Some(a) }

fn rows(db: &Connection, sql: &str, p: &[&dyn rusqlite::ToSql]) -> Result<Vec<Value>, String> {
    let mut st = db.prepare(sql).map_err(|e| e.to_string())?; let names: Vec<String> = st.column_names().iter().map(|s| s.to_string()).collect();
    let mut r = st.query(p).map_err(|e| e.to_string())?; let mut out = vec![];
    while let Some(x) = r.next().map_err(|e| e.to_string())? { let mut m = Map::new(); for (i, n) in names.iter().enumerate() {
        let v = match x.get_ref(i).map_err(|e| e.to_string())? { ValueRef::Null => Value::Null, ValueRef::Integer(v) if n.ends_with("_ny") => json!(ny(v)), ValueRef::Integer(v) => json!(v), ValueRef::Real(v) => json!(v), ValueRef::Text(t) => { let s = String::from_utf8_lossy(t).to_string(); if n.ends_with("_json") { serde_json::from_str(&s).unwrap_or(Value::Null) } else { json!(s) } } ValueRef::Blob(_) => Value::Null };
        m.insert(n.trim_end_matches("_json").to_string(), v); } out.push(Value::Object(m)); }
    Ok(out)
}
const TRADE: &str = "SELECT t.id, t.trading_date, t.contract_id contract, CASE t.direction WHEN 1 THEN 'long' ELSE 'short' END direction, t.status, t.entry_ts entry_time_ny, t.exit_ts exit_time_ny, t.max_qty_u/1e6 contracts, t.avg_entry_u/1e6 avg_entry, t.avg_exit_u/1e6 avg_exit, (t.avg_exit_u-t.avg_entry_u)*t.direction/1e6 points, t.net_u/1e6 net_usd, (t.commission_u+t.fees_u)/1e6 costs_usd, t.stop_u/1e6 stop, t.target_u/1e6 target, t.risk_u/1e6 risk_usd, t.mae_u/1e6 mae_points, t.mfe_u/1e6 mfe_points, s.name strategy, t.focus, t.patience, t.stress, t.confidence, t.plan_followed, (SELECT json_group_array(name) FROM labels WHERE id IN (SELECT value FROM json_each(t.emo_before))) feeling_before_json, (SELECT json_group_array(name) FROM labels WHERE id IN (SELECT value FROM json_each(t.emo_during))) feeling_during_json, (SELECT json_group_array(name) FROM labels WHERE id IN (SELECT value FROM json_each(t.emo_after))) feeling_after_json, (SELECT json_group_array(name) FROM labels WHERE id IN (SELECT value FROM json_each(t.mistakes))) mistakes_json, t.notes, t.lessons FROM trades t LEFT JOIN strategies s ON s.id=t.strategy_id WHERE t.deleted_at IS NULL";
fn tools() -> Value {
    let d = |s: &str| json!({"type": "string", "description": s}); let t = |n: &str, desc: &str, p: Value, req: Value| json!({"name": n, "description": desc, "inputSchema": {"type": "object", "properties": p, "required": req}, "annotations": {"readOnlyHint": true, "destructiveHint": false, "openWorldHint": false}});
    json!([
        t("overview", "Totals of the trading journal, the usual stop and target in points, and which candles are stored. Start here.", json!({}), json!([])),
        t("list_trades", "Trades, newest first, with result, feelings, mistakes and notes. Times are New York time. Null means unknown.", json!({"from": d("First trading date, YYYY-MM-DD"), "to": d("Last trading date, YYYY-MM-DD"), "limit": {"type": "integer", "description": "1 to 500, default 100"}}), json!([])),
        t("get_trade", "One trade with every entry and exit fill and the one-minute candles from 30 minutes before to 30 minutes after it.", json!({"id": d("Trade id from list_trades")}), json!(["id"])),
        t("get_candles", "Stored one-minute candles of one contract, at most 3000.", json!({"contract": d("Contract id from overview, for example MNQH27"), "from": d("New York time, YYYY-MM-DD HH:MM"), "to": d("New York time, YYYY-MM-DD HH:MM")}), json!(["contract", "from", "to"])),
        t("get_journal", "Written journal entries.", json!({"from": d("YYYY-MM-DD"), "to": d("YYYY-MM-DD")}), json!([]))
    ])
}
fn candles(db: &Connection, c: &str, a: i64, z: i64) -> Result<Value, String> { let mut s = String::from("time_ny,open,high,low,close,volume\n"); let mut st = db.prepare("SELECT ts,o,h,l,c,v FROM candles WHERE contract_id=?1 AND ts>=?2 AND ts<=?3 ORDER BY ts LIMIT 3000").map_err(|e| e.to_string())?; let mut r = st.query(rusqlite::params![c, a, z]).map_err(|e| e.to_string())?; let g = |r: &rusqlite::Row, i| r.get::<_, f64>(i).map_err(|e| e.to_string()); while let Some(x) = r.next().map_err(|e| e.to_string())? { s += &format!("{},{},{},{},{},{}\n", &ny(x.get(0).map_err(|e| e.to_string())?)[..16], g(x, 1)?, g(x, 2)?, g(x, 3)?, g(x, 4)?, g(x, 5)?); } Ok(json!(s)) }
pub fn tool(dir: &Path, name: &str, a: &Value) -> Result<Value, String> {
    let db = Connection::open_with_flags(dir.join("mog.sqlite"), OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(|_| "The MOG journal is not available.".to_string())?; let _ = db.busy_timeout(std::time::Duration::from_secs(5)); db.execute_batch("PRAGMA query_only=ON").map_err(|e| e.to_string())?;
    if !crate::setting_on(&db, "mcp") { return Err("Reading is turned off. In MOG open Data Center, Export and ChatGPT, and allow connected AI apps to read the journal.".into()); }
    let s = |k: &str| a[k].as_str().unwrap_or(""); let from = if s("from").is_empty() { "0000" } else { s("from") }; let to = if s("to").is_empty() { "9999" } else { s("to") };
    match name {
        "overview" => { let set = |k: &str, d: f64| db.query_row("SELECT value FROM settings WHERE key=?1", [k], |r| r.get::<_, String>(0)).ok().and_then(|v| v.parse::<f64>().ok()).unwrap_or(d);
            Ok(json!({"time_zone": "All times are New York time", "totals": rows(&db, "SELECT count(*) trades, sum(status='closed') closed, sum(status='closed' AND net_u>0) winners, sum(status='closed' AND net_u<0) losers, sum(net_u)/1e6 net_usd, min(trading_date) first_day, max(trading_date) last_day FROM trades WHERE deleted_at IS NULL", &[])?, "usual_plan_points": {"stop": set("slPts", 20.0), "target": set("tpPts", 60.0), "note": "A goal for NQ and MNQ, not what happened"}, "candles": rows(&db, "SELECT contract_id contract, min(day) first_day, max(day) last_day, sum(bars) one_minute_candles FROM market_data_coverage GROUP BY contract_id", &[])?})) }
        "list_trades" => { let n = a["limit"].as_i64().unwrap_or(100).clamp(1, 500); Ok(json!(rows(&db, &format!("{TRADE} AND t.trading_date>=?1 AND t.trading_date<=?2 ORDER BY t.entry_ts DESC LIMIT ?3"), &[&from, &to, &n])?)) }
        "get_trade" => { let id = s("id"); let t = rows(&db, &format!("{TRADE} AND t.id=?1"), &[&id])?.pop().ok_or("No trade has this id")?; let (c, x, z): (String, i64, Option<i64>) = db.query_row("SELECT contract_id,entry_ts,exit_ts FROM trades WHERE id=?1", [id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).map_err(|e| e.to_string())?;
            Ok(json!({"trade": t, "fills": rows(&db, "SELECT e.ts time_ny, CASE e.side WHEN 1 THEN 'buy' ELSE 'sell' END action, te.qty_u/1e6 contracts, e.price_u/1e6 price FROM trade_executions te JOIN executions e ON e.id=te.execution_id WHERE te.trade_id=?1 ORDER BY e.ts,e.seq", &[&id])?, "candles_csv": candles(&db, &c, x - H / 2, z.unwrap_or(x) + H / 2)?})) }
        "get_candles" => { let (x, z) = (parse(s("from")).ok_or("from must be YYYY-MM-DD HH:MM")?, parse(s("to")).ok_or("to must be YYYY-MM-DD HH:MM")?); candles(&db, s("contract"), x, z) }
        "get_journal" => Ok(json!(rows(&db, "SELECT period, day, pre before_json, post after_json, body_text notes FROM journal_entries WHERE day>=?1 AND day<=?2 ORDER BY day DESC LIMIT 200", &[&from, &to])?)),
        _ => Err("Unknown tool".into()),
    }
}
pub fn answer(dir: &Path, line: &str) -> Option<Value> {
    let Ok(m) = serde_json::from_str::<Value>(line) else { return Some(json!({"jsonrpc": "2.0", "id": null, "error": {"code": -32700, "message": "Parse error"}})) };
    let id = m.get("id")?.clone(); let p = &m["params"];
    let r = match m["method"].as_str().unwrap_or("") {
        "initialize" => json!({"protocolVersion": p["protocolVersion"].as_str().unwrap_or("2025-06-18"), "capabilities": {"tools": {}}, "serverInfo": {"name": "mog-journal", "version": env!("CARGO_PKG_VERSION")}, "instructions": "A private trading journal, read-only. Quote sample sizes, treat null as unknown, and do not give buy or sell advice."}),
        "ping" => json!({}), "tools/list" => json!({"tools": tools()}),
        "tools/call" => match tool(dir, p["name"].as_str().unwrap_or(""), &p["arguments"]) { Ok(v) => json!({"content": [{"type": "text", "text": v.as_str().map(String::from).unwrap_or_else(|| v.to_string())}]}), Err(x) => json!({"content": [{"type": "text", "text": x}], "isError": true}) },
        _ => return Some(json!({"jsonrpc": "2.0", "id": id, "error": {"code": -32601, "message": "Method not found"}})),
    };
    Some(json!({"jsonrpc": "2.0", "id": id, "result": r}))
}
pub fn serve(dir: &Path) { let out = std::io::stdout(); for l in std::io::stdin().lock().lines() { let Ok(l) = l else { break }; if l.trim().is_empty() { continue; } if let Some(v) = answer(dir, &l) { let mut o = out.lock(); if writeln!(o, "{v}").and_then(|_| o.flush()).is_err() { break; } } } }

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn new_york_time_follows_daylight_saving() { assert_eq!(ny(1798033142000), "2026-12-23 08:39:02"); assert_eq!(ny(1773557999000), "2026-03-15 02:59:59"); assert_eq!(ny(1772953199000), "2026-03-08 01:59:59"); assert_eq!(ny(1772953200000), "2026-03-08 03:00:00"); assert_eq!(ny(1793512800000), "2026-11-01 01:00:00"); for t in [1798033140000, 1783000000000 / 60000 * 60000] { assert_eq!(parse(&ny(t)[..16]), Some(t)); } }
    #[test] fn reads_only_when_allowed_and_never_writes() { let d = std::env::temp_dir().join(format!("mog-mcp-{}", crate::now())); std::fs::create_dir_all(&d).unwrap(); let c = crate::open(&d, &d).unwrap(); let call = r#"{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"overview","arguments":{}}}"#; assert_eq!(answer(&d, call).unwrap()["result"]["isError"], true); c.execute("INSERT INTO settings VALUES('mcp','true')", []).unwrap(); let r = answer(&d, call).unwrap(); assert!(r["result"]["isError"].is_null(), "{r}"); for n in ["list_trades", "get_journal"] { let r = answer(&d, &call.replace("overview", n)).unwrap(); assert!(r["result"]["isError"].is_null(), "{r}"); } assert!(answer(&d, r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#).is_none()); }
}
