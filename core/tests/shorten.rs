//! Old change files are replaced by a snapshot, and nothing is lost by it.

mod common;
use common::*;
use world_builder_core::*;

const FEW: usize = 5;

/// Two computers that worked long enough for the folder to be shortened.
fn long_work() -> (Setup, Id, Id) {
    let mut s = setup();
    s.pc.shorten_at(FEW);
    s.mac.shorten_at(FEW);
    let world = s.pc.add_world("Sample World").unwrap();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    s.pc.add_map(&coast, "Coast", b"picture").unwrap();
    let text = s.pc.add_section(&coast, "Text", "start").unwrap();
    s.sync_both();
    work(&mut s, &text, 8);
    (s, world, text)
}

fn work(s: &mut Setup, text: &str, rounds: usize) {
    for round in 0..rounds {
        s.pass(MINUTE);
        s.pc.set_text(text, &format!("PC {round}")).unwrap();
        s.sync_both();
        s.pass(MINUTE);
        s.mac.set_text(text, &format!("Mac {round}")).unwrap();
        done(s.mac.sync(&s.cloud));
        s.sync_both();
    }
}

fn open(s: &Setup, name: &str) -> Store {
    Store::open(&s.dir.path().join(name), name, s.pc_clock.clone()).unwrap()
}

#[test]
fn the_folder_stays_short() {
    let (mut s, _, text) = long_work();
    work(&mut s, &text, 12);
    let batches = s.cloud.names(FileKind::Batch).len();
    assert!(batches <= FEW + 4, "{batches} files");
    assert_eq!(s.cloud.names(FileKind::Snapshot).len(), 1);
}

#[test]
fn a_new_computer_starts_from_the_snapshot() {
    let (mut s, _, text) = long_work();
    let mut third = open(&s, "Third");
    done(third.sync(&s.cloud));
    assert_eq!(third.content().unwrap(), s.pc.content().unwrap());
    let image = third.all("map").unwrap()[0]
        .body
        .image()
        .unwrap()
        .to_string();
    assert_eq!(third.image(&image).unwrap(), b"picture");
    // Who wrote something stays known.
    let writer = |store: &Store| store.get(&text).unwrap().device;
    assert_eq!(writer(&third), writer(&s.pc));
    // It takes part like any other.
    third.set_text(&text, "From the third").unwrap();
    done(third.sync(&s.cloud));
    s.sync_both();
    assert_eq!(s.pc.text(&text).unwrap(), "From the third");
}

#[test]
fn files_the_other_computer_still_needs_stay() {
    let (mut s, _, text) = long_work();
    for round in 0..15 {
        s.pass(MINUTE);
        s.pc.set_text(&text, &format!("Alone {round}")).unwrap();
        done(s.pc.sync(&s.cloud));
    }
    assert!(s.cloud.names(FileKind::Batch).len() >= 15);
    done(s.mac.sync(&s.cloud));
    // The Mac received every step, not only the last.
    assert!(s.mac.history(&text).unwrap().len() >= 15);
    done(s.pc.sync(&s.cloud));
    done(s.pc.sync(&s.cloud));
    assert!(s.cloud.names(FileKind::Batch).len() <= FEW + 1);
}

/// A computer that is gone forever would keep the folder long.
#[test]
fn a_retired_computer_is_not_waited_for_and_may_come_back() {
    let (mut s, world, text) = long_work();
    s.mac
        .set_text(&text, "Written on the Mac, never sent")
        .unwrap();
    for round in 0..15 {
        s.pass(MINUTE);
        s.pc.add_record(&world, &format!("Alone {round}")).unwrap();
        done(s.pc.sync(&s.cloud));
    }
    let computers = s.pc.computers(&s.cloud).unwrap();
    let mac = computers.iter().find(|c| !c.this).unwrap();
    assert_eq!((mac.name.as_str(), mac.has_everything), ("MacBook", false));
    let own = s.pc.device_id().to_string();
    assert!(s.pc.retire_computer(&s.cloud, &own).is_err());
    s.pc.retire_computer(&s.cloud, &mac.id).unwrap();
    assert_eq!(s.pc.computers(&s.cloud).unwrap().len(), 1);
    done(s.pc.sync(&s.cloud));
    done(s.pc.sync(&s.cloud));
    assert!(s.cloud.names(FileKind::Batch).len() <= FEW);

    // It comes back with something of its own: it asks, and nothing is lost.
    let q = asked(s.mac.sync(&s.cloud));
    assert_eq!(q.changed_on_both, Vec::<Id>::new());
    done(s.mac.answer(&s.cloud, &q, Choice::Merge));
    s.sync_both();
    assert_eq!(s.pc.text(&text).unwrap(), "Written on the Mac, never sent");
    assert_eq!(s.mac.all("record").unwrap().len(), 16);
}

#[test]
fn an_old_backup_opened_as_a_new_computer_finds_its_way() {
    let mut s = setup();
    s.pc.shorten_at(FEW);
    s.mac.shorten_at(FEW);
    let world = s.pc.add_world("Sample World").unwrap();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    let text = s.pc.add_section(&coast, "Text", "start").unwrap();
    let old_text = s.pc.add_section(&coast, "Other", "untouched").unwrap();
    s.sync_both();
    let backup = s.pc.full_backup().unwrap();
    let kept = s.dir.path().join("kept");
    std::fs::rename(&backup, &kept).unwrap();
    work(&mut s, &text, 8);
    let new = s.dir.path().join("new");
    let mut new = Store::open_from_backup(&kept, &new, "New PC", s.pc_clock.clone()).unwrap();
    new.set_text(&old_text, "changed after the backup").unwrap();
    let q = asked(new.sync(&s.cloud));
    done(new.answer(&s.cloud, &q, Choice::Merge));
    s.sync_both();
    assert_eq!(new.content().unwrap(), s.pc.content().unwrap());
    assert_eq!(s.pc.text(&old_text).unwrap(), "changed after the backup");
    assert_eq!(s.pc.text(&text).unwrap(), "Mac 7");
}

#[test]
fn an_old_copy_of_the_same_computer_is_still_noticed() {
    let mut s = setup();
    s.pc.shorten_at(FEW);
    s.mac.shorten_at(FEW);
    let world = s.pc.add_world("Sample World").unwrap();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    let text = s.pc.add_section(&coast, "Text", "start").unwrap();
    s.sync_both();
    let backup = s.pc.full_backup().unwrap();
    let copy = s.dir.path().join("copy");
    std::fs::rename(&backup, &copy).unwrap();
    work(&mut s, &text, 8);
    let mut copy = open(&s, "copy");
    assert!(matches!(copy.sync(&s.cloud), Err(Error::NotAllowed(_))));
}

#[test]
fn a_damaged_snapshot_never_replaces_anything() {
    let (mut s, _, text) = long_work();
    let name = s.cloud.names(FileKind::Snapshot).remove(0);
    let good = s.cloud.get(FileKind::Snapshot, &name).unwrap();
    s.cloud
        .tamper(FileKind::Snapshot, &name, &good[..good.len() - 2]);
    let mut third = open(&s, "Third");
    done(third.sync(&s.cloud));
    assert!(third.content().unwrap().is_empty());
    // The others notice when they want to shorten, and write a good one.
    work(&mut s, &text, 8);
    done(third.sync(&s.cloud));
    assert_eq!(third.content().unwrap(), s.pc.content().unwrap());
}

#[test]
fn a_connection_that_drops_while_shortening_does_no_harm() {
    for lose_answer in [false, true] {
        let (mut s, _, text) = long_work();
        for left in 0..40 {
            s.pass(MINUTE);
            s.pc.set_text(&text, &format!("Text {left}")).unwrap();
            let broken = Flaky {
                cloud: &s.cloud,
                left: std::cell::Cell::new(left % 20),
                lose_answer,
            };
            let _ = s.pc.sync(&broken);
            if left % 3 == 0 {
                done(s.pc.sync(&s.cloud));
                done(s.mac.sync(&s.cloud));
            }
        }
        s.sync_both();
        let mut third = open(&s, "Third");
        done(third.sync(&s.cloud));
        assert_eq!(third.content().unwrap(), s.pc.content().unwrap());
    }
}

/// The one that was there may be all that is left of removed files, so it goes
/// only after the new one has been read back.
#[test]
fn an_old_snapshot_stays_until_a_newer_one_is_there() {
    let (mut s, _, text) = long_work();
    // Only the Mac works, so the PC's own number stays the same.
    let mut before = s.cloud.names(FileKind::Snapshot);
    for round in 0..40 {
        s.pass(MINUTE);
        s.mac.set_text(&text, &format!("Mac only {round}")).unwrap();
        done(s.mac.sync(&s.cloud));
        // The connection drops at a different moment each time.
        let broken = Flaky {
            cloud: &s.cloud,
            left: std::cell::Cell::new(round),
            lose_answer: false,
        };
        let _ = s.pc.sync(&broken);
        let now = s.cloud.names(FileKind::Snapshot);
        assert!(before.iter().any(|name| now.contains(name)) || now.len() == 1);
        assert!(!now.is_empty());
        before = now;
        let mut third = open(&s, &format!("Third {round}"));
        done(third.sync(&s.cloud));
        assert_eq!(third.text(&text).unwrap(), format!("Mac only {round}"));
        let id = third.device_id().to_string();
        drop(third);
        s.mac.retire_computer(&s.cloud, &id).unwrap();
        s.sync_both();
    }
}
