//! The window's own access to the data: one connection for writing and one for
//! reading. A write waits while the synchronization is writing, and what the
//! user wants to see must not wait with it.

use std::sync::Mutex;
use world_builder_core::{Error, Result, Store};

pub struct Data {
    writer: Mutex<Store>,
    reader: Mutex<Store>,
}

impl Data {
    pub fn new(writer: Store, reader: Store) -> Result<Data> {
        // Bringing the log of changes into the database can take long after
        // very many of them. The synchronization does it, not somebody's word.
        writer.leave_the_log()?;
        Ok(Data {
            writer: Mutex::new(writer),
            reader: Mutex::new(reader),
        })
    }

    /// Everything read in `work` is from one moment.
    pub fn read<T>(&self, work: impl FnOnce(&Store) -> Result<T>) -> Result<T> {
        let store = self.reader.lock().map_err(broken)?;
        store.at_one_moment(work)
    }

    pub fn write<T>(&self, work: impl FnOnce(&mut Store) -> Result<T>) -> Result<T> {
        work(&mut *self.writer.lock().map_err(broken)?)
    }
}

/// Another command ended in the middle of its work.
fn broken<T>(error: std::sync::PoisonError<T>) -> Error {
    Error::NotAllowed(error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    use std::sync::mpsc::channel;
    use std::time::Duration;
    use world_builder_core::SystemClock;

    #[test]
    fn reading_does_not_wait_for_writing() {
        let dir = tempfile::tempdir().unwrap();
        let open = || Store::open(dir.path(), "PC", Arc::new(SystemClock)).unwrap();
        let data = Arc::new(Data::new(open(), open()).unwrap());
        data.write(|s| s.create_world("Sample World")).unwrap();

        let worlds = |s: &Store| s.all("world").map(|w| w.len());
        let (tell, told) = channel();
        let mut synchronization = open();
        synchronization
            .atomically(|_| {
                let writing = data.clone();
                std::thread::spawn(move || {
                    let _ = writing.write(|s| s.create_world("Another World"));
                    let _ = tell.send(());
                });
                // The write waits for the synchronization, and nobody else does.
                assert!(told.recv_timeout(Duration::from_millis(300)).is_err());
                assert_eq!(data.read(worlds)?, 1);
                Ok(())
            })
            .unwrap();
        told.recv_timeout(Duration::from_secs(30)).unwrap();
        assert_eq!(data.read(worlds).unwrap(), 2);
        synchronization.bring_in_the_log().unwrap();
        assert_eq!(data.read(worlds).unwrap(), 2);
    }
}
