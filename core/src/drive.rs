//! The user's own Google Drive as the place between their computers.
//!
//! The application may only see files it made itself (scope `drive.file`). They
//! lie in one folder that the user can open, but are found by private marks and
//! not by folder or name, so moving or renaming them does no harm. Drive allows
//! two files with one name; the oldest counts, and both have the same content.
//!
//! Signing in and the internet connection itself belong to the application, see
//! [`Connection`]. The rules below follow Google's documentation of version 3:
//! <https://developers.google.com/workspace/drive/api/guides/handle-errors>.

use crate::transport::{FileKind, Transport, other_content};
use crate::{Error, Result, model};
use serde::Deserialize;
use serde_json::{Value, json};
use std::cell::RefCell;
use std::collections::BTreeMap;
use std::time::Duration;

const FILES: &str = "https://www.googleapis.com/drive/v3/files";
const UPLOAD: &str = "https://www.googleapis.com/upload/drive/v3/files";
const ABOUT: &str = "https://www.googleapis.com/drive/v3/about?fields=kind";
const FOLDER: &str = "Eä the World Builder";
/// What it was called up to version 0.18.0.
const EARLIER_FOLDER: &str = "World Builder";
/// Larger files need the other way of uploading.
const LARGEST_SIMPLE_UPLOAD: usize = 5_000_000;
/// Waits 1, 2, 4, 8 and 16 seconds, then gives up until the next synchronization.
const RETRIES: u32 = 5;

#[derive(Debug, Clone)]
pub struct Request {
    pub method: &'static str,
    pub url: String,
    pub headers: Vec<(&'static str, String)>,
    pub body: Vec<u8>,
}

#[derive(Debug, Clone, Default)]
pub struct Response {
    pub status: u16,
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
}

/// What the application provides.
pub trait Connection {
    /// Sends the request as it is. Any answer of the server is `Ok`, also a
    /// refusal. Without an answer it is [`Error::Offline`].
    fn send(&self, request: &Request) -> Result<Response>;
    /// The current access token. `renew` asks for a new one, because the last was
    /// refused. If the user has to sign in again it is [`Error::SignIn`].
    fn access_token(&self, renew: bool) -> Result<String>;
    fn wait(&self, time: Duration);
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DriveFile {
    id: String,
    name: Option<String>,
    #[serde(default)]
    created_time: String,
    #[serde(default)]
    modified_time: String,
    sha256_checksum: Option<String>,
    #[serde(default)]
    app_properties: BTreeMap<String, String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct FileList {
    files: Vec<DriveFile>,
    next_page_token: Option<String>,
    #[serde(default)]
    incomplete_search: bool,
}

pub struct DriveTransport<C> {
    connection: C,
    folder: RefCell<Option<String>>,
    /// Numbers Drive gave out in advance. With one, repeating an upload whose
    /// answer was lost cannot make a second file.
    new_ids: RefCell<Vec<String>>,
    /// Where files were found, so that each is not searched for again.
    found: RefCell<BTreeMap<(FileKind, String), DriveFile>>,
}

impl<C: Connection> DriveTransport<C> {
    pub fn new(connection: C) -> Self {
        DriveTransport {
            connection,
            folder: RefCell::default(),
            new_ids: RefCell::default(),
            found: RefCell::default(),
        }
    }

    pub fn connection(&self) -> &C {
        &self.connection
    }

    /// Sends a request and deals with what passes by itself: an old token and a
    /// busy server.
    fn call(&self, request: Request) -> Result<Response> {
        let mut renewed = false;
        let mut tries = 0;
        let mut token = self.connection.access_token(false)?;
        loop {
            let mut signed = request.clone();
            signed
                .headers
                .push(("Authorization", format!("Bearer {token}")));
            let response = self.connection.send(&signed)?;
            if response.status < 400 {
                return Ok(response);
            }
            let error: Value = serde_json::from_slice(&response.body).unwrap_or_default();
            let reason = error["error"]["errors"][0]["reason"].as_str().unwrap_or("");
            let message = error["error"]["message"].as_str().unwrap_or("no details");
            let busy = match (response.status, reason) {
                (401, _) if !renewed => {
                    renewed = true;
                    token = self.connection.access_token(true)?;
                    continue;
                }
                (401, _) => return Err(Error::SignIn),
                (403, "storageQuotaExceeded") => return Err(Error::CloudFull),
                (403, "rateLimitExceeded" | "userRateLimitExceeded") => true,
                (404, _) => return Err(Error::NotFound(message.into())),
                (429 | 500..=599, _) => true,
                _ => false,
            };
            if !busy {
                return Err(Error::Refused {
                    status: response.status,
                    message: format!("{reason}: {message}"),
                });
            }
            if tries == RETRIES {
                return Err(Error::Offline(format!("Google Drive is busy: {message}")));
            }
            // A little random, so that two computers do not return together.
            let extra = u64::from(uuid::Uuid::new_v4().as_bytes()[0]) * 4;
            self.connection
                .wait(Duration::from_millis((1000 << tries) + extra));
            tries += 1;
        }
    }

    fn get_json(&self, url: String) -> Result<Value> {
        let response = self.call(request("GET", url))?;
        Ok(serde_json::from_slice(&response.body)?)
    }

    /// All files with these marks, the oldest first.
    fn search(&self, marks: &[(&str, &str)]) -> Result<Vec<DriveFile>> {
        let mut query = String::from("trashed = false");
        for (key, value) in marks {
            query.push_str(&format!(
                " and appProperties has {{ key='{key}' and value='{}' }}",
                value.replace('\\', "\\\\").replace('\'', "\\'")
            ));
        }
        let fields = "nextPageToken,incompleteSearch,\
                      files(id,name,createdTime,modifiedTime,sha256Checksum,appProperties)";
        let start = format!(
            "{FILES}?spaces=drive&pageSize=1000&q={}&fields={}",
            encoded(&query),
            encoded(fields)
        );
        let mut files = vec![];
        let mut url = start.clone();
        loop {
            let page: FileList = serde_json::from_value(self.get_json(url)?)?;
            if page.incomplete_search {
                return Err(Error::Offline("Google Drive did not list all files".into()));
            }
            files.extend(page.files);
            match page.next_page_token {
                Some(next) => url = format!("{start}&pageToken={}", encoded(&next)),
                None => break,
            }
        }
        files.sort_by(|a, b| (&a.created_time, &a.id).cmp(&(&b.created_time, &b.id)));
        Ok(files)
    }

    /// Of several files with one name, the one that counts.
    fn choose(kind: FileKind, files: Vec<DriveFile>) -> Option<DriveFile> {
        match kind {
            FileKind::Status => files
                .into_iter()
                .max_by(|a, b| (&a.modified_time, &a.id).cmp(&(&b.modified_time, &b.id))),
            _ => files.into_iter().next(),
        }
    }

    fn find(&self, kind: FileKind, name: &str) -> Result<Option<DriveFile>> {
        let files = self.search(&[("kind", kind.folder()), ("name", name)])?;
        let file = Self::choose(kind, files);
        let key = (kind, name.to_string());
        match &file {
            Some(file) => self.found.borrow_mut().insert(key, file.clone()),
            None => self.found.borrow_mut().remove(&key),
        };
        Ok(file)
    }

    fn known(&self, kind: FileKind, name: &str) -> Option<DriveFile> {
        self.found.borrow().get(&(kind, name.to_string())).cloned()
    }

    fn content(&self, id: &str) -> Result<Vec<u8>> {
        let response = self.call(request("GET", format!("{FILES}/{id}?alt=media")))?;
        Ok(response.body)
    }

    fn new_id(&self) -> Result<String> {
        if let Some(id) = self.new_ids.borrow_mut().pop() {
            return Ok(id);
        }
        let answer = self.get_json(format!("{FILES}/generateIds?count=20&space=drive"))?;
        let mut ids: Vec<String> = serde_json::from_value(answer["ids"].clone())?;
        let id = ids
            .pop()
            .ok_or_else(|| Error::Offline("Google Drive gave no file numbers".into()))?;
        *self.new_ids.borrow_mut() = ids;
        Ok(id)
    }

    /// The folder is only there so that the user sees what belongs together. If
    /// both computers make one at the same time, nothing goes wrong.
    fn folder(&self) -> Result<String> {
        if let Some(id) = &*self.folder.borrow() {
            return Ok(id.clone());
        }
        let id = match self.search(&[("kind", "folder")])?.into_iter().next() {
            Some(folder) => {
                // The folder is found by its mark, so its name is only for the
                // user. One the user chose stays, and it can wait if it fails.
                if folder.name.as_deref() == Some(EARLIER_FOLDER) {
                    let url = format!("{FILES}/{}", folder.id);
                    let _ = self.call(json_request("PATCH", url, &json!({"name": FOLDER})));
                }
                folder.id
            }
            None => {
                let id = self.new_id()?;
                let folder = json!({
                    "id": id,
                    "name": FOLDER,
                    "mimeType": "application/vnd.google-apps.folder",
                    "appProperties": {"kind": "folder"},
                });
                self.create(json_request("POST", FILES.into(), &folder))?;
                id
            }
        };
        *self.folder.borrow_mut() = Some(id.clone());
        Ok(id)
    }

    /// With a number given out in advance, "conflict" means that an earlier try
    /// arrived and only its answer was lost.
    fn create(&self, request: Request) -> Result<Option<Response>> {
        match self.call(request) {
            Err(Error::Refused { status: 409, .. }) => Ok(None),
            other => Ok(Some(other?)),
        }
    }

    fn upload(&self, kind: FileKind, name: &str, bytes: &[u8]) -> Result<()> {
        let about = json!({
            "id": self.new_id()?,
            "name": name,
            "parents": [self.folder()?],
            "mimeType": "application/octet-stream",
            "appProperties": {"kind": kind.folder(), "name": name},
        });
        if bytes.len() > LARGEST_SIMPLE_UPLOAD {
            let start = json_request("POST", format!("{UPLOAD}?uploadType=resumable"), &about);
            let Some(answer) = self.create(start)? else {
                return Ok(());
            };
            let place = answer
                .headers
                .iter()
                .find(|(key, _)| key.eq_ignore_ascii_case("location"))
                .ok_or_else(|| Error::Offline("Google Drive gave no upload address".into()))?;
            let mut send = request("PUT", place.1.clone());
            send.body = bytes.to_vec();
            self.create(send)?;
            return Ok(());
        }
        let boundary = model::new_id();
        let mut send = request("POST", format!("{UPLOAD}?uploadType=multipart"));
        send.headers.push((
            "Content-Type",
            format!("multipart/related; boundary={boundary}"),
        ));
        send.body = format!(
            "--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{about}\r\n\
             --{boundary}\r\nContent-Type: application/octet-stream\r\n\r\n"
        )
        .into_bytes();
        send.body.extend_from_slice(bytes);
        send.body
            .extend_from_slice(format!("\r\n--{boundary}--").as_bytes());
        self.create(send)?;
        Ok(())
    }
}

impl<C: Connection> Transport for DriveTransport<C> {
    fn server_time(&self) -> Result<i64> {
        let response = self.call(request("GET", ABOUT.into()))?;
        response
            .headers
            .iter()
            .find(|(key, _)| key.eq_ignore_ascii_case("date"))
            .and_then(|(_, value)| http_date(value))
            .ok_or_else(|| Error::Offline("the answer has no date".into()))
    }

    fn list(&self, kind: FileKind) -> Result<Vec<String>> {
        let mut by_name: BTreeMap<String, Vec<DriveFile>> = BTreeMap::new();
        for file in self.search(&[("kind", kind.folder())])? {
            if let Some(name) = file.app_properties.get("name") {
                by_name.entry(name.clone()).or_default().push(file);
            }
        }
        let mut found = self.found.borrow_mut();
        found.retain(|(k, _), _| *k != kind);
        let names = by_name.keys().cloned().collect();
        for (name, files) in by_name {
            if let Some(file) = Self::choose(kind, files) {
                found.insert((kind, name), file);
            }
        }
        Ok(names)
    }

    fn has(&self, kind: FileKind, name: &str) -> Result<bool> {
        Ok(self.known(kind, name).is_some() || self.find(kind, name)?.is_some())
    }

    fn get(&self, kind: FileKind, name: &str) -> Result<Vec<u8>> {
        if let Some(file) = self.known(kind, name) {
            match self.content(&file.id) {
                // Replaced since it was found.
                Err(Error::NotFound(_)) => {}
                other => return other,
            }
        }
        let file = self.find(kind, name)?;
        let file = file.ok_or_else(|| Error::NotFound(name.into()))?;
        self.content(&file.id)
    }

    fn put(&self, kind: FileKind, name: &str, bytes: &[u8]) -> Result<()> {
        match self.find(kind, name)? {
            Some(file) if kind == FileKind::Status => {
                let mut send = request("PATCH", format!("{UPLOAD}/{}?uploadType=media", file.id));
                send.headers
                    .push(("Content-Type", "application/octet-stream".into()));
                send.body = bytes.to_vec();
                self.call(send)?;
                Ok(())
            }
            Some(file) => {
                let same = match &file.sha256_checksum {
                    Some(sum) => *sum == model::sha256(bytes),
                    None => self.content(&file.id)? == bytes,
                };
                if same {
                    Ok(())
                } else {
                    Err(other_content(name))
                }
            }
            None => self.upload(kind, name, bytes),
        }
    }

    fn remove(&self, kind: FileKind, name: &str) -> Result<()> {
        self.found.borrow_mut().remove(&(kind, name.to_string()));
        for file in self.search(&[("kind", kind.folder()), ("name", name)])? {
            match self.call(request("DELETE", format!("{FILES}/{}", file.id))) {
                Err(Error::NotFound(_)) => {}
                other => drop(other?),
            }
        }
        Ok(())
    }
}

fn request(method: &'static str, url: String) -> Request {
    Request {
        method,
        url,
        headers: vec![],
        body: vec![],
    }
}

fn json_request(method: &'static str, url: String, body: &Value) -> Request {
    let mut request = request(method, url);
    request
        .headers
        .push(("Content-Type", "application/json; charset=UTF-8".into()));
    request.body = body.to_string().into_bytes();
    request
}

fn encoded(text: &str) -> String {
    let mut out = String::new();
    for byte in text.bytes() {
        if byte.is_ascii_alphanumeric() || b"-_.~".contains(&byte) {
            out.push(byte.into());
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

/// "Fri, 01 Jan 2027 12:00:00 GMT", the only form servers may send.
fn http_date(text: &str) -> Option<i64> {
    const MONTHS: [&str; 12] = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    let parts: Vec<&str> = text.split([' ', ':']).collect();
    let [_, day, month, year, hour, minute, second, "GMT"] = parts[..] else {
        return None;
    };
    let number = |text: &str| text.parse::<i64>().ok();
    let month = MONTHS.iter().position(|m| *m == month)? as i64 + 1;
    // Years begin in March here, so that the leap day comes last.
    let year = number(year)? - i64::from(month <= 2);
    let day_of_year = (153 * ((month + 9) % 12) + 2) / 5 + number(day)? - 1;
    let days = 365 * year + year / 4 - year / 100 + year / 400 + day_of_year - 719_468;
    let seconds = (days * 24 + number(hour)?) * 3600 + number(minute)? * 60 + number(second)?;
    Some(seconds * 1000)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dates_of_the_server_are_read() {
        for (text, seconds) in [
            ("Thu, 01 Jan 1970 00:00:00 GMT", 0),
            ("Fri, 01 Jan 2027 12:00:00 GMT", 1_798_804_800),
            ("Tue, 29 Feb 2028 23:59:59 GMT", 1_835_481_599),
            ("Wed, 01 Mar 2028 00:00:00 GMT", 1_835_481_600),
        ] {
            assert_eq!(http_date(text), Some(seconds * 1000), "{text}");
        }
        assert_eq!(http_date("yesterday"), None);
    }

    #[test]
    fn addresses_are_encoded() {
        assert_eq!(encoded("a='ı' b_1"), "a%3D%27%C4%B1%27%20b_1");
    }
}
