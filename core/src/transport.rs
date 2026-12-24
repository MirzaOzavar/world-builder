//! Where computers leave their files for each other.
//!
//! The application uses Google Drive (`drive.rs`). A folder with the same few
//! operations stands in for it where the storage itself does not matter.

use crate::store::Clock;
use crate::{Error, Result, model};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

/// What a file is for. Its name is unique within its kind.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum FileKind {
    /// Changes of one computer. Never changed.
    Batch,
    /// Everything as one computer had it, in place of older batches. Never changed.
    Snapshot,
    /// What a computer has received. Replaced at every synchronization.
    Status,
    /// Named after its content. Never changed.
    Image,
}

impl FileKind {
    pub(crate) fn folder(self) -> &'static str {
        match self {
            FileKind::Batch => "batches",
            FileKind::Snapshot => "snapshots",
            FileKind::Status => "devices",
            FileKind::Image => "images",
        }
    }
}

pub trait Transport {
    /// The server's time. Google Drive sends it with every answer.
    fn server_time(&self) -> Result<i64>;
    /// Names of the files that are there, in any order. The newest may be
    /// missing for a while.
    fn list(&self, kind: FileKind) -> Result<Vec<String>>;
    fn has(&self, kind: FileKind, name: &str) -> Result<bool>;
    /// `NotFound` if it is not there.
    fn get(&self, kind: FileKind, name: &str) -> Result<Vec<u8>>;
    /// Replaces a status. Sending any other file twice is harmless, but
    /// different content under the same name is an error.
    fn put(&self, kind: FileKind, name: &str, bytes: &[u8]) -> Result<()>;
    /// Removing a file that is not there is harmless.
    fn remove(&self, kind: FileKind, name: &str) -> Result<()>;
}

pub(crate) fn other_content(name: &str) -> Error {
    Error::NotAllowed(format!(
        "{name} already exists with other content; \
         was the database copied from another computer?"
    ))
}

pub struct FolderTransport {
    dir: PathBuf,
    server_clock: Arc<dyn Clock>,
}

impl FolderTransport {
    pub fn new(dir: &Path, server_clock: Arc<dyn Clock>) -> Result<Self> {
        for kind in [
            FileKind::Batch,
            FileKind::Snapshot,
            FileKind::Status,
            FileKind::Image,
        ] {
            fs::create_dir_all(dir.join(kind.folder()))?;
        }
        Ok(FolderTransport {
            dir: dir.to_path_buf(),
            server_clock,
        })
    }

    fn file(&self, kind: FileKind, name: &str) -> PathBuf {
        self.dir.join(kind.folder()).join(name)
    }
}

impl Transport for FolderTransport {
    fn server_time(&self) -> Result<i64> {
        Ok(self.server_clock.now())
    }

    fn list(&self, kind: FileKind) -> Result<Vec<String>> {
        let mut found = vec![];
        for entry in fs::read_dir(self.dir.join(kind.folder()))? {
            let name = entry?.file_name().to_string_lossy().into_owned();
            if !name.ends_with(".part") {
                found.push(name);
            }
        }
        Ok(found)
    }

    fn has(&self, kind: FileKind, name: &str) -> Result<bool> {
        Ok(self.file(kind, name).exists())
    }

    fn get(&self, kind: FileKind, name: &str) -> Result<Vec<u8>> {
        match fs::read(self.file(kind, name)) {
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Err(Error::NotFound(name.into())),
            other => Ok(other?),
        }
    }

    fn put(&self, kind: FileKind, name: &str, bytes: &[u8]) -> Result<()> {
        let file = self.file(kind, name);
        if kind != FileKind::Status && file.exists() {
            return if fs::read(&file)? == bytes {
                Ok(())
            } else {
                Err(other_content(name))
            };
        }
        // Like an upload: the file is there completely or not at all. It does
        // not wait for the disk, because this folder only stands in for the cloud.
        let part = file.with_extension(format!("{}.part", model::new_id()));
        fs::write(&part, bytes)?;
        fs::rename(&part, &file)?;
        Ok(())
    }

    fn remove(&self, kind: FileKind, name: &str) -> Result<()> {
        match fs::remove_file(self.file(kind, name)) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.into()),
            _ => Ok(()),
        }
    }
}
