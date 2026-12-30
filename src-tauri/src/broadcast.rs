use super::{e, setting_on, with_db, App, State, R};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::time::{Duration, Instant};

fn live_id(page: &str) -> Option<&str> {
    let id = page.split_once(r#"<link rel="canonical" href="https://www.youtube.com/watch?v="#)?.1.split('"').next()?;
    (id.len() == 11 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        && page.contains(r#""isLiveNow":true"#) && page.contains(r#""playableInEmbed":true"#)).then_some(id)
}

// Give WebKit an HTTP referrer. Serve one immutable document, no file access or IPC.
fn player() -> R<String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(e)?;
    listener.set_nonblocking(true).map_err(e)?;
    let address = listener.local_addr().map_err(e)?;
    std::thread::spawn(move || {
        let start = Instant::now();
        while start.elapsed() < Duration::from_secs(10) {
            let Ok((mut stream, _)) = listener.accept() else {
                std::thread::sleep(Duration::from_millis(25));
                continue;
            };
            let _ = stream.set_read_timeout(Some(Duration::from_secs(1)));
            let _ = stream.set_write_timeout(Some(Duration::from_secs(1)));
            let mut headers = BufReader::new((&stream).take(8192)).lines();
            if headers.next().and_then(Result::ok).as_deref() != Some("GET /broadcast.html HTTP/1.1") { continue; }
            let mut host = false;
            for line in headers.map_while(Result::ok) {
                if line.is_empty() { break; }
                host |= line.eq_ignore_ascii_case(&format!("Host: {address}"));
            }
            if !host { continue; }
            let body = include_str!("../../public/broadcast.html");
            let _ = write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{}", body.len(), body);
            break;
        }
    });
    Ok(format!("http://{address}/broadcast.html"))
}

#[cfg(not(feature = "floor-check"))]
#[tauri::command(async)]
pub fn broadcast(s: State<App>, channel: String) -> R<String> {
    if !with_db(&s, |db, _| Ok(setting_on(db, "network")))? { return Err("Offline".into()); }
    resolve(&channel)
}

pub(crate) fn resolve(channel: &str) -> R<String> {
    if !["markets","YahooFinance","CNBC","SchwabNetwork","NBCNews","ABCNews","LiveNOWFOX","SkyNews","DWNews","aljazeeraenglish","PatrickWieland","BDHTrading","NinjaTrader","RipsTrades"].contains(&channel) {
        return Err("Unknown channel".into());
    }
    let client = reqwest::blocking::Client::builder().timeout(Duration::from_secs(12))
        .redirect(reqwest::redirect::Policy::custom(|a| if a.previous().len()<3 && a.url().as_str().starts_with("https://www.youtube.com/") { a.follow() } else { a.stop() }))
        .build().map_err(e)?;
    let mut page = String::new();
    client.get(format!("https://www.youtube.com/@{channel}/live")).send().map_err(e)?
        .error_for_status().map_err(e)?.take(6_000_000).read_to_string(&mut page).map_err(e)?;
    let id = live_id(&page).ok_or("No live broadcast")?;
    Ok(format!("{}#{id}", player()?))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_embeddable_live_video() {
        let page = r#"<link rel="canonical" href="https://www.youtube.com/watch?v=abc_DEF-123"> "isLiveNow":true,"playableInEmbed":true"#;
        assert_eq!(live_id(page), Some("abc_DEF-123"));
        for key in ["isLiveNow","playableInEmbed","abc"] { assert!(live_id(&page.replace(key,"!")).is_none()); }
    }
    #[test]
    #[ignore = "requests the public live pages on YouTube"]
    fn check_finance_channels() {
        for channel in ["markets", "YahooFinance"] {
            println!("{channel}: {}", resolve(channel).unwrap());
        }
    }
    #[test]
    fn serves_static_player() {
        let body = reqwest::blocking::get(player().unwrap()).unwrap().text().unwrap();
        assert_eq!(body, include_str!("../../public/broadcast.html"));
    }
}
