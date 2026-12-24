//! Against a small server that answers the way Google documents it. It also
//! plays the browser.

use super::*;
use std::collections::VecDeque;
use std::io::{BufRead, BufReader};

struct Server {
    base: String,
    /// What it answers next, and what it was asked.
    answers: Arc<Mutex<VecDeque<(u16, String)>>>,
    asked: Arc<Mutex<Vec<(String, String)>>>,
}

fn server() -> Server {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let server = Server {
        base: format!("http://{}", listener.local_addr().unwrap()),
        answers: Arc::default(),
        asked: Arc::default(),
    };
    let (answers, asked) = (server.answers.clone(), server.asked.clone());
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let mut stream = stream.unwrap();
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut head = String::new();
            while !head.ends_with("\r\n\r\n") {
                if reader.read_line(&mut head).unwrap() == 0 {
                    break;
                }
            }
            let length = head.lines().find_map(|l| {
                let (key, value) = l.split_once(": ")?;
                (key.eq_ignore_ascii_case("content-length")).then(|| value.parse().unwrap())
            });
            let mut body = vec![0; length.unwrap_or(0)];
            reader.read_exact(&mut body).unwrap();
            let body = String::from_utf8_lossy(&body).into_owned();
            asked.lock().unwrap().push((head, body));
            let (status, text) = answers.lock().unwrap().pop_front().unwrap();
            write!(
                stream,
                "HTTP/1.1 {status} Any\r\nDate: Fri, 01 Jan 2027 12:00:00 GMT\r\n\
                 Content-Length: {}\r\nConnection: close\r\n\r\n{text}",
                text.len()
            )
            .unwrap();
        }
    });
    server
}

impl Server {
    fn will_answer(&self, status: u16, text: &str) {
        let mut answers = self.answers.lock().unwrap();
        answers.push_back((status, text.into()));
    }

    fn fields(&self, n: usize) -> String {
        self.asked.lock().unwrap()[n].1.clone()
    }

    fn google(&self, file: &std::path::Path) -> Arc<Google> {
        let addresses = Addresses {
            sign_in: format!("{}/sign-in", self.base),
            token: format!("{}/token", self.base),
            about: format!("{}/about", self.base),
        };
        Arc::new(Google::new(addresses, Vault::File(file.into())))
    }
}

const FILE: &str = r#"{"installed":{"client_id":"the-client","project_id":"p",
    "client_secret":"the secret","redirect_uris":["http://localhost"]}}"#;
const TOKENS: &str = r#"{"access_token":"access-1","expires_in":3599,"refresh_token":"lasting",
    "scope":"https://www.googleapis.com/auth/drive.file","token_type":"Bearer"}"#;
const ABOUT: &str = r#"{"user":{"emailAddress":"someone@example.com"}}"#;

fn parameter(address: &str, name: &str) -> String {
    let query = address.split_once('?').unwrap().1;
    let found = query.split('&').find_map(|p| {
        let (key, value) = p.split_once('=')?;
        (key == name).then(|| decoded(value))
    });
    found.unwrap_or_else(|| panic!("no {name} in {address}"))
}

/// A browser in which the user agrees, after it has asked for an icon and
/// somebody else has tried a made-up answer.
fn agree(address: &str) -> Result<(), String> {
    let address = address.to_string();
    std::thread::spawn(move || {
        let back = parameter(&address, "redirect_uri");
        let place = back.strip_prefix("http://").unwrap().to_string();
        let state = parameter(&address, "state");
        for path in [
            "/favicon.ico".to_string(),
            "/?state=wrong&code=stolen".to_string(),
            format!("/?state={state}&code=4%2Fcode&scope=x"),
        ] {
            let mut stream = TcpStream::connect(&place).unwrap();
            write!(stream, "GET {path} HTTP/1.1\r\nHost: {place}\r\n\r\n").unwrap();
            let _ = stream.read_to_string(&mut String::new());
        }
    });
    Ok(())
}

#[test]
fn signing_in_keeps_the_sign_in_for_the_next_start() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("kept");
    let server = server();
    let google = server.google(&file);
    assert!(!google.account().registered);
    google.register(FILE).unwrap();
    server.will_answer(200, TOKENS);
    server.will_answer(200, ABOUT);
    let opened = Mutex::new(String::new());
    let browser = |address: &str| {
        *opened.lock().unwrap() = address.into();
        agree(address)
    };
    google.sign_in(browser).unwrap();
    let account = google.account();
    assert!(account.signed_in);
    assert_eq!(account.name, "someone@example.com");

    let address = opened.into_inner().unwrap();
    assert_eq!(parameter(&address, "client_id"), "the-client");
    assert_eq!(parameter(&address, "scope"), SCOPE);
    let sent = format!("?{}", server.fields(0));
    assert_eq!(parameter(&sent, "code"), "4/code");
    assert_eq!(parameter(&sent, "client_secret"), "the secret");
    assert_eq!(
        parameter(&sent, "redirect_uri"),
        parameter(&address, "redirect_uri")
    );
    let proof = parameter(&sent, "code_verifier");
    let challenge = BASE64_URL_SAFE_NO_PAD.encode(Sha256::digest(proof.as_bytes()));
    assert_eq!(parameter(&address, "code_challenge"), challenge);
    assert!((43..=128).contains(&proof.len()));

    // The access to new versions is kept beside it, and stays without Google.
    google.keep_update_token(Some("read-only".into())).unwrap();
    assert!(google.account().signed_in);
    let other = server.google(&dir.path().join("other"));
    other.keep_update_token(Some("read-only".into())).unwrap();
    other.register(FILE).unwrap();
    other.sign_out().unwrap();
    assert_eq!(other.update_token().as_deref(), Some("read-only"));

    // The next start: a token is fetched once and used until it is refused.
    let again = Link(server.google(&file));
    assert!(again.0.account().signed_in);
    server.will_answer(200, r#"{"access_token":"access-2","expires_in":3599}"#);
    assert_eq!(again.access_token(false).unwrap(), "access-2");
    assert_eq!(again.access_token(false).unwrap(), "access-2");
    server.will_answer(200, r#"{"access_token":"access-3","expires_in":3599}"#);
    assert_eq!(again.access_token(true).unwrap(), "access-3");
    let sent = format!("?{}", server.fields(2));
    assert_eq!(parameter(&sent, "refresh_token"), "lasting");
}

#[test]
fn a_sign_in_that_does_not_work_says_why() {
    let dir = tempfile::tempdir().unwrap();
    let server = server();
    let google = server.google(&dir.path().join("kept"));
    let wrong = google.register(r#"{"web":{"client_id":"x"}}"#).unwrap_err();
    assert!(wrong.contains("Desktop app"));
    google.register(FILE).unwrap();

    // The user leaves the box for Google Drive empty.
    server.will_answer(200, &TOKENS.replace("drive.file", "other"));
    let why = google.sign_in(agree).unwrap_err();
    assert!(why.contains("not allowed"), "{why}");
    // The user says no.
    let refuse = |address: &str| {
        let back = parameter(address, "redirect_uri");
        let place = back.strip_prefix("http://").unwrap();
        let state = parameter(address, "state");
        let mut stream = TcpStream::connect(place).unwrap();
        write!(
            stream,
            "GET /?error=access_denied&state={state} HTTP/1.1\r\n\r\n"
        )
        .unwrap();
        Ok(())
    };
    assert!(google.sign_in(refuse).unwrap_err().contains("not allowed"));
    // The file is an old one.
    server.will_answer(401, r#"{"error":"invalid_client","error_description":"x"}"#);
    assert!(google.sign_in(agree).unwrap_err().contains("newest"));
    // The user gives up.
    let cancel = |_: &str| {
        google.cancel();
        Ok(())
    };
    assert!(google.sign_in(cancel).unwrap_err().contains("cancelled"));
    assert!(!google.account().signed_in);
}

#[test]
fn a_lost_permission_is_told_apart_from_a_lost_connection() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("kept");
    let kept = r#"{"client_id":"c","client_secret":"s","refresh_token":"r","account":""}"#;
    std::fs::write(&file, kept).unwrap();
    let server = server();
    let link = Link(server.google(&file));
    server.will_answer(400, r#"{"error":"invalid_grant"}"#);
    assert!(matches!(link.access_token(false), Err(Error::SignIn)));
    server.will_answer(503, "");
    assert!(matches!(link.access_token(false), Err(Error::Offline(_))));
    // Even then it stays, in case Google was wrong.
    assert!(link.0.account().signed_in);

    let closed = TcpListener::bind("127.0.0.1:0").unwrap();
    let nobody = format!("http://{}/", closed.local_addr().unwrap());
    drop(closed);
    let request = Request {
        method: "GET",
        url: nobody,
        headers: vec![],
        body: vec![],
    };
    assert!(matches!(link.send(&request), Err(Error::Offline(_))));

    link.0.sign_out().unwrap();
    assert!(matches!(link.access_token(false), Err(Error::SignIn)));
    assert!(link.0.account().registered);
}

#[test]
fn requests_arrive_as_they_are() {
    let dir = tempfile::tempdir().unwrap();
    let server = server();
    let link = Link(server.google(&dir.path().join("kept")));
    for method in ["GET", "POST", "PATCH", "PUT", "DELETE"] {
        server.will_answer(if method == "DELETE" { 404 } else { 200 }, "answer");
        let response = link
            .send(&Request {
                method,
                url: format!("{}/files?q=a%27b%20c", server.base),
                headers: vec![("Authorization", "Bearer t".into())],
                body: b"content".to_vec(),
            })
            .unwrap();
        assert_eq!(response.body, b"answer");
        assert_eq!(response.status, if method == "DELETE" { 404 } else { 200 });
        assert!(response.headers.iter().any(|(k, _)| k == "date"));
        let (head, body) = server.asked.lock().unwrap().pop().unwrap();
        assert!(head.starts_with(&format!("{method} /files?q=a%27b%20c HTTP/1.1")));
        assert!(head.to_lowercase().contains("authorization: bearer t"));
        let has_body = !matches!(method, "GET" | "DELETE");
        assert_eq!(body, if has_body { "content" } else { "" });
    }
}

/// Linux is only used for checking and has no such store there.
#[cfg(any(windows, target_os = "macos"))]
#[test]
fn the_password_store_of_the_computer_keeps_the_sign_in() {
    let long = "x".repeat(900);
    Vault::System.write(&long).unwrap();
    assert_eq!(Vault::System.read().unwrap().as_ref(), Some(&long));
    Vault::entry().unwrap().delete_credential().unwrap();
    assert_eq!(Vault::System.read().unwrap(), None);
}

/// Needs the internet: whether a safe connection to Google comes about on this
/// system. Without a sign-in Google refuses, and says so.
#[test]
#[ignore = "needs the internet"]
fn google_answers() {
    let dir = tempfile::tempdir().unwrap();
    let google = Google::new(Addresses::default(), Vault::File(dir.path().join("kept")));
    let answer = google.send(&Request {
        method: "GET",
        url: "https://www.googleapis.com/drive/v3/about?fields=kind".into(),
        headers: vec![],
        body: vec![],
    });
    let answer = answer.unwrap();
    assert!(matches!(answer.status, 401 | 403), "{}", answer.status);
    assert!(answer.headers.iter().any(|(k, _)| k == "date"));
    let made_up = google.ask_for_token(&[
        ("grant_type", "refresh_token"),
        ("refresh_token", "made-up"),
        ("client_id", "made-up"),
        ("client_secret", "made-up"),
    ]);
    assert!(
        matches!(made_up, Err(Error::Refused { status: 401, .. })),
        "{made_up:?}"
    );
}
