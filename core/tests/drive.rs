//! The synchronization tests once more, against the simulated Google Drive, and
//! what is special about Drive. In this file `setup()` uses the simulation.

#[path = "sync.rs"]
mod same_tests;
use same_tests::common::drive::{SimulatedDrive, Trouble, simulated};
use same_tests::common::*;
use world_builder_core::*;

struct Two {
    s: Setup,
    drive: DriveTransport<SimulatedDrive>,
    world: Id,
}

/// Two computers with one record, and a Drive the test can disturb.
fn two() -> Two {
    let mut s = setup();
    let drive = simulated(s.server.clone());
    let world = s.pc.add_world("Sample World").unwrap();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    s.pc.add_map(&coast, "Coast", b"picture").unwrap();
    Two { s, drive, world }
}

impl Two {
    fn sync_both(&mut self) {
        done(self.s.pc.sync(&self.drive));
        done(self.s.mac.sync(&self.drive));
        done(self.s.pc.sync(&self.drive));
        self.s.assert_equal();
    }

    fn trouble(&self, part: &'static str, trouble: Trouble) {
        let mut list = self.drive.connection().trouble.borrow_mut();
        list.push((part, trouble));
    }
}

#[test]
fn a_busy_drive_is_asked_again_with_longer_pauses() {
    let mut t = two();
    for (status, reason) in [
        (403, "userRateLimitExceeded"),
        (429, "rateLimitExceeded"),
        (500, "backendError"),
    ] {
        t.trouble("uploadType=multipart", Trouble::Refuse(status, reason));
    }
    t.sync_both();
    let waited: Vec<u64> = {
        let waited = t.drive.connection().waited.borrow();
        waited.iter().map(|d| d.as_secs()).collect()
    };
    assert_eq!(waited.len(), 3);
    assert!(waited[0] >= 1 && waited[1] >= 2 && waited[2] >= 4);
}

#[test]
fn a_drive_that_stays_busy_counts_as_offline() {
    let mut t = two();
    for _ in 0..6 {
        t.trouble("files?", Trouble::Refuse(503, "backendError"));
    }
    assert!(matches!(t.s.pc.sync(&t.drive), Err(Error::Offline(_))));
    t.sync_both();
}

#[test]
fn an_expired_token_is_renewed_and_a_lost_sign_in_is_reported() {
    let mut t = two();
    t.drive.connection().token_lasts.set(2);
    t.sync_both();
    t.drive.connection().signed_out.set(true);
    let mut store = t.s.pc;
    store
        .add_record(&t.world, "Written while signed out")
        .unwrap();
    assert!(matches!(store.sync(&t.drive), Err(Error::SignIn)));
    assert_eq!(store.sync_status().unwrap().unsent, 1);
    t.drive.connection().signed_out.set(false);
    done(store.sync(&t.drive));
    assert_eq!(store.sync_status().unwrap().unsent, 0);
}

#[test]
fn a_full_drive_is_reported_and_nothing_is_lost() {
    let mut t = two();
    t.trouble(
        "uploadType=multipart",
        Trouble::Refuse(403, "storageQuotaExceeded"),
    );
    assert!(matches!(t.s.pc.sync(&t.drive), Err(Error::CloudFull)));
    t.sync_both();
}

#[test]
fn an_upload_that_arrived_without_an_answer_is_not_doubled() {
    let mut t = two();
    // Within one synchronization the number given in advance prevents it.
    t.trouble("uploadType=multipart", Trouble::DoneButFailed);
    // After a lost connection the next one finds the file.
    t.trouble("uploadType=multipart", Trouble::LoseAnswer);
    assert!(matches!(t.s.pc.sync(&t.drive), Err(Error::Offline(_))));
    t.sync_both();
    let drive = t.drive.connection();
    for kind in [FileKind::Batch, FileKind::Image, FileKind::Status] {
        for name in t.drive.list(kind).unwrap() {
            assert_eq!(drive.copies(&name), 1, "{kind:?}");
        }
    }
    assert_eq!(drive.copies("Eä the World Builder"), 1);
}

#[test]
fn the_folder_of_earlier_versions_is_used_on_and_gets_the_new_name() {
    let mut t = two();
    t.sync_both();
    let (new, old) = ("Eä the World Builder", "World Builder");
    // As version 0.18.0 left it.
    t.drive.connection().rename(new, old);
    // The folder is looked for once after each start.
    let next_day = |t: &mut Two, name: &str| {
        t.s.pc.add_record(&t.world, name).unwrap();
        let drive = DriveTransport::new(t.drive.connection());
        done(t.s.pc.sync(&drive));
        done(t.s.mac.sync(&drive));
        done(t.s.pc.sync(&drive));
        t.s.assert_equal();
    };
    // Without the right to rename, the work still arrives.
    t.trouble(
        "PATCH https://www.googleapis.com/drive",
        Trouble::Refuse(403, "x"),
    );
    next_day(&mut t, "First");
    assert_eq!(t.drive.connection().copies(old), 1);
    next_day(&mut t, "Second");
    let drive = t.drive.connection();
    assert_eq!((drive.copies(old), drive.copies(new)), (0, 1));
    // A name the user chose stays.
    drive.rename(new, "My notes");
    next_day(&mut t, "Third");
    let drive = t.drive.connection();
    assert_eq!((drive.copies("My notes"), drive.copies(new)), (1, 0));
}

#[test]
fn doubled_files_change_nothing() {
    let mut t = two();
    t.sync_both();
    t.drive.connection().double_everything();
    let batches = t.drive.list(FileKind::Batch).unwrap().len();
    for round in 0..4 {
        let store = if round % 2 == 0 {
            &mut t.s.pc
        } else {
            &mut t.s.mac
        };
        store
            .add_record(&t.world, &format!("Record {round}"))
            .unwrap();
        t.sync_both();
    }
    assert_eq!(t.drive.list(FileKind::Batch).unwrap().len(), batches + 4);
    // A computer that joins now reads the doubled files.
    let mut third =
        Store::open(&t.s.dir.path().join("third"), "Third", t.s.pc_clock.clone()).unwrap();
    done(third.sync(&t.drive));
    assert_eq!(third.content().unwrap(), t.s.pc.content().unwrap());
}

#[test]
fn a_list_that_lags_only_delays() {
    let mut t = two();
    t.drive.connection().lag.set(7);
    let mut written = 1;
    for round in 0..30 {
        let store = if round % 2 == 0 {
            &mut t.s.pc
        } else {
            &mut t.s.mac
        };
        if let Some(world) = store.all("world").unwrap().first() {
            store
                .add_record(&world.id.clone(), &format!("Record {round}"))
                .unwrap();
            written += 1;
        }
        match store.sync(&t.drive) {
            Ok(Outcome::Ask(q)) => done(store.answer(&t.drive, &q, Choice::Merge)),
            // An image that is not listed yet: it tries again next time.
            Err(Error::Offline(_)) => {}
            other => drop(other.unwrap()),
        }
    }
    t.drive.connection().lag.set(0);
    for _ in 0..8 {
        for store in [&mut t.s.pc, &mut t.s.mac] {
            if let Outcome::Ask(q) = store.sync(&t.drive).unwrap() {
                done(store.answer(&t.drive, &q, Choice::Merge));
            }
        }
    }
    t.s.assert_equal();
    assert!(written > 16, "both should have written: {written}");
    assert_eq!(t.s.pc.all("record").unwrap().len(), written);
}

#[test]
fn a_large_image_takes_the_other_way_and_arrives_whole() {
    let mut t = two();
    let large: Vec<u8> = (0..6_000_000u32).map(|i| (i % 253) as u8).collect();
    let record = t.s.pc.add_record(&t.world, "Large").unwrap();
    let map = t.s.pc.add_map(&record, "Large", &large).unwrap();
    t.trouble("PUT", Trouble::DoneButFailed);
    t.sync_both();
    let image = t.s.mac.get(&map).unwrap().body.image().unwrap().to_string();
    assert!(t.s.mac.image(&image).unwrap() == large);
    assert_eq!(t.drive.connection().copies(&image), 1);
}

#[test]
fn an_emptied_drive_is_filled_again() {
    let mut t = two();
    t.sync_both();
    t.drive.connection().throw_all_away();
    done(t.s.pc.sync(&t.drive));
    // It might only be a late list, so it waits a little.
    assert!(t.drive.list(FileKind::Snapshot).unwrap().is_empty());
    t.s.pass(HOUR);
    done(t.s.pc.sync(&t.drive));
    let mut third =
        Store::open(&t.s.dir.path().join("third"), "Third", t.s.pc_clock.clone()).unwrap();
    done(third.sync(&t.drive));
    assert_eq!(third.content().unwrap(), t.s.pc.content().unwrap());
    let image = third.all("map").unwrap()[0]
        .body
        .image()
        .unwrap()
        .to_string();
    assert_eq!(third.image(&image).unwrap(), b"picture");
    t.sync_both();
}
