//! Damaged data: the application goes on with a backup, and nothing that can still
//! be read is lost.

mod common;
use common::*;
use std::fs;
use std::path::{Path, PathBuf};
use world_builder_core::*;

struct Sample {
    s: Setup,
    about: Id,
}

/// The PC has a backup. After it, both computers wrote something that was sent.
fn sample() -> Sample {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let town = s.pc.add_record(&world, "Akçakale").unwrap();
    let about = s.pc.add_section(&town, "Description", "Quiet.").unwrap();
    s.pc.add_map(&town, "Harbour", b"picture").unwrap();
    s.sync_both();
    s.pc.full_backup().unwrap();
    s.pass(HOUR);
    s.pc.set_text(&about, "Loud.").unwrap();
    s.sync_both();
    s.mac.add_record(&world, "Demirtepe").unwrap();
    s.sync_both();
    Sample { s, about }
}

impl Sample {
    fn dir(&self) -> PathBuf {
        self.s.dir.path().join("pc")
    }

    /// Closes the PC's application, lets something happen to its files, and
    /// opens it again.
    fn after(&mut self, happens: impl FnOnce(&Path)) -> Result<Option<Recovered>> {
        let elsewhere = self.s.dir.path().join("closed");
        let clock = self.s.pc_clock.clone();
        let other = Store::open(&elsewhere, "Closed", clock.clone()).unwrap();
        drop(std::mem::replace(&mut self.s.pc, other));
        happens(&self.dir());
        let (pc, recovered) = Store::open_or_recover(&self.dir(), "Windows PC", clock)?;
        self.s.pc = pc;
        Ok(recovered)
    }
}

/// Spoils the middle of a file, as a failing disk does.
fn spoil(file: &Path) {
    let mut bytes = fs::read(file).unwrap();
    let (from, to) = (bytes.len() / 4, bytes.len() * 3 / 4);
    bytes[from..to].fill(0xA5);
    fs::write(file, bytes).unwrap();
}

fn full(dir: &Path) -> PathBuf {
    let mut all = fs::read_dir(dir.join("backups")).unwrap();
    all.find_map(|d| {
        let dir = d.unwrap().path();
        let name = dir.file_name().unwrap().to_string_lossy().into_owned();
        name.starts_with("full-").then_some(dir)
    })
    .unwrap()
}

#[test]
fn healthy_data_is_opened_as_it_is() {
    let mut x = sample();
    let (id, before) = (x.s.pc.device_id().to_string(), x.s.pc.content().unwrap());
    assert_eq!(x.after(|_| {}).unwrap(), None);
    assert_eq!(x.s.pc.device_id(), id);
    assert_eq!(x.s.pc.content().unwrap(), before);
    // The very first start has nothing to recover either.
    let new = x.s.dir.path().join("new");
    let clock = x.s.pc_clock.clone();
    let (_, recovered) = Store::open_or_recover(&new, "New", clock).unwrap();
    assert_eq!(recovered, None);
}

#[test]
fn the_backup_takes_the_place_of_a_damaged_database() {
    let happenings: [fn(&Path); 5] = [
        |dir| spoil(&dir.join("world.db")),
        |dir| {
            fs::write(
                dir.join("world.db"),
                b"not a database at all, but some text",
            )
            .unwrap()
        },
        |dir| fs::write(dir.join("world.db"), b"").unwrap(),
        |dir| fs::remove_file(dir.join("world.db")).unwrap(),
        |dir| {
            let half = fs::read(dir.join("world.db")).unwrap();
            fs::write(dir.join("world.db"), &half[..half.len() / 2]).unwrap();
        },
    ];
    for (n, happens) in happenings.into_iter().enumerate() {
        let mut x = sample();
        let old = x.s.pc.device_id().to_string();
        let recovered = x.after(happens).unwrap().unwrap();
        assert_eq!(recovered.backup, Some(START), "{n}");
        assert!(recovered.kept_in.exists());
        assert_ne!(x.s.pc.device_id(), old);
        assert_eq!(x.s.pc.text(&x.about).unwrap(), "Quiet.");
        // What was sent after the backup comes back by itself.
        x.s.sync_both();
        assert_eq!(x.s.pc.text(&x.about).unwrap(), "Loud.");
        assert_eq!(x.s.pc.all("record").unwrap().len(), 2);
        // Nobody waits for the computer that this one was.
        let computers = x.s.mac.computers(&x.s.cloud).unwrap();
        assert_eq!(computers.len(), 2);
        assert!(x.s.pc.sync_status().unwrap().others_have_everything);
        // And it is a usual computer from now on.
        assert_eq!(x.after(|_| {}).unwrap(), None);
        x.s.pc.set_text(&x.about, "Quiet again.").unwrap();
        x.s.sync_both();
        assert_eq!(x.s.mac.text(&x.about).unwrap(), "Quiet again.");
    }
}

#[test]
fn without_a_good_backup_everything_comes_from_the_cloud() {
    let spoil_backup: [fn(&Path); 3] = [
        |dir| spoil(&dir.join("world.db")),
        |dir| fs::remove_file(dir.join("world.db")).unwrap(),
        // One letter of a text. The structure of the database is still good.
        |dir| {
            let mut bytes = fs::read(dir.join("world.db")).unwrap();
            let at = bytes.windows(6).position(|w| w == b"Quiet.").unwrap();
            bytes[at] = b'X';
            fs::write(dir.join("world.db"), bytes).unwrap();
        },
    ];
    for spoil_backup in spoil_backup {
        let mut x = sample();
        let recovered = x.after(|dir| {
            spoil_backup(&full(dir));
            spoil(&dir.join("world.db"));
        });
        assert_eq!(recovered.unwrap().unwrap().backup, None);
        assert!(x.s.pc.all("world").unwrap().is_empty());
        x.s.sync_both();
        assert_eq!(x.s.pc.text(&x.about).unwrap(), "Loud.");
    }
}

#[test]
fn the_damaged_files_are_kept_for_a_while() {
    let mut x = sample();
    let kept = x.after(|dir| spoil(&dir.join("world.db"))).unwrap();
    let kept = kept.unwrap().kept_in;
    assert!(kept.join("world.db").exists());
    x.s.pass(29 * DAY_MS);
    x.s.pc.full_backup().unwrap();
    assert!(kept.exists());
    x.s.pass(2 * DAY_MS);
    x.s.pc.full_backup().unwrap();
    assert!(!kept.exists());
}

#[test]
fn data_of_a_newer_application_is_not_put_aside() {
    let mut x = sample();
    let result = x.after(|dir| {
        let db = rusqlite::Connection::open(dir.join("world.db")).unwrap();
        db.pragma_update(None, "user_version", DATA_VERSION + 1)
            .unwrap();
    });
    assert!(matches!(result, Err(Error::UpdateRequired { .. })));
    assert!(x.dir().join("world.db").exists());
}

#[test]
fn going_back_to_a_damaged_backup_is_refused_and_changes_nothing() {
    let spoil_backup: [fn(&Path, &Path); 3] = [
        |backup, _| spoil(&backup.join("world.db")),
        |backup, _| fs::remove_file(backup.join("world.db")).unwrap(),
        // An image that is nowhere else either.
        |backup, dir| {
            for assets in [backup.join("assets"), dir.join("assets")] {
                for image in fs::read_dir(assets).unwrap() {
                    fs::remove_file(image.unwrap().path()).unwrap();
                }
            }
        },
    ];
    for spoil_backup in spoil_backup {
        let mut x = sample();
        let name = x.s.pc.all_backups().unwrap()[0].name.clone();
        spoil_backup(&full(&x.dir()), &x.dir());
        let before = x.s.pc.content().unwrap();
        let folders = fs::read_dir(x.dir().join("backups")).unwrap().count();
        assert!(x.s.pc.return_to(&name).is_err());
        assert_eq!(x.s.pc.content().unwrap(), before);
        let now = fs::read_dir(x.dir().join("backups")).unwrap().count();
        assert_eq!(now, folders, "something was left behind");
    }
}

#[test]
fn a_damaged_image_is_mended_from_the_backup_or_the_cloud() {
    let mut x = sample();
    let map = x.s.pc.all("map").unwrap().remove(0);
    let old = map.body.image().unwrap().to_string();
    let town = x.s.pc.all("record").unwrap().remove(0).id;
    x.s.pc.add_map(&town, "New", b"after the backup").unwrap();
    x.s.sync_both();
    let images = x.dir().join("assets");
    for image in fs::read_dir(&images).unwrap() {
        fs::write(image.unwrap().path(), b"spoiled").unwrap();
    }
    assert!(x.s.pc.full_backup().is_err());
    let backups = || fs::read_dir(x.dir().join("backups")).unwrap().count();
    assert_eq!(backups(), 1, "a failed backup takes no room");

    assert_eq!(x.s.pc.mend_images(None).unwrap(), 1);
    assert_eq!(x.s.pc.image(&old).unwrap(), b"picture");
    assert_eq!(x.s.pc.mend_images(Some(&x.s.cloud)).unwrap(), 0);
    x.s.pc.full_backup().unwrap();
}
