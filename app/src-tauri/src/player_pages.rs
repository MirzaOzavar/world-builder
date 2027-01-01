//! Shows the page for players on this computer, and nowhere else. A small server answers
//! browsers of this computer only. It gives them the page itself and the encrypted copies
//! that were made for it. The key of a copy stands behind the # of its address, which a
//! browser never sends, so not even this server hears of it.

use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{self, BufRead, BufReader, Cursor, Read, Write};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use uuid::Uuid;

/// Gives a file of the page and what kind it is.
pub type Pages = Box<dyn Fn(&str) -> Option<(Vec<u8>, String)> + Send + Sync>;
/// The longest beginning of a request that is read.
const LONGEST: u64 = 16 * 1024;
/// Nobody may keep a place waiting.
const PATIENCE: Duration = Duration::from_secs(10);

pub struct PlayerPages {
    dir: PathBuf,
    site: Arc<Site>,
    /// Where it answers, once it was asked for.
    port: Mutex<Option<u16>>,
}

struct Site {
    pages: Pages,
    /// The copies by their names in the address.
    copies: Mutex<HashMap<String, Made>>,
}

struct Made {
    player: String,
    file: PathBuf,
}

impl PlayerPages {
    /// Copies lie in `dir`, which holds nothing else. Those of the last time go.
    pub fn new(dir: PathBuf, pages: Pages) -> PlayerPages {
        let _ = fs::remove_dir_all(&dir);
        PlayerPages {
            dir,
            site: Arc::new(Site {
                pages,
                copies: Mutex::default(),
            }),
            port: Mutex::new(None),
        }
    }

    /// Where the page is. A copy that is opened from a file needs nothing more.
    pub fn address(&self) -> io::Result<String> {
        let mut port = self.port.lock().unwrap_or_else(|e| e.into_inner());
        let port = match *port {
            Some(port) => port,
            None => {
                let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))?;
                let new = listener.local_addr()?.port();
                let site = self.site.clone();
                thread::Builder::new()
                    .name("player pages".into())
                    .spawn(move || listen(&listener, &site, new))?;
                *port.insert(new)
            }
        };
        Ok(format!("http://127.0.0.1:{port}/"))
    }

    /// Has `write` make a copy for a player, and gives the address that opens it. The one
    /// before for the same player is gone with that.
    pub fn show<T, E: ToString>(
        &self,
        player: &str,
        write: impl FnOnce(&mut File) -> Result<(T, String), E>,
    ) -> Result<(T, String), String> {
        let said = |e: io::Error| e.to_string();
        let address = self.address().map_err(said)?;
        fs::create_dir_all(&self.dir).map_err(said)?;
        let name = Uuid::new_v4().simple().to_string();
        let path = self.dir.join(&name);
        let mut file = File::create_new(&path).map_err(said)?;
        let (made, key) = write(&mut file).map_err(|e| {
            let _ = fs::remove_file(&path);
            e.to_string()
        })?;
        let mut copies = self.site.copies.lock().unwrap_or_else(|e| e.into_inner());
        copies.retain(|_, old| {
            let stays = old.player != player;
            if !stays {
                let _ = fs::remove_file(&old.file);
            }
            stays
        });
        let address = format!("{address}#{name}.{key}");
        copies.insert(
            name,
            Made {
                player: player.into(),
                file: path,
            },
        );
        Ok((made, address))
    }
}

fn listen(listener: &TcpListener, site: &Arc<Site>, port: u16) {
    for stream in listener.incoming() {
        let Ok(stream) = stream else {
            // Too many at once, for example. Without a rest this would keep a core busy.
            thread::sleep(Duration::from_millis(50));
            continue;
        };
        let site = site.clone();
        // One browser that waits must not stop another.
        let _ = thread::Builder::new().spawn(move || {
            let _ = answer(&stream, &site, port);
        });
    }
}

struct Found {
    kind: String,
    length: u64,
    body: Box<dyn Read>,
}

fn answer(stream: &TcpStream, site: &Site, port: u16) -> io::Result<()> {
    stream.set_read_timeout(Some(PATIENCE))?;
    stream.set_write_timeout(Some(PATIENCE))?;
    let mut lines = BufReader::new(stream.take(LONGEST)).lines();
    let first = lines.next().unwrap_or(Ok(String::new()))?;
    let mut host = None;
    for line in lines {
        let line = line?;
        if line.is_empty() {
            break;
        }
        if let Some((name, value)) = line.split_once(':')
            && name.eq_ignore_ascii_case("host")
        {
            host = Some(value.trim().to_owned());
        }
    }
    // A page of the internet could reach this computer under a name of its own. Then it
    // says that name here.
    if host != Some(format!("127.0.0.1:{port}")) {
        return refuse(stream, "403 Forbidden");
    }
    let mut words = first.split(' ');
    if words.next() != Some("GET") {
        return refuse(stream, "405 Method Not Allowed");
    }
    let path = words.next().unwrap_or_default();
    let path = path.split('?').next().unwrap_or_default();
    let Some(mut found) = find(site, path) else {
        return refuse(stream, "404 Not Found");
    };
    write!(
        &*stream,
        "HTTP/1.1 200 OK\r\nContent-Type: {}\r\nContent-Length: {}\r\n{HEADERS}\r\n",
        found.kind, found.length
    )?;
    io::copy(&mut found.body, &mut &*stream)?;
    Ok(())
}

/// Other pages can neither read this nor show it inside of them, and nothing stays in the
/// browser. What the page itself may do stands in it.
const HEADERS: &str = "Connection: close\r\n\
    Cache-Control: no-store\r\n\
    X-Content-Type-Options: nosniff\r\n\
    X-Frame-Options: DENY\r\n\
    Cross-Origin-Resource-Policy: same-origin\r\n\
    Referrer-Policy: no-referrer\r\n";

fn refuse(mut stream: &TcpStream, why: &str) -> io::Result<()> {
    write!(
        stream,
        "HTTP/1.1 {why}\r\nContent-Length: 0\r\n{HEADERS}\r\n"
    )
}

fn find(site: &Site, path: &str) -> Option<Found> {
    if let Some(name) = path.strip_prefix("/copy/") {
        // Only a name that is known leads to a file.
        let copies = site.copies.lock().unwrap_or_else(|e| e.into_inner());
        let file = File::open(&copies.get(name)?.file).ok()?;
        return Some(Found {
            kind: "application/octet-stream".into(),
            length: file.metadata().ok()?.len(),
            body: Box::new(file),
        });
    }
    let path = match path {
        "/" => "index.html",
        _ => path.strip_prefix('/')?,
    };
    if path.split('/').any(|part| part.starts_with('.')) {
        return None;
    }
    let (bytes, kind) = (site.pages)(path)?;
    Some(Found {
        kind,
        length: bytes.len() as u64,
        body: Box::new(Cursor::new(bytes)),
    })
}

/// What stands at an address of this page, for the tests.
pub fn fetch(address: &str) -> io::Result<String> {
    let wrong = || io::Error::other("not an address of the player pages");
    let rest = address.strip_prefix("http://").ok_or_else(wrong)?;
    let (host, path) = rest.split_once('/').ok_or_else(wrong)?;
    ask(host, host, path.split('#').next().unwrap_or_default())
}

fn ask(at: &str, host: &str, path: &str) -> io::Result<String> {
    let mut stream = TcpStream::connect(at)?;
    stream.set_read_timeout(Some(PATIENCE))?;
    write!(stream, "GET /{path} HTTP/1.1\r\nHost: {host}\r\n\r\n")?;
    let mut all = vec![];
    stream.read_to_end(&mut all)?;
    Ok(String::from_utf8_lossy(&all).into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pages(dir: &tempfile::TempDir) -> PlayerPages {
        PlayerPages::new(
            dir.path().join("pages"),
            Box::new(|path| {
                (path == "index.html").then(|| (b"the page".to_vec(), "text/html".into()))
            }),
        )
    }
    fn show(pages: &PlayerPages, player: &str, text: &str) -> String {
        let write = |file: &mut File| {
            file.write_all(text.as_bytes())
                .map(|()| ((), "key".to_owned()))
        };
        pages.show(player, write).unwrap().1
    }
    /// Where the browser finds the copy of an address.
    fn copy_of(address: &str) -> String {
        let (site, rest) = address.split_once('#').unwrap();
        format!("{site}copy/{}", rest.strip_suffix(".key").unwrap())
    }

    #[test]
    fn the_page_and_the_copies_can_be_read_on_this_computer() {
        let dir = tempfile::tempdir().unwrap();
        let pages = pages(&dir);
        let boran = show(&pages, "boran", "for boran");
        let derin = show(&pages, "derin", "for derin");
        let page = fetch(&boran).unwrap();
        assert!(page.starts_with("HTTP/1.1 200 OK") && page.ends_with("the page"));
        assert!(page.contains("Cache-Control: no-store"));
        assert!(fetch(&copy_of(&boran)).unwrap().ends_with("for boran"));
        assert!(fetch(&copy_of(&derin)).unwrap().ends_with("for derin"));

        // A new copy takes the place of the one before, and of no other.
        let again = show(&pages, "boran", "new for boran");
        assert!(fetch(&copy_of(&boran)).unwrap().contains(" 404 "));
        assert!(fetch(&copy_of(&again)).unwrap().ends_with("new for boran"));
        assert!(fetch(&copy_of(&derin)).unwrap().ends_with("for derin"));
        assert_eq!(fs::read_dir(dir.path().join("pages")).unwrap().count(), 2);
    }

    #[test]
    fn nothing_else_is_given_away() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("secret"), "a secret").unwrap();
        let pages = pages(&dir);
        let site = pages.address().unwrap();
        show(&pages, "boran", "for boran");
        for path in [
            "copy/",
            "copy/../secret",
            "copy/..%2Fsecret",
            "../secret",
            "x",
        ] {
            let said = fetch(&format!("{site}{path}")).unwrap();
            assert!(said.contains(" 404 "), "{path}: {said}");
        }
        // Another name for this computer, as a page of the internet could give it.
        let at = site.trim_start_matches("http://").trim_end_matches('/');
        assert!(ask(at, "example.com", "").unwrap().contains(" 403 "));
    }

    #[test]
    fn copies_of_the_last_time_are_gone() {
        let dir = tempfile::tempdir().unwrap();
        show(&pages(&dir), "boran", "for boran");
        pages(&dir);
        assert!(!dir.path().join("pages").exists());
    }

    #[test]
    fn a_copy_that_could_not_be_made_leaves_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let pages = pages(&dir);
        let failed = pages.show("boran", |_| Err::<((), String), _>("no room"));
        assert_eq!(failed.unwrap_err(), "no room");
        assert_eq!(fs::read_dir(dir.path().join("pages")).unwrap().count(), 0);
    }
}
