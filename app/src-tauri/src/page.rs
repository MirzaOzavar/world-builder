//! Reads the description of a creature from a page whose link the user gave. The page
//! opens in a small window of its own, like in a browser, because many sites draw what
//! they show only there. What it says is taken from that window, which then closes. Only
//! that one page is read, and only when the user asks for it.

use crate::{Answer, App};
use serde::{Deserialize, Serialize};
use std::net::ToSocketAddrs;
use std::sync::mpsc::{self, RecvTimeoutError};
use std::time::{Duration, Instant};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, State, Url, WebviewUrl, WebviewWindowBuilder};

/// The window of the page. It may call none of this application's commands.
pub const WINDOW: &str = "page";
/// Long enough to answer a question about cookies.
const PATIENCE: Duration = Duration::from_secs(45);
/// Some sites first make sure that a person is there. Only the user can answer that.
const PATIENCE_WHEN_ASKED: Duration = Duration::from_secs(180);
const BETWEEN: Duration = Duration::from_millis(400);
/// A description is never longer than this.
const LONGEST: usize = 60_000;
/// What the reader says while the site asks the user something.
const ASKED: &str = "\"asked\"";
const READER: &str = include_str!("page.js");

/// What a page says.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub struct Page {
    /// What stands above it, for pages that keep the name apart.
    heading: String,
    text: String,
}

/// Opens the page and waits for a description in it. The errors are words that the
/// window knows: `address`, `unreachable`, `nothing` and `closed`.
#[tauri::command(async)]
pub fn read_page(app: State<App>, handle: AppHandle, address: String) -> Answer<Page> {
    let testing = app.self_test.is_some();
    let address = allowed(&address, testing).ok_or("address")?;
    if !reachable(&address) {
        return Err("unreachable".into());
    }
    if let Some(open) = handle.get_webview_window(WINDOW) {
        let _ = open.destroy();
        return Err("closed".into());
    }
    let host = address.host_str().unwrap_or_default().to_string();
    let window = WebviewWindowBuilder::new(&handle, WINDOW, WebviewUrl::External(address))
        .title(host)
        .inner_size(900.0, 700.0)
        .incognito(true)
        .on_navigation(move |to| to.scheme() == "about" || allowed(to.as_str(), testing).is_some())
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_download(|_, _| false)
        .build()
        .map_err(|e| e.to_string())?;
    let found = wait(&handle, |tell| {
        window
            .eval_with_callback(READER, move |said| {
                let _ = tell.send(said);
            })
            .is_ok()
    });
    let _ = window.destroy();
    found
}

/// Closes the page that is being read, if there is one.
#[tauri::command(async)]
pub fn stop_reading_page(handle: AppHandle) {
    if let Some(open) = handle.get_webview_window(WINDOW) {
        let _ = open.destroy();
    }
}

/// Asks the page again and again, until it says the same twice: then it is complete.
fn wait(handle: &AppHandle, ask: impl Fn(mpsc::Sender<String>) -> bool) -> Answer<Page> {
    let begin = Instant::now();
    let mut end = begin + PATIENCE;
    let mut before = None;
    while Instant::now() < end {
        std::thread::sleep(BETWEEN);
        if handle.get_webview_window(WINDOW).is_none() {
            return Err("closed".into());
        }
        let (tell, said) = mpsc::channel();
        if !ask(tell) {
            continue;
        }
        let page = match said.recv_timeout(Duration::from_secs(3)) {
            Ok(said) if said == ASKED => {
                end = (Instant::now() + PATIENCE).min(begin + PATIENCE_WHEN_ASKED);
                None
            }
            Ok(said) => understood(&said),
            Err(RecvTimeoutError::Timeout | RecvTimeoutError::Disconnected) => None,
        };
        if page.is_some() && page == before {
            return page.ok_or_else(|| "nothing".into());
        }
        before = page;
    }
    Err("nothing".into())
}

fn understood(said: &str) -> Option<Page> {
    let page: Option<Page> = serde_json::from_str(said).ok()?;
    page.filter(|p| !p.text.trim().is_empty() && p.text.len() <= LONGEST)
}

/// Only pages of the web, over a connection that nobody else reads. The self-test has a
/// page on this computer.
fn allowed(address: &str, testing: bool) -> Option<Url> {
    let address = Url::parse(address.trim()).ok()?;
    let own = testing && address.host_str() == Some("127.0.0.1");
    let fits = match address.scheme() {
        "https" => address.domain().is_some_and(|d| d.contains('.')),
        "http" => own,
        _ => false,
    };
    (fits && address.username().is_empty()).then_some(address)
}

fn reachable(address: &Url) -> bool {
    let host = address.host_str().unwrap_or_default();
    let port = address.port_or_known_default().unwrap_or(443);
    (host, port)
        .to_socket_addrs()
        .is_ok_and(|mut found| found.next().is_some())
}

/// Shows a page on this computer once, for the self-test, and gives its address.
#[tauri::command(async)]
pub fn page_for_test(app: State<App>, html: String) -> Answer<String> {
    use std::io::{Read, Write};
    if app.self_test.is_none() {
        return Err("only for the self-test".into());
    }
    let listener = std::net::TcpListener::bind(("127.0.0.1", 0)).map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    std::thread::spawn(move || {
        // The system may ask for more than the page, such as its sign.
        for mut asked in listener.incoming().flatten().take(6) {
            let _ = asked.set_read_timeout(Some(Duration::from_secs(2)));
            let _ = asked.read(&mut [0; 4096]);
            let _ = write!(
                asked,
                "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{html}",
                html.len()
            );
        }
    });
    Ok(format!("http://127.0.0.1:{port}/"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_pages_of_the_web_are_opened() {
        for good in [
            "https://example.org/monsters/wight",
            " https://example.org/a.html#wight_x ",
        ] {
            assert!(allowed(good, false).is_some(), "{good}");
        }
        for bad in [
            "http://example.org/",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "https://localhost/",
            "https://192.168.1.1/",
            "https://me@example.org/",
            "http://127.0.0.1:80/",
            "wight",
        ] {
            assert!(allowed(bad, false).is_none(), "{bad}");
        }
        assert!(allowed("http://127.0.0.1:80/", true).is_some());
        assert!(allowed("http://example.org/", true).is_none());
    }

    #[test]
    fn an_answer_without_a_description_is_none() {
        assert_eq!(understood("null"), None);
        assert_eq!(understood(""), None);
        assert_eq!(understood(r#"{"heading":"Wight","text":" "}"#), None);
        let page = understood(r#"{"heading":"Wight","text":"AC 14"}"#).unwrap();
        assert_eq!(
            (page.heading.as_str(), page.text.as_str()),
            ("Wight", "AC 14")
        );
    }
}
