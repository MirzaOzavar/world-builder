//! Where computers leave their changes for each other.
//!
//! The application will use Google Drive. The prototype uses a folder with the
//! same few operations, so the rules can be tested without an account.

use crate::store::Clock;
use crate::{Error, Result, model};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

pub trait Transport {
    /// The server's time. Google Drive sends it with every answer.
    fn server_time(&self) -> Result<i64>;
    /// Device and number of every batch that is there, in any order.
    fn list_batches(&self) -> Result<Vec<(String, i64)>>;
    fn get_batch(&self, device: &str, seq: i64) -> Result<Vec<u8>>;
    /// Batches are never changed. Sending the same one twice is harmless;
    /// different content under the same number is an error.
    fn put_batch(&self, device: &str, seq: i64, bytes: &[u8]) -> Result<()>;
    fn statuses(&self) -> Result<Vec<Vec<u8>>>;
    fn put_status(&self, device: &str, bytes: &[u8]) -> Result<()>;
    fn has_image(&self, name: &str) -> Result<bool>;
    fn get_image(&self, name: &str) -> Result<Vec<u8>>;
    fn put_image(&self, name: &str, bytes: &[u8]) -> Result<()>;
}

pub struct FolderTransport {
    dir: PathBuf,
    server_clock: Arc<dyn Clock>,
}

impl FolderTransport {
    pub fn new(dir: &Path, server_clock: Arc<dyn Clock>) -> Result<Self> {
        for sub in ["batches", "devices", "images"] {
            fs::create_dir_all(dir.join(sub))?;
        }
        Ok(FolderTransport {
            dir: dir.to_path_buf(),
            server_clock,
        })
    }

    fn batch_file(&self, device: &str, seq: i64) -> PathBuf {
        self.dir.join("batches").join(format!("{device}_{seq:08}"))
    }
}

impl Transport for FolderTransport {
    fn server_time(&self) -> Result<i64> {
        Ok(self.server_clock.now())
    }

    fn list_batches(&self) -> Result<Vec<(String, i64)>> {
        let mut found = vec![];
        for entry in fs::read_dir(self.dir.join("batches"))? {
            let name = entry?.file_name().to_string_lossy().into_owned();
            if let Some((device, seq)) = name.split_once('_')
                && let Ok(seq) = seq.parse()
            {
                found.push((device.to_string(), seq));
            }
        }
        Ok(found)
    }

    fn get_batch(&self, device: &str, seq: i64) -> Result<Vec<u8>> {
        Ok(fs::read(self.batch_file(device, seq))?)
    }

    fn put_batch(&self, device: &str, seq: i64, bytes: &[u8]) -> Result<()> {
        let file = self.batch_file(device, seq);
        if file.exists() {
            return if fs::read(&file)? == bytes {
                Ok(())
            } else {
                Err(Error::NotAllowed(format!(
                    "batch {seq} already exists with other content; \
                     was the database copied from another computer?"
                )))
            };
        }
        put_file(&file, bytes)
    }

    fn statuses(&self) -> Result<Vec<Vec<u8>>> {
        let mut found = vec![];
        for entry in fs::read_dir(self.dir.join("devices"))? {
            let path = entry?.path();
            if path.extension().is_none() {
                found.push(fs::read(path)?);
            }
        }
        Ok(found)
    }

    fn put_status(&self, device: &str, bytes: &[u8]) -> Result<()> {
        put_file(&self.dir.join("devices").join(device), bytes)
    }

    fn has_image(&self, name: &str) -> Result<bool> {
        Ok(self.dir.join("images").join(name).exists())
    }

    fn get_image(&self, name: &str) -> Result<Vec<u8>> {
        Ok(fs::read(self.dir.join("images").join(name))?)
    }

    fn put_image(&self, name: &str, bytes: &[u8]) -> Result<()> {
        put_file(&self.dir.join("images").join(name), bytes)
    }
}

/// Like an upload: the file is there completely or not at all. It does not wait
/// for the disk, because this folder only stands in for the cloud.
fn put_file(file: &Path, bytes: &[u8]) -> Result<()> {
    let part = file.with_extension(format!("{}.part", model::new_id()));
    fs::write(&part, bytes)?;
    fs::rename(&part, file)?;
    Ok(())
}
