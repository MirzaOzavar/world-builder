//! Signing in to Google, and the internet connection to Google Drive.
//!
//! The application is registered by the user, who gives it the file Google made
//! for that (see `docs/google-drive.md`). Signing in happens in the browser, as
//! Google requires for programs on a computer: the application never sees the
//! password. <https://developers.google.com/identity/protocols/oauth2/native-app>

use base64::Engine;
use base64::prelude::BASE64_URL_SAFE_NO_PAD;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use uuid::Uuid;
use world_builder_core::{Connection, Error, Request, Response};

/// Only files the application made itself.
const SCOPE: &str = "https://www.googleapis.com/auth/drive.file";
const TIME_TO_SIGN_IN: Duration = Duration::from_secs(10 * 60);
const LARGEST_ANSWER: u64 = 2 << 30;

/// Where to turn to. Tests put a server of their own here.
pub struct Addresses {
    pub sign_in: String,
    pub token: String,
    pub about: String,
}

impl Default for Addresses {
    fn default() -> Self {
        Addresses {
            sign_in: "https://accounts.google.com/o/oauth2/v2/auth".into(),
            token: "https://oauth2.googleapis.com/token".into(),
            about: "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)".into(),
        }
    }
}

/// Where the sign-in is kept between two starts.
pub enum Vault {
    /// The password store of Windows or macOS.
    System,
    #[allow(dead_code)] // Only tests keep it in a file.
    File(PathBuf),
}

impl Vault {
    fn entry() -> Result<keyring::Entry, String> {
        // Never renamed with the application: the sign-in lies under this name.
        // The tests must not touch the sign-in of whoever runs them.
        let service = if cfg!(test) {
            "World Builder test"
        } else {
            "World Builder"
        };
        keyring::Entry::new(service, "Google Drive").map_err(|e| e.to_string())
    }

    fn read(&self) -> Result<Option<String>, String> {
        match self {
            Vault::System => match Self::entry()?.get_password() {
                Ok(text) => Ok(Some(text)),
                Err(keyring::Error::NoEntry) => Ok(None),
                Err(e) => Err(e.to_string()),
            },
            Vault::File(file) => Ok(std::fs::read_to_string(file).ok()),
        }
    }

    fn write(&self, text: &str) -> Result<(), String> {
        match self {
            Vault::System => Self::entry()?.set_password(text).map_err(|e| e.to_string()),
            Vault::File(file) => std::fs::write(file, text).map_err(|e| e.to_string()),
        }
    }
}

/// What Google calls a file whose secret or client was deleted.
const OLD_FILE: &str = "invalid_client";

#[derive(Clone, Default, Serialize, Deserialize)]
struct Kept {
    client_id: String,
    client_secret: String,
    refresh_token: Option<String>,
    /// The address of the account, to show which one it is.
    account: String,
    /// Opens the application's own new versions. It is kept here because macOS
    /// asks about each entry in its password store after an update.
    #[serde(default)]
    update_token: Option<String>,
}

struct Access {
    token: String,
    until: Instant,
}

pub struct Google {
    http: ureq::Agent,
    addresses: Addresses,
    vault: Vault,
    kept: Mutex<Kept>,
    access: Mutex<Option<Access>>,
    cancelled: AtomicBool,
}

#[derive(Clone, Serialize)]
pub struct Account {
    /// Whether the file from Google is here already.
    pub registered: bool,
    pub signed_in: bool,
    pub name: String,
}

/// The file Google offers for download.
#[derive(Deserialize)]
struct ClientFile {
    installed: Client,
}

#[derive(Deserialize)]
struct Client {
    client_id: String,
    client_secret: String,
}

fn poisoned<T>(_: T) -> String {
    "the application has a fault; please start it again".into()
}

impl Google {
    pub fn new(addresses: Addresses, vault: Vault) -> Google {
        let config = ureq::Agent::config_builder()
            .http_status_as_error(false)
            .timeout_connect(Some(Duration::from_secs(15)))
            .timeout_send_body(Some(Duration::from_secs(600)))
            .timeout_recv_response(Some(Duration::from_secs(90)))
            .timeout_recv_body(Some(Duration::from_secs(600)))
            .tls_config(
                // Also trusts what the computer trusts, such as a virus scanner
                // that looks into connections.
                ureq::tls::TlsConfig::builder()
                    .root_certs(ureq::tls::RootCerts::PlatformVerifier)
                    .build(),
            )
            .build();
        let kept = match vault.read() {
            Ok(text) => text.and_then(|t| serde_json::from_str(&t).ok()),
            Err(e) => {
                eprintln!("the kept sign-in could not be read: {e}");
                None
            }
        };
        Google {
            http: config.into(),
            addresses,
            vault,
            kept: Mutex::new(kept.unwrap_or_default()),
            access: Mutex::default(),
            cancelled: AtomicBool::new(false),
        }
    }

    fn kept(&self) -> Kept {
        self.kept.lock().map(|k| k.clone()).unwrap_or_default()
    }

    fn keep(&self, new: Kept) -> Result<(), String> {
        let text = serde_json::to_string(&new).map_err(|e| e.to_string())?;
        self.vault.write(&text)?;
        *self.kept.lock().map_err(poisoned)? = new;
        *self.access.lock().map_err(poisoned)? = None;
        Ok(())
    }

    pub fn update_token(&self) -> Option<String> {
        self.kept().update_token
    }

    pub fn keep_update_token(&self, token: Option<String>) -> Result<(), String> {
        self.keep(Kept {
            update_token: token,
            ..self.kept()
        })
    }

    pub fn account(&self) -> Account {
        let kept = self.kept();
        Account {
            registered: !kept.client_id.is_empty(),
            signed_in: kept.refresh_token.is_some(),
            name: kept.account,
        }
    }

    /// Takes the file with which the user registered the application.
    pub fn register(&self, file: &str) -> Result<(), String> {
        let client = serde_json::from_str::<ClientFile>(file)
            .map_err(|_| {
                "This is not the file from Google. It is the JSON file for an application \
                 of the type “Desktop app”."
            })?
            .installed;
        self.keep(Kept {
            client_id: client.client_id,
            client_secret: client.client_secret,
            update_token: self.update_token(),
            ..Kept::default()
        })
    }

    /// Opens Google's page with `open` and waits until the user has agreed there.
    pub fn sign_in(&self, open: impl Fn(&str) -> Result<(), String>) -> Result<(), String> {
        self.cancelled.store(false, Ordering::SeqCst);
        let kept = self.kept();
        let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
        listener.set_nonblocking(true).map_err(|e| e.to_string())?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        let back = format!("http://127.0.0.1:{port}");
        let state = Uuid::new_v4().simple().to_string();
        let proof = format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple());
        let challenge = BASE64_URL_SAFE_NO_PAD.encode(Sha256::digest(proof.as_bytes()));
        open(&format!(
            "{}?{}",
            self.addresses.sign_in,
            form(&[
                ("client_id", &kept.client_id),
                ("redirect_uri", &back),
                ("response_type", "code"),
                ("scope", SCOPE),
                ("code_challenge", &challenge),
                ("code_challenge_method", "S256"),
                ("state", &state),
                ("access_type", "offline"),
                ("prompt", "consent"),
            ])
        ))?;
        let code = self.wait_for_answer(&listener, &state)?;
        let answer = self
            .ask_for_token(&[
                ("grant_type", "authorization_code"),
                ("code", &code),
                ("code_verifier", &proof),
                ("redirect_uri", &back),
                ("client_id", &kept.client_id),
                ("client_secret", &kept.client_secret),
            ])
            .map_err(|e| match e {
                Error::Refused { message, .. } if message.starts_with(OLD_FILE) => {
                    "This file from Google is no longer valid. Choose the newest one, or make a \
                     new one on Google's page."
                        .into()
                }
                e => e.to_string(),
            })?;
        if !answer["scope"]
            .as_str()
            .is_some_and(|s| s.split(' ').any(|s| s == SCOPE))
        {
            return Err("Google Drive was not allowed. Please sign in again and allow it.".into());
        }
        let refresh = answer["refresh_token"]
            .as_str()
            .ok_or("Google gave no lasting sign-in. Please try again.")?;
        let token = answer["access_token"].as_str().unwrap_or_default();
        self.keep(Kept {
            refresh_token: Some(refresh.into()),
            account: self.name_of_account(token).unwrap_or_default(),
            ..kept
        })
    }

    pub fn cancel(&self) {
        self.cancelled.store(true, Ordering::SeqCst);
    }

    /// Signs out on this computer. The files in Drive stay.
    pub fn sign_out(&self) -> Result<(), String> {
        let kept = self.kept();
        self.keep(Kept {
            refresh_token: None,
            account: String::new(),
            ..kept
        })
    }

    fn wait_for_answer(&self, listener: &TcpListener, state: &str) -> Result<String, String> {
        let start = Instant::now();
        while start.elapsed() < TIME_TO_SIGN_IN {
            if self.cancelled.load(Ordering::SeqCst) {
                return Err("Signing in was cancelled.".into());
            }
            match listener.accept() {
                Ok((stream, _)) => {
                    if let Some(answer) = read_answer(stream, state) {
                        return answer;
                    }
                }
                Err(_) => std::thread::sleep(Duration::from_millis(100)),
            }
        }
        Err("Signing in took too long. Please try again.".into())
    }

    fn name_of_account(&self, token: &str) -> Option<String> {
        let request = Request {
            method: "GET",
            url: self.addresses.about.clone(),
            headers: vec![("Authorization", format!("Bearer {token}"))],
            body: vec![],
        };
        let answer: Value = serde_json::from_slice(&self.send(&request).ok()?.body).ok()?;
        answer["user"]["emailAddress"].as_str().map(String::from)
    }

    fn ask_for_token(&self, fields: &[(&str, &str)]) -> Result<Value, Error> {
        let response = self.send(&Request {
            method: "POST",
            url: self.addresses.token.clone(),
            headers: vec![("Content-Type", "application/x-www-form-urlencoded".into())],
            body: form(fields).into_bytes(),
        })?;
        let answer: Value = serde_json::from_slice(&response.body).unwrap_or_default();
        match response.status {
            200 => Ok(answer),
            429 | 500.. => Err(Error::Offline("Google is busy".into())),
            // No longer valid, or the user took the permission back.
            _ if answer["error"] == "invalid_grant" => Err(Error::SignIn),
            status => Err(Error::Refused {
                status,
                message: format!(
                    "{}: {}",
                    answer["error"].as_str().unwrap_or("no reason"),
                    answer["error_description"].as_str().unwrap_or("")
                ),
            }),
        }
    }
}

/// What the data core sends its requests through.
pub struct Link(pub Arc<Google>);

impl Connection for Link {
    fn send(&self, request: &Request) -> Result<Response, Error> {
        self.0.send(request)
    }

    fn access_token(&self, renew: bool) -> Result<String, Error> {
        self.0.access_token(renew)
    }

    fn wait(&self, time: Duration) {
        std::thread::sleep(time);
    }
}

impl Google {
    fn access_token(&self, renew: bool) -> Result<String, Error> {
        if !renew
            && let Ok(access) = self.access.lock()
            && let Some(access) = &*access
            && access.until > Instant::now()
        {
            return Ok(access.token.clone());
        }
        let kept = self.kept();
        let refresh = kept.refresh_token.ok_or(Error::SignIn)?;
        let answer = self
            .ask_for_token(&[
                ("grant_type", "refresh_token"),
                ("refresh_token", &refresh),
                ("client_id", &kept.client_id),
                ("client_secret", &kept.client_secret),
            ])
            .map_err(|e| match e {
                // Signing in is where another file can be chosen.
                Error::Refused { message, .. } if message.starts_with(OLD_FILE) => Error::SignIn,
                e => e,
            })?;
        let token = answer["access_token"].as_str().ok_or(Error::SignIn)?;
        let lasts = answer["expires_in"].as_u64().unwrap_or(3600);
        if let Ok(mut access) = self.access.lock() {
            *access = Some(Access {
                token: token.into(),
                // A minute earlier, so that it does not end on the way.
                until: Instant::now() + Duration::from_secs(lasts.saturating_sub(60)),
            });
        }
        Ok(token.into())
    }

    fn send(&self, request: &Request) -> Result<Response, Error> {
        let offline = |e: &dyn std::fmt::Display| Error::Offline(e.to_string());
        let mut builder = ureq::http::Request::builder()
            .method(request.method)
            .uri(&request.url);
        for (name, value) in &request.headers {
            builder = builder.header(*name, value);
        }
        let answer = if matches!(request.method, "GET" | "DELETE") {
            self.http.run(builder.body(()).map_err(|e| offline(&e))?)
        } else {
            let body = request.body.as_slice();
            self.http.run(builder.body(body).map_err(|e| offline(&e))?)
        };
        let mut answer = answer.map_err(|e| offline(&e))?;
        Ok(Response {
            status: answer.status().as_u16(),
            headers: answer
                .headers()
                .iter()
                .map(|(k, v)| {
                    let value = String::from_utf8_lossy(v.as_bytes());
                    (k.to_string(), value.into_owned())
                })
                .collect(),
            body: answer
                .body_mut()
                .with_config()
                .limit(LARGEST_ANSWER)
                .read_to_vec()
                .map_err(|e| offline(&e))?,
        })
    }
}

/// Reads what the browser brings back. `None` is for anything else that calls,
/// such as the browser asking for an icon.
fn read_answer(mut stream: TcpStream, state: &str) -> Option<Result<String, String>> {
    stream.set_nonblocking(false).ok()?;
    let limit = Some(Duration::from_secs(5));
    stream.set_read_timeout(limit).ok()?;
    let mut head = vec![];
    let mut part = [0; 2048];
    while !head.windows(4).any(|w| w == b"\r\n\r\n") && head.len() < 32_768 {
        match stream.read(&mut part) {
            Ok(n) if n > 0 => head.extend_from_slice(&part[..n]),
            _ => return None,
        }
    }
    let head = String::from_utf8_lossy(&head);
    let query = head.strip_prefix("GET /?")?.split(' ').next()?;
    let value = |name: &str| {
        query.split('&').find_map(|pair| {
            let (key, value) = pair.split_once('=')?;
            (key == name).then(|| decoded(value))
        })
    };
    if value("state").as_deref() != Some(state) {
        return None;
    }
    let answer = match (value("code"), value("error")) {
        (Some(code), _) => Ok(code),
        (_, Some(e)) if e == "access_denied" => Err("Google Drive was not allowed.".to_string()),
        (_, e) => Err(format!("Google refused: {}", e.unwrap_or_default())),
    };
    let text = match answer {
        Ok(_) => "Done. You can close this page and go back to Eä the World Builder.",
        Err(_) => {
            "Signing in did not work. You can close this page and go back to Eä the World Builder."
        }
    };
    let page = format!(
        "<!doctype html><meta charset=utf-8><title>Eä the World Builder</title>\
         <p style=\"font:20px system-ui;margin:3em\">{text}</p>"
    );
    // If the page does not arrive, the answer still counts.
    let _ = write!(
        stream,
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n\
         Content-Length: {}\r\nConnection: close\r\n\r\n{page}",
        page.len()
    );
    Some(answer)
}

fn form(fields: &[(&str, &str)]) -> String {
    let pairs: Vec<String> = fields
        .iter()
        .map(|(key, value)| format!("{key}={}", encoded(value)))
        .collect();
    pairs.join("&")
}

fn encoded(text: &str) -> String {
    text.bytes()
        .map(|b| {
            if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) {
                char::from(b).to_string()
            } else {
                format!("%{b:02X}")
            }
        })
        .collect()
}

pub fn decoded(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = vec![];
    let mut i = 0;
    while i < bytes.len() {
        let code = (bytes[i] == b'%')
            .then(|| text.get(i + 1..i + 3))
            .flatten()
            .and_then(|h| u8::from_str_radix(h, 16).ok());
        match code {
            Some(byte) => {
                out.push(byte);
                i += 3;
            }
            None => {
                out.push(if bytes[i] == b'+' { b' ' } else { bytes[i] });
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg(test)]
mod tests;
