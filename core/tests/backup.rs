//! Backups: one full backup always exists, and going back is safe for sync.

mod common;
use common::*;
use std::fs;
use world_builder_core::*;

fn folders(s: &Setup) -> Vec<String> {
    let mut names: Vec<_> = fs::read_dir(s.dir.path().join("pc/backups"))
        .unwrap()
        .map(|f| f.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

#[test]
fn one_full_backup_stays_however_old() {
    let mut s = setup();
    s.pc.add_world("Sample World").unwrap();
    let first = s.pc.full_backup().unwrap();
    s.pass(400 * DAY_MS);
    done(s.pc.sync(&s.cloud));
    assert!(first.exists());
    let second = s.pc.full_backup().unwrap();
    assert!(!first.exists());
    assert_eq!(s.pc.latest_full_backup().unwrap(), Some(second));
    assert_eq!(folders(&s).len(), 1);
}

#[test]
fn a_failed_backup_leaves_the_old_one() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    s.pc.add_map(&coast, "Coast", b"picture").unwrap();
    let good = s.pc.full_backup().unwrap();
    s.pass(DAY_MS);
    let image = fs::read_dir(s.dir.path().join("pc/assets"))
        .unwrap()
        .next()
        .unwrap()
        .unwrap();
    fs::write(image.path(), b"damaged").unwrap();
    assert!(s.pc.full_backup().is_err());
    assert_eq!(s.pc.latest_full_backup().unwrap(), Some(good));
}

#[test]
fn restoring_brings_everything_back_on_both_computers() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    let town = s.pc.add_record(&world, "Akçakale").unwrap();
    let about = s.pc.add_section(&town, "Description", "Original.").unwrap();
    s.pc.add_map(&coast, "Coast", b"picture").unwrap();
    s.sync_both();
    let then = s.pc.content().unwrap();
    let backup = s.pc.full_backup().unwrap();
    s.pass(HOUR);
    s.pc.set_text(&about, "Spoiled.").unwrap();
    s.pc.delete(&town).unwrap();
    let extra = s.pc.add_record(&world, "Extra").unwrap();
    s.sync_both();
    s.pc.restore_backup(&backup).unwrap();
    s.sync_both();
    let mut now = s.mac.content().unwrap();
    now.retain(|(id, ..)| *id != extra);
    assert_eq!(now, then);
    assert!(s.mac.get(&extra).is_err());
}

#[test]
fn a_new_computer_can_start_from_the_backup_and_catch_up() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    s.pc.add_map(&coast, "Coast", b"picture").unwrap();
    s.sync_both();
    s.pc.add_record(&world, "Not sent before the backup")
        .unwrap();
    let backup = s.pc.full_backup().unwrap();
    // The PC goes on after the backup, then breaks down.
    done(s.pc.sync(&s.cloud));
    s.pc.add_record(&world, "After the backup").unwrap();
    done(s.pc.sync(&s.cloud));

    let dir = s.dir.path().join("new-pc");
    let mut new_pc = Store::open_from_backup(&backup, &dir, "New PC", s.pc_clock.clone()).unwrap();
    assert_ne!(new_pc.device_id(), s.pc.device_id());
    if let Outcome::Ask(q) = new_pc.sync(&s.cloud).unwrap() {
        done(new_pc.answer(&s.cloud, &q, Choice::Merge));
    }
    done(s.mac.sync(&s.cloud));
    done(new_pc.sync(&s.cloud));
    assert_eq!(new_pc.all("record").unwrap().len(), 3);
    assert_eq!(new_pc.content().unwrap(), s.mac.content().unwrap());
    let map = &new_pc.all("map").unwrap()[0];
    assert_eq!(new_pc.image(map.body.image().unwrap()).unwrap(), b"picture");
}

#[test]
fn an_empty_new_computer_receives_everything() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    s.pc.add_record(&world, "Akçakale").unwrap();
    s.sync_both();
    s.mac.add_record(&world, "Demirtepe").unwrap();
    s.sync_both();
    let mut third = Store::open(&s.dir.path().join("third"), "Third", s.pc_clock.clone()).unwrap();
    done(third.sync(&s.cloud));
    assert_eq!(third.content().unwrap(), s.pc.content().unwrap());
}

#[test]
fn a_third_computer_waits_while_the_other_two_have_an_open_question() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    s.sync_both();
    let early = FolderTransport::new(&s.dir.path().join("early"), s.server.clone()).unwrap();
    s.pc.add_record(&world, "From the PC").unwrap();
    s.mac.add_record(&world, "From the Mac").unwrap();
    // Both upload at the same moment.
    done(s.pc.sync(&early));
    done(s.mac.sync(&s.cloud));
    for f in fs::read_dir(s.dir.path().join("early/batches")).unwrap() {
        let f = f.unwrap();
        fs::copy(
            f.path(),
            s.dir.path().join("cloud/batches").join(f.file_name()),
        )
        .unwrap();
    }
    let mut third = Store::open(&s.dir.path().join("third"), "Third", s.pc_clock.clone()).unwrap();
    assert_eq!(third.sync(&s.cloud).unwrap(), Outcome::WaitForOthers);
    let q = asked(s.mac.sync(&s.cloud));
    done(s.mac.answer(&s.cloud, &q, Choice::Merge));
    done(third.sync(&s.cloud));
    assert_eq!(third.all("record").unwrap().len(), 2);
}

#[test]
fn an_image_that_only_the_history_knows_is_in_the_backup() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    let map = s.pc.add_map(&coast, "Coast", b"old drawing").unwrap();
    let new = s.pc.save_image(b"new drawing").unwrap();
    let mut body = s.pc.get(&map).unwrap().body;
    if let Body::Map { image, .. } = &mut body {
        *image = new;
    }
    s.pc.put(&map, &body).unwrap();
    let backup = s.pc.full_backup().unwrap();
    let dir = s.dir.path().join("new-pc");
    let new_pc = Store::open_from_backup(&backup, &dir, "New PC", s.pc_clock.clone()).unwrap();
    let first = new_pc.history(&map).unwrap().pop().unwrap();
    assert_eq!(
        new_pc.image(first.body.image().unwrap()).unwrap(),
        b"old drawing"
    );
}

/// Both wrote the same without knowing of each other, so nobody was asked and
/// nobody had to send an answer.
#[test]
fn a_third_computer_does_not_wait_when_the_others_agree() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    let text = s.pc.add_section(&coast, "Text", "start").unwrap();
    s.sync_both();
    let early = FolderTransport::new(&s.dir.path().join("early"), s.server.clone()).unwrap();
    for store in [&mut s.pc, &mut s.mac] {
        store.set_text(&text, "the same").unwrap();
    }
    for name in s.cloud.names(FileKind::Batch) {
        let bytes = s.cloud.get(FileKind::Batch, &name).unwrap();
        early.put(FileKind::Batch, &name, &bytes).unwrap();
    }
    done(s.pc.sync(&early));
    done(s.mac.sync(&s.cloud));
    for name in early.list(FileKind::Batch).unwrap() {
        let bytes = early.get(FileKind::Batch, &name).unwrap();
        s.cloud.put(FileKind::Batch, &name, &bytes).unwrap();
    }
    s.sync_both();
    let mut third = Store::open(&s.dir.path().join("third"), "Third", s.pc_clock.clone()).unwrap();
    done(third.sync(&s.cloud));
    assert_eq!(third.content().unwrap(), s.pc.content().unwrap());
}

#[test]
fn going_back_can_be_undone_and_lists_what_there_is() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let town = s.pc.add_record(&world, "Akçakale").unwrap();
    let about = s.pc.add_section(&town, "Description", "Original.").unwrap();
    s.sync_both();
    s.pc.full_backup().unwrap();
    s.pass(HOUR);
    s.pc.set_text(&about, "Newer.").unwrap();
    s.sync_both();
    let newer = s.pc.content().unwrap();

    let list = s.pc.all_backups().unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].kind, BackupKind::Full);
    assert_eq!(s.pc.return_to(&list[0].name).unwrap(), 1);
    s.sync_both();
    assert_eq!(s.mac.text(&about).unwrap(), "Original.");

    // Twice in the same moment: each keeps what was there.
    let list = s.pc.all_backups().unwrap();
    assert_eq!(list[0].kind, BackupKind::BeforeReturn);
    s.pc.return_to(&list[0].name).unwrap();
    s.sync_both();
    assert_eq!(s.pc.content().unwrap(), newer);
    assert_eq!(s.mac.content().unwrap(), newer);
    assert_eq!(s.pc.all_backups().unwrap().len(), 3);
    assert!(s.pc.return_to("../elsewhere").is_err());

    // Only the full one stays for good.
    s.pass(31 * DAY_MS);
    s.pc.full_backup().unwrap();
    assert_eq!(s.pc.all_backups().unwrap().len(), 1);
}
