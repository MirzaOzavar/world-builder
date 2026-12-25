//! Newer versions of the application, from the releases of its repository.
//!
//! The repository is private, so the user gives each computer a token that can
//! only read it (see `docs/updates.md`). A download is used only if it has the
//! checksum GitHub tells over the same protected connection.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::Duration;

pub const GITHUB: &str = "https://api.github.com";
const REPOSITORY: &str = "MirzaOzavar/world-builder";
/// Opening the application never waits longer than this.
const TIME_TO_ASK: Duration = Duration::from_secs(6);
const LARGEST: u64 = 500 << 20;
/// Where the user makes the token, with everything filled in that can be.
const TOKEN_PAGE: &str = "https://github.com/settings/personal-access-tokens/new\
    ?contents=read&expires_in=none&description=Lets+World+Builder+read+its+new+versions&name=";

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Check {
    Current,
    Found(String),
    /// It was tried before and is still not here. `why` can be empty.
    Failed {
        version: String,
        why: String,
    },
    NoAccess,
    /// The token was deleted, or does not open the repository.
    AccessRefused,
    Offline(String),
}

#[derive(Debug, Clone, Deserialize)]
pub struct Release {
    tag_name: String,
    assets: Vec<Asset>,
}

#[derive(Debug, Clone, Deserialize)]
struct Asset {
    name: String,
    url: String,
    size: u64,
    digest: Option<String>,
}

impl Release {
    pub fn version(&self) -> &str {
        self.tag_name.trim_start_matches('v')
    }

    /// What the application replaces itself with.
    fn for_this_system(&self) -> Result<&Asset, String> {
        self.ending_with(if cfg!(windows) {
            "-setup.exe"
        } else {
            ".app.tar.gz"
        })
    }

    /// What the user installs by hand.
    fn installer(&self) -> Result<&Asset, String> {
        self.ending_with(if cfg!(windows) { "-setup.exe" } else { ".dmg" })
    }

    fn ending_with(&self, ending: &str) -> Result<&Asset, String> {
        let mut assets = self.assets.iter();
        assets
            .find(|a| a.name.ends_with(ending))
            .ok_or_else(|| format!("version {} has no file for this system", self.version()))
    }
}

/// Whether `offered` is a later version. What is no version never is.
fn is_newer(offered: &str, than: &str) -> bool {
    let numbers = |v: &str| -> Option<Vec<u64>> { v.split('.').map(|n| n.parse().ok()).collect() };
    match (numbers(offered), numbers(than)) {
        (Some(a), Some(b)) => a > b,
        _ => false,
    }
}

pub struct Updates {
    http: ureq::Agent,
    address: String,
    /// Remembers which version was tried last, so that one that cannot be
    /// installed does not start the application for ever. The lines after the
    /// first tell why it did not work.
    tried: PathBuf,
}

enum Problem {
    Refused,
    Offline(String),
}

impl Updates {
    pub fn new(address: String, dir: &Path) -> Updates {
        let config = ureq::Agent::config_builder()
            .http_status_as_error(false)
            .user_agent("world-builder")
            .timeout_connect(Some(TIME_TO_ASK))
            .timeout_recv_response(Some(Duration::from_secs(30)))
            .timeout_recv_body(Some(Duration::from_secs(900)))
            .tls_config(
                ureq::tls::TlsConfig::builder()
                    .root_certs(ureq::tls::RootCerts::PlatformVerifier)
                    .build(),
            )
            .build();
        Updates {
            http: config.into(),
            address,
            tried: dir.join("update-tried"),
        }
    }

    fn ask(&self, path: &str, token: &str) -> Result<(u16, String), Problem> {
        let offline = |e: ureq::Error| Problem::Offline(e.to_string());
        let mut answer = self
            .http
            .get(format!("{}/repos/{REPOSITORY}{path}", self.address))
            .config()
            .timeout_global(Some(TIME_TO_ASK))
            .build()
            .header("Authorization", format!("Bearer {token}"))
            .header("Accept", "application/vnd.github+json")
            .call()
            .map_err(offline)?;
        let text = answer.body_mut().read_to_string().map_err(offline)?;
        match answer.status().as_u16() {
            401 => Err(Problem::Refused),
            status => Ok((status, text)),
        }
    }

    /// The newest release, if there is one.
    fn latest(&self, token: &str) -> Result<Option<Release>, Problem> {
        match self.ask("/releases/latest", token)? {
            (200, text) => serde_json::from_str(&text)
                .map(Some)
                .map_err(|e| Problem::Offline(e.to_string())),
            // Either nothing is released, or the token is not for this repository.
            (404, _) => match self.ask("", token)? {
                (200, _) => Ok(None),
                (404, _) => Err(Problem::Refused),
                (status, _) => Err(Problem::Offline(format!("GitHub answered {status}"))),
            },
            (status, _) => Err(Problem::Offline(format!("GitHub answered {status}"))),
        }
    }

    pub fn check(&self, token: Option<&str>, own: &str) -> Check {
        let Some(token) = token else {
            return Check::NoAccess;
        };
        match self.latest(token) {
            Ok(Some(release)) if is_newer(release.version(), own) => {
                let version = release.version().to_string();
                match std::fs::read_to_string(&self.tried) {
                    Ok(tried) => match tried.split_once('\n').unwrap_or((&tried, "")) {
                        (one, why) if one == version => Check::Failed {
                            version,
                            why: why.into(),
                        },
                        _ => Check::Found(version),
                    },
                    Err(_) => Check::Found(version),
                }
            }
            Ok(_) => Check::Current,
            Err(Problem::Refused) => Check::AccessRefused,
            Err(Problem::Offline(why)) => Check::Offline(why),
        }
    }

    /// Downloads the newest version and puts it in place. After this the
    /// application must end; the new one starts by itself.
    pub fn install(&self, token: &str, progress: impl Fn(u8)) -> Result<(), String> {
        let own = std::env::current_exe().map_err(|e| e.to_string())?;
        can_be_replaced(&own)?;
        let release = self.released(token)?;
        let asset = release.for_this_system()?;
        let file = self.download(asset, token, progress)?;
        std::fs::write(&self.tried, release.version()).map_err(|e| e.to_string())?;
        put_in_place(&asset.name, &file).inspect_err(|why| {
            let _ = std::fs::write(&self.tried, format!("{}\n{why}", release.version()));
        })
    }

    /// Downloads the installer of the newest version, for the user to open.
    pub fn installer(&self, token: &str, progress: impl Fn(u8)) -> Result<PathBuf, String> {
        let release = self.released(token)?;
        let asset = release.installer()?;
        let file = self.download(asset, token, progress)?;
        save(&asset.name, &file)
    }

    fn released(&self, token: &str) -> Result<Release, String> {
        match self.latest(token) {
            Ok(Some(release)) => Ok(release),
            Ok(None) => Err("there is no released version".into()),
            Err(Problem::Refused) => Err("GitHub refused the token".into()),
            Err(Problem::Offline(why)) => Err(why),
        }
    }

    fn download(
        &self,
        asset: &Asset,
        token: &str,
        progress: impl Fn(u8),
    ) -> Result<Vec<u8>, String> {
        let expected = asset.digest.as_deref();
        let expected = expected
            .and_then(|d| d.strip_prefix("sha256:"))
            .ok_or("GitHub told no checksum for the new version")?;
        // GitHub sends on to another address, which does not get the token.
        let mut answer = self
            .http
            .get(&asset.url)
            .header("Authorization", format!("Bearer {token}"))
            .header("Accept", "application/octet-stream")
            .call()
            .map_err(|e| e.to_string())?;
        if answer.status() != 200 {
            return Err(format!("GitHub answered {}", answer.status()));
        }
        let mut reader = answer.body_mut().with_config().limit(LARGEST).reader();
        let mut file = vec![];
        let mut part = vec![0; 1 << 16];
        loop {
            let n = reader.read(&mut part).map_err(|e| e.to_string())?;
            if n == 0 {
                break;
            }
            file.extend_from_slice(&part[..n]);
            progress((file.len() as u64 * 100 / asset.size.max(1)).min(100) as u8);
        }
        let found: String = Sha256::digest(&file)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        if found != expected {
            return Err("the download is damaged".into());
        }
        Ok(file)
    }

    /// Lets a version be tried again that did not work before.
    pub fn forget_failure(&self) {
        let _ = std::fs::remove_file(&self.tried);
    }
}

/// The page where a token is made. Names of tokens must differ.
pub fn token_page(computer: &str) -> String {
    let computer: String = computer
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .take(16)
        .collect();
    format!("{TOKEN_PAGE}World+Builder+{computer}")
}

/// A program that was opened from the window of the installer cannot be changed.
/// The same goes for the hidden copy that macOS runs in place of a download that
/// was never moved.
fn can_be_replaced(own: &Path) -> Result<(), String> {
    let own = own.to_string_lossy();
    if own.contains("/AppTranslocation/") || own.starts_with("/Volumes/") {
        return Err("Eä the World Builder was not opened from the Applications folder.".into());
    }
    Ok(())
}

/// Puts a download where the system can open it.
fn save(name: &str, file: &[u8]) -> Result<PathBuf, String> {
    let dir = std::env::temp_dir().join("world-builder-update");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    // Only the last part of the name, never a path.
    let name = Path::new(name).file_name().ok_or("a file without a name")?;
    let path = dir.join(name);
    std::fs::write(&path, file).map_err(|e| e.to_string())?;
    Ok(path)
}

/// Runs the installer. It waits for this program to end, shows only its
/// progress, and starts the new version.
#[cfg(windows)]
fn put_in_place(name: &str, file: &[u8]) -> Result<(), String> {
    std::process::Command::new(save(name, file)?)
        .args(["/P", "/R", "/UPDATE"])
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Replaces the application and starts it once this program has ended.
#[cfg(target_os = "macos")]
fn put_in_place(_: &str, file: &[u8]) -> Result<(), String> {
    let own = std::env::current_exe().map_err(|e| e.to_string())?;
    let app = own
        .ancestors()
        .find(|p| p.extension().is_some_and(|e| e == "app"))
        .ok_or("this program is not installed as an application")?;
    replace_app(app, file)?;
    // `open` would only show the old window while the old program still runs.
    std::process::Command::new("/bin/sh")
        .args([
            "-c",
            "while kill -0 \"$1\" 2>/dev/null; do sleep 0.2; done; open \"$2\"",
        ])
        .arg("sh")
        .arg(std::process::id().to_string())
        .arg(app)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(target_os = "macos")]
fn replace_app(app: &Path, file: &[u8]) -> Result<(), String> {
    use std::process::Command;
    let refused = |e: std::io::Error| match e.kind() {
        std::io::ErrorKind::PermissionDenied | std::io::ErrorKind::ReadOnlyFilesystem => {
            format!("macOS did not let Eä the World Builder replace itself ({e}).")
        }
        _ => e.to_string(),
    };
    // Beside the application, so that taking its place is one step.
    let beside = app.parent().ok_or("the application is nowhere")?;
    let dir = beside.join(format!(".world-builder-update-{}", std::process::id()));
    std::fs::create_dir_all(&dir).map_err(refused)?;
    let work = || -> Result<(), String> {
        let archive = dir.join("new.tar.gz");
        std::fs::write(&archive, file).map_err(refused)?;
        let unpacked = Command::new("/usr/bin/tar")
            .arg("-xzf")
            .arg(&archive)
            .arg("-C")
            .arg(&dir)
            .status();
        if !unpacked.is_ok_and(|s| s.success()) {
            return Err("the new version could not be unpacked".into());
        }
        let new = std::fs::read_dir(&dir)
            .map_err(refused)?
            .filter_map(|e| Some(e.ok()?.path()))
            .find(|p| p.extension().is_some_and(|e| e == "app"))
            .ok_or("the download holds no application")?;
        let whole = Command::new("/usr/bin/codesign")
            .args(["--verify", "--deep", "--strict"])
            .arg(&new)
            .status();
        if !whole.is_ok_and(|s| s.success()) {
            return Err("the new version is not whole".into());
        }
        let old = dir.join("old");
        std::fs::rename(app, &old).map_err(refused)?;
        std::fs::rename(&new, app).map_err(|e| {
            // The old one goes back, so that there is always one.
            let _ = std::fs::rename(&old, app);
            refused(e)
        })
    };
    let result = work();
    let _ = std::fs::remove_dir_all(&dir);
    result
}

#[cfg(not(any(windows, target_os = "macos")))]
fn put_in_place(_: &str, _: &[u8]) -> Result<(), String> {
    Err("updates are only made for Windows and macOS".into())
}

#[cfg(test)]
mod tests;
