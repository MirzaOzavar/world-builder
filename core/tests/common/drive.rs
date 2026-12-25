//! A simulated Google Drive. It answers the requests the application sends the
//! way Google documents it, and has its bad days on purpose.

use super::TestClock;
use serde_json::{Value, json};
use std::cell::{Cell, RefCell};
use std::sync::Arc;
use std::time::Duration;
use world_builder_core::model::sha256;
use world_builder_core::*;

const API: &str = "https://www.googleapis.com/drive/v3/";
const UPLOAD: &str = "https://www.googleapis.com/upload/drive/v3/files";

struct File {
    id: String,
    about: Value,
    content: Vec<u8>,
    created: usize,
    modified: usize,
    /// Searches that still miss it.
    hidden_for: usize,
}

/// What the server does instead of the next request.
#[derive(Clone, Copy, PartialEq)]
pub enum Trouble {
    /// Refuses with this status and reason.
    Refuse(u16, &'static str),
    /// Does the work, but the answer never arrives.
    LoseAnswer,
    /// Does the work and still reports a mistake of its own.
    DoneButFailed,
}

pub struct SimulatedDrive {
    clock: Arc<TestClock>,
    files: RefCell<Vec<File>>,
    uploads: RefCell<Vec<Value>>,
    given_ids: RefCell<Vec<String>>,
    count: Cell<usize>,
    token: Cell<u32>,
    /// A token is refused after this many requests.
    pub token_lasts: Cell<usize>,
    token_used: Cell<usize>,
    pub signed_out: Cell<bool>,
    /// New files stay out of this many searches.
    pub lag: Cell<usize>,
    pub page_size: Cell<usize>,
    pub trouble: RefCell<Vec<(&'static str, Trouble)>>,
    pub waited: RefCell<Vec<Duration>>,
    pub log: RefCell<Vec<String>>,
}

pub fn simulated(clock: Arc<TestClock>) -> DriveTransport<SimulatedDrive> {
    DriveTransport::new(SimulatedDrive {
        clock,
        files: RefCell::default(),
        uploads: RefCell::default(),
        given_ids: RefCell::default(),
        count: Cell::new(0),
        token: Cell::new(1),
        token_lasts: Cell::new(25),
        token_used: Cell::new(0),
        signed_out: Cell::new(false),
        lag: Cell::new(0),
        page_size: Cell::new(3),
        trouble: RefCell::default(),
        waited: RefCell::default(),
        log: RefCell::default(),
    })
}

/// So that a computer can start again with the same Drive.
impl Connection for &SimulatedDrive {
    fn send(&self, request: &Request) -> Result<Response> {
        (*self).send(request)
    }

    fn access_token(&self, renew: bool) -> Result<String> {
        (*self).access_token(renew)
    }

    fn wait(&self, time: Duration) {
        (*self).wait(time);
    }
}

impl Connection for SimulatedDrive {
    fn send(&self, request: &Request) -> Result<Response> {
        self.count.set(self.count.get() + 1);
        let line = format!("{} {}", request.method, request.url);
        self.log.borrow_mut().push(line.clone());
        let trouble = {
            let mut list = self.trouble.borrow_mut();
            let next = list.iter().position(|(part, _)| line.contains(part));
            next.map(|i| list.remove(i).1)
        };
        let token = format!("Bearer token-{}", self.token.get());
        self.token_used.set(self.token_used.get() + 1);
        let header = request.headers.iter().find(|(k, _)| *k == "Authorization");
        if header.is_none_or(|(_, v)| *v != token) || self.token_used.get() > self.token_lasts.get()
        {
            return Ok(self.refusal(401, "authError"));
        }
        if let Some(Trouble::Refuse(status, reason)) = trouble {
            return Ok(self.refusal(status, reason));
        }
        let response = self.answer(request);
        match trouble {
            Some(Trouble::LoseAnswer) => Err(Error::Offline("connection lost".into())),
            Some(Trouble::DoneButFailed) => Ok(self.refusal(503, "backendError")),
            _ => Ok(response),
        }
    }

    fn access_token(&self, renew: bool) -> Result<String> {
        if renew {
            if self.signed_out.get() {
                return Err(Error::SignIn);
            }
            self.token.set(self.token.get() + 1);
            self.token_used.set(0);
        }
        Ok(format!("token-{}", self.token.get()))
    }

    fn wait(&self, time: Duration) {
        self.waited.borrow_mut().push(time);
    }
}

impl SimulatedDrive {
    /// Files with this name that are really there, seen from outside.
    pub fn copies(&self, name: &str) -> usize {
        let files = self.files.borrow();
        files.iter().filter(|f| f.about["name"] == name).count()
    }

    /// Gives every file of this name another one, as the user can in Drive.
    pub fn rename(&self, from: &str, to: &str) {
        for file in self.files.borrow_mut().iter_mut() {
            if file.about["name"] == from {
                file.about["name"] = json!(to);
            }
        }
    }

    /// The user empties the folder in Drive.
    pub fn throw_all_away(&self) {
        for file in self.files.borrow_mut().iter_mut() {
            file.about["trashed"] = json!(true);
        }
    }

    /// As if two computers had uploaded the same file at the same moment.
    pub fn double_everything(&self) {
        let mut files = self.files.borrow_mut();
        let copies: Vec<File> = files
            .iter()
            .map(|f| File {
                id: format!("copy-of-{}", f.id),
                about: f.about.clone(),
                content: f.content.clone(),
                created: f.created + 1_000_000,
                modified: f.modified,
                hidden_for: 0,
            })
            .collect();
        files.extend(copies);
    }

    fn reply(&self, status: u16, body: Vec<u8>) -> Response {
        Response {
            status,
            headers: vec![("Date".into(), http_date(self.clock.now()))],
            body,
        }
    }

    fn refusal(&self, status: u16, reason: &str) -> Response {
        let body = json!({"error": {
            "code": status, "message": "simulated", "errors": [{"reason": reason}]
        }});
        self.reply(status, body.to_string().into_bytes())
    }

    fn json(&self, body: Value) -> Response {
        self.reply(200, body.to_string().into_bytes())
    }

    fn answer(&self, request: &Request) -> Response {
        let (path, query) = request.url.split_once('?').unwrap_or((&request.url, ""));
        let parameter = |name: &str| {
            query.split('&').find_map(|p| {
                let (key, value) = p.split_once('=')?;
                (key == name).then(|| decoded(value))
            })
        };
        if let Some(rest) = path.strip_prefix(UPLOAD) {
            return self.upload(request, rest, &parameter);
        }
        let rest = path.strip_prefix(API).expect("an address of Drive");
        match (request.method, rest) {
            ("GET", "about") => self.json(json!({"kind": "drive#about"})),
            ("GET", "files/generateIds") => {
                let ids: Vec<String> = (0..parameter("count").unwrap().parse::<usize>().unwrap())
                    .map(|n| format!("id-{}-{n}", self.count.get()))
                    .collect();
                self.given_ids.borrow_mut().extend(ids.clone());
                self.json(json!({"ids": ids}))
            }
            ("GET", "files") => self.search(&parameter),
            ("POST", "files") => {
                self.create(serde_json::from_slice(&request.body).unwrap(), vec![])
            }
            (method, _) => {
                let id = rest.strip_prefix("files/").expect("a file");
                let mut files = self.files.borrow_mut();
                let Some(i) = files.iter().position(|f| f.id == id) else {
                    return self.refusal(404, "notFound");
                };
                match method {
                    "GET" => {
                        assert_eq!(parameter("alt").as_deref(), Some("media"));
                        self.reply(200, files[i].content.clone())
                    }
                    "DELETE" => {
                        files.remove(i);
                        self.reply(204, vec![])
                    }
                    "PATCH" => {
                        let new: Value = serde_json::from_slice(&request.body).unwrap();
                        assert_eq!(new.as_object().unwrap().len(), 1, "only the name");
                        files[i].about["name"] = new["name"].clone();
                        self.json(json!({"id": id}))
                    }
                    other => panic!("unexpected {other}"),
                }
            }
        }
    }

    fn upload(
        &self,
        request: &Request,
        rest: &str,
        parameter: &dyn Fn(&str) -> Option<String>,
    ) -> Response {
        let kind = parameter("uploadType").unwrap();
        match (request.method, kind.as_str()) {
            ("POST", "multipart") => {
                assert!(request.body.len() < 5_100_000, "too large for this way");
                let header = request.headers.iter().find(|(k, _)| *k == "Content-Type");
                let boundary = header.unwrap().1.split_once("boundary=").unwrap().1;
                let start = find(&request.body, b"\r\n\r\n").unwrap() + 4;
                let middle = format!("\r\n--{boundary}\r\n");
                let end = find(&request.body, middle.as_bytes()).unwrap();
                let about = serde_json::from_slice(&request.body[start..end]).unwrap();
                let part = &request.body[end + middle.len()..];
                let content = &part[find(part, b"\r\n\r\n").unwrap() + 4..];
                let last = format!("\r\n--{boundary}--");
                let content = content.strip_suffix(last.as_bytes()).unwrap();
                self.create(about, content.to_vec())
            }
            ("POST", "resumable") => {
                let mut uploads = self.uploads.borrow_mut();
                uploads.push(serde_json::from_slice(&request.body).unwrap());
                let mut response = self.reply(200, vec![]);
                response.headers.push((
                    "location".into(),
                    format!(
                        "{UPLOAD}?uploadType=resumable&upload_id={}",
                        uploads.len() - 1
                    ),
                ));
                response
            }
            ("PUT", "resumable") => {
                let id: usize = parameter("upload_id").unwrap().parse().unwrap();
                let about = self.uploads.borrow()[id].clone();
                self.create(about, request.body.clone())
            }
            ("PATCH", "media") => {
                let mut files = self.files.borrow_mut();
                let id = rest.strip_prefix('/').unwrap();
                let Some(file) = files.iter_mut().find(|f| f.id == id) else {
                    return self.refusal(404, "notFound");
                };
                file.content = request.body.clone();
                file.modified = self.count.get();
                self.json(json!({"id": id}))
            }
            other => panic!("unexpected {other:?}"),
        }
    }

    fn create(&self, about: Value, content: Vec<u8>) -> Response {
        let id = about["id"].as_str().unwrap().to_string();
        assert!(self.given_ids.borrow().contains(&id), "made-up id");
        let mut files = self.files.borrow_mut();
        if files.iter().any(|f| f.id == id) {
            return self.refusal(409, "fileIdInUse");
        }
        files.push(File {
            id: id.clone(),
            about,
            content,
            created: self.count.get(),
            modified: self.count.get(),
            hidden_for: self.lag.get(),
        });
        self.json(json!({"id": id}))
    }

    /// Understands exactly the kind of question the application asks.
    fn search(&self, parameter: &dyn Fn(&str) -> Option<String>) -> Response {
        let question = parameter("q").unwrap();
        let mut parts = question.split(" and appProperties has ");
        assert_eq!(parts.next(), Some("trashed = false"));
        let marks: Vec<(String, String)> = parts
            .map(|p| {
                let p = p.strip_prefix("{ key='").unwrap();
                let (key, p) = p.split_once("' and value='").unwrap();
                (key.into(), p.strip_suffix("' }").unwrap().into())
            })
            .collect();
        let mut files = self.files.borrow_mut();
        let mut found = vec![];
        for file in files.iter_mut() {
            let fits = marks
                .iter()
                .all(|(k, v)| file.about["appProperties"][k] == *v);
            if !fits || file.about["trashed"] == true {
                continue;
            }
            if file.hidden_for > 0 {
                file.hidden_for -= 1;
                continue;
            }
            found.push(json!({
                "id": file.id,
                "name": file.about["name"],
                "createdTime": format!("{:012}", file.created),
                "modifiedTime": format!("{:012}", file.modified),
                "sha256Checksum": sha256(&file.content),
                "appProperties": file.about["appProperties"],
            }));
        }
        found.reverse();
        let from: usize = parameter("pageToken").map_or(0, |t| t.parse().unwrap());
        let to = (from + self.page_size.get()).min(found.len());
        let mut answer = json!({"files": found[from..to], "incompleteSearch": false});
        if to < found.len() {
            answer["nextPageToken"] = json!(to.to_string());
        }
        self.json(answer)
    }
}

fn find(bytes: &[u8], part: &[u8]) -> Option<usize> {
    bytes.windows(part.len()).position(|w| w == part)
}

fn decoded(text: &str) -> String {
    let mut out = vec![];
    let mut bytes = text.bytes();
    while let Some(b) = bytes.next() {
        if b == b'%' {
            let hex: Vec<u8> = bytes.by_ref().take(2).collect();
            out.push(u8::from_str_radix(std::str::from_utf8(&hex).unwrap(), 16).unwrap());
        } else {
            out.push(b);
        }
    }
    String::from_utf8(out).unwrap()
}

/// Dates of January and February 2027 are enough for the tests.
fn http_date(ms: i64) -> String {
    let seconds = (ms - super::START) / 1000 + 12 * 3600;
    let (day, rest) = (seconds.div_euclid(86_400), seconds.rem_euclid(86_400));
    let (month, day) = match day {
        ..0 => ("Dec", day + 32),
        0..31 => ("Jan", day + 1),
        31..59 => ("Feb", day - 30),
        _ => ("Mar", day - 58),
    };
    let year = if month == "Dec" { 2026 } else { 2027 };
    let (h, m, s) = (rest / 3600, rest / 60 % 60, rest % 60);
    format!("Fri, {day:02} {month} {year} {h:02}:{m:02}:{s:02} GMT")
}
