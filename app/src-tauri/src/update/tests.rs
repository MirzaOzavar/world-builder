//! Against a small server in place of GitHub.

use super::*;
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};

type Answers = Arc<Mutex<Vec<(&'static str, u16, String)>>>;

struct Server {
    base: String,
    answers: Answers,
    /// The heads of the requests.
    asked: Arc<Mutex<Vec<String>>>,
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
            let path = head.split(' ').nth(1).unwrap_or_default().to_string();
            asked.lock().unwrap().push(head);
            let answers = answers.lock().unwrap();
            let (status, text) = answers
                .iter()
                .find(|(ending, ..)| path.ends_with(ending))
                .map_or((404, ""), |(_, status, text)| (*status, text));
            let to = if status == 302 { text } else { "" };
            write!(
                stream,
                "HTTP/1.1 {status} Any\r\nLocation: {to}\r\nContent-Length: {}\r\n\
                 Connection: close\r\n\r\n{text}",
                text.len()
            )
            .unwrap();
        }
    });
    server
}

impl Server {
    fn will_answer(&self, ending: &'static str, status: u16, text: impl Into<String>) {
        let mut answers = self.answers.lock().unwrap();
        answers.retain(|(e, ..)| *e != ending);
        answers.insert(0, (ending, status, text.into()));
    }

    fn release(&self, version: &str, content: &str, checksum: &str) {
        let asset = |name: &str| {
            format!(
                r#"{{"name":"{name}","url":"{}/file","size":{},"digest":"sha256:{checksum}"}}"#,
                self.base,
                content.len()
            )
        };
        self.will_answer("/file", 200, content);
        self.will_answer(
            "/releases/latest",
            200,
            format!(
                r#"{{"tag_name":"v{version}","assets":[{},{},{}]}}"#,
                asset("World.Builder_x64-setup.exe"),
                asset("World.Builder.app.tar.gz"),
                asset("World.Builder_aarch64.dmg")
            ),
        );
    }
}

fn checksum(text: &str) -> String {
    let sum = Sha256::digest(text.as_bytes());
    sum.iter().map(|b| format!("{b:02x}")).collect()
}

#[test]
fn versions_are_compared_as_numbers() {
    assert!(is_newer("0.10.0", "0.9.3"));
    assert!(is_newer("1.0.0", "0.10.0"));
    assert!(!is_newer("0.9.3", "0.9.3"));
    assert!(!is_newer("0.9.2", "0.9.3"));
    assert!(!is_newer("newest", "0.9.3"));
}

#[test]
fn a_newer_version_is_found_and_the_token_is_needed() {
    let dir = tempfile::tempdir().unwrap();
    let server = server();
    let updates = Updates::new(server.base.clone(), dir.path());
    assert_eq!(updates.check(None, "0.5.0"), Check::NoAccess);
    // The token does not open the repository.
    assert_eq!(updates.check(Some("t"), "0.5.0"), Check::AccessRefused);
    // It does, but nothing is released.
    server.will_answer("/world-builder", 200, "{}");
    assert_eq!(updates.check(Some("t"), "0.5.0"), Check::Current);

    server.release("0.6.0", "new", &checksum("new"));
    assert_eq!(
        updates.check(Some("t"), "0.5.0"),
        Check::Found("0.6.0".into())
    );
    assert_eq!(updates.check(Some("t"), "0.6.0"), Check::Current);
    assert_eq!(updates.check(Some("t"), "0.7.0"), Check::Current);
    let asked = server.asked.lock().unwrap();
    assert!(asked[0].to_lowercase().contains("authorization: bearer t"));
    drop(asked);

    // The user deleted the token on GitHub.
    server.will_answer("/releases/latest", 401, "{}");
    assert_eq!(updates.check(Some("t"), "0.5.0"), Check::AccessRefused);
    server.will_answer("/releases/latest", 503, "busy");
    assert!(matches!(
        updates.check(Some("t"), "0.5.0"),
        Check::Offline(_)
    ));
    let nobody = Updates::new("http://127.0.0.1:9".into(), dir.path());
    assert!(matches!(
        nobody.check(Some("t"), "0.5.0"),
        Check::Offline(_)
    ));
}

#[test]
fn a_download_is_used_only_when_whole() {
    let dir = tempfile::tempdir().unwrap();
    let server = server();
    let updates = Updates::new(server.base.clone(), dir.path());
    let get = || {
        let release = updates.latest("t").ok().flatten().unwrap();
        let asset = release.for_this_system().unwrap();
        updates.download(asset, "t", |_| ())
    };
    server.release("0.6.0", "the new version", &checksum("the new version"));
    assert_eq!(get().unwrap(), b"the new version");
    server.release("0.6.0", "the new versio", &checksum("the new version"));
    assert!(get().unwrap_err().contains("damaged"));
    server.release("0.6.0", "x", "");
    assert!(get().is_err());
}

#[test]
fn the_token_stays_with_github() {
    let dir = tempfile::tempdir().unwrap();
    let (server, storage) = (server(), server());
    let updates = Updates::new(server.base.clone(), dir.path());
    server.release("0.6.0", "new", &checksum("new"));
    storage.will_answer("/stored", 200, "new");
    // Another host, as GitHub does it.
    let elsewhere = storage.base.replace("127.0.0.1", "localhost");
    server.will_answer("/file", 302, format!("{elsewhere}/stored"));
    let release = updates.latest("t").ok().flatten().unwrap();
    let asset = release.for_this_system().unwrap();
    assert_eq!(updates.download(asset, "t", |_| ()).unwrap(), b"new");
    let asked = storage.asked.lock().unwrap();
    assert!(!asked[0].to_lowercase().contains("authorization"));
}

#[test]
fn a_version_that_did_not_arrive_is_not_tried_for_ever() {
    let dir = tempfile::tempdir().unwrap();
    let server = server();
    let updates = Updates::new(server.base.clone(), dir.path());
    server.release("0.6.0", "new", &checksum("new"));
    std::fs::write(&updates.tried, "0.6.0").unwrap();
    let failed = |why: &str| Check::Failed {
        version: "0.6.0".into(),
        why: why.into(),
    };
    assert_eq!(updates.check(Some("t"), "0.5.0"), failed(""));
    // Why it did not work is still known after the next start.
    std::fs::write(&updates.tried, "0.6.0\nIt was not allowed.").unwrap();
    assert_eq!(
        updates.check(Some("t"), "0.5.0"),
        failed("It was not allowed.")
    );
    updates.forget_failure();
    assert_eq!(
        updates.check(Some("t"), "0.5.0"),
        Check::Found("0.6.0".into())
    );
    // A later one is tried again.
    std::fs::write(&updates.tried, "0.6.0").unwrap();
    server.release("0.6.1", "newer", &checksum("newer"));
    assert_eq!(
        updates.check(Some("t"), "0.5.0"),
        Check::Found("0.6.1".into())
    );
}

#[test]
fn the_page_for_the_token_is_filled_in() {
    let page = token_page("Ayşe's MacBook Air 2024");
    assert!(page.contains("contents=read"));
    assert!(
        page.ends_with("name=World+Builder+AyesMacBookAir20"),
        "{page}"
    );
}

#[test]
fn a_program_in_the_window_of_its_installer_cannot_be_replaced() {
    let inside = "World Builder.app/Contents/MacOS/world-builder";
    let place = |dir: &str| can_be_replaced(&Path::new(dir).join(inside));
    assert!(place("/Volumes/World Builder").is_err());
    assert!(place("/private/var/folders/x/T/AppTranslocation/1-2/d").is_err());
    assert!(place("/Applications").is_ok());
    assert!(place("/Users/someone/Applications").is_ok());
}

#[test]
fn the_installer_is_saved_for_the_user_to_open() {
    let dir = tempfile::tempdir().unwrap();
    let server = server();
    let updates = Updates::new(server.base.clone(), dir.path());
    server.release("0.6.0", "installer", &checksum("installer"));
    let path = updates.installer("t", |_| ()).unwrap();
    assert_eq!(std::fs::read(&path).unwrap(), b"installer");
    let ending = if cfg!(windows) { "exe" } else { "dmg" };
    assert_eq!(path.extension().unwrap(), ending);
}
