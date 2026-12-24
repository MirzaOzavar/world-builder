//! Question 1 of the design document: do changes, maps and images travel both
//! ways, also when the connection or a file is bad?

mod common;
use common::*;
use std::cell::Cell;
use std::fs;
use world_builder_core::*;

#[test]
fn changes_travel_both_ways_without_a_question() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let town = s.pc.add_record(&world, "Akçakale").unwrap();
    let about =
        s.pc.add_section(&town, "Description", "A harbour town.")
            .unwrap();
    s.sync_both();
    assert_eq!(s.mac.text(&about).unwrap(), "A harbour town.");

    s.mac
        .set_text(&about, "A harbour town with a lighthouse.")
        .unwrap();
    done(s.mac.sync(&s.cloud));
    done(s.pc.sync(&s.cloud));
    assert_eq!(
        s.pc.text(&about).unwrap(),
        "A harbour town with a lighthouse."
    );
    s.assert_equal();
}

#[test]
fn maps_and_images_travel_both_ways() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let picture: Vec<u8> = (0..300_000u32).map(|i| (i * 7 % 251) as u8).collect();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    let map = s.pc.add_map(&coast, "Coast", &picture).unwrap();
    let pin = Body::Pin {
        map: map.clone(),
        record: None,
        title: "Cove".into(),
        note: String::new(),
        x: 250_000,
        y: 710_000,
        icon: String::new(),
        color: String::new(),
        from_zoom: 0,
        visibility: Visibility::Private,
        home: Home::World,
    };
    s.pc.add(pin).unwrap();
    s.sync_both();
    let image = |store: &Store, id: &str| {
        let item = store.get(id).unwrap();
        store.image(item.body.image().unwrap()).unwrap()
    };
    assert_eq!(image(&s.mac, &map), picture);
    assert_eq!(s.mac.children("pin", &map).unwrap().len(), 1);

    let second = s.mac.add_map(&coast, "Hills", b"another picture").unwrap();
    s.sync_both();
    assert_eq!(image(&s.pc, &second), b"another picture");
}

#[test]
fn status_tells_when_it_is_safe_to_switch() {
    let mut s = setup();
    done(s.mac.sync(&s.cloud));
    s.pc.add_world("Sample World").unwrap();
    assert_eq!(s.pc.sync_status().unwrap().unsent, 1);
    done(s.pc.sync(&s.cloud));
    let sent = s.pc.sync_status().unwrap();
    assert_eq!((sent.unsent, sent.others_have_everything), (0, false));
    done(s.mac.sync(&s.cloud));
    done(s.pc.sync(&s.cloud));
    assert!(s.pc.sync_status().unwrap().others_have_everything);
}

#[test]
fn nothing_new_means_nothing_is_sent() {
    let mut s = setup();
    s.pc.add_world("Sample World").unwrap();
    s.sync_both();
    for _ in 0..5 {
        let idle = Outcome::Done {
            sent: 0,
            received: 0,
        };
        assert_eq!(s.pc.sync(&s.cloud).unwrap(), idle);
        assert_eq!(s.mac.sync(&s.cloud).unwrap(), idle);
    }
}

/// Breaks the connection at every possible point, with and without the
/// operation reaching the server, and then tries again.
#[test]
fn a_dropped_connection_loses_and_repeats_nothing() {
    for lose_answer in [false, true] {
        for stop_after in 0..14 {
            let mut s = setup();
            let world = s.pc.add_world("Sample World").unwrap();
            let coast = s.pc.add_record(&world, "The coast").unwrap();
            s.pc.add_map(&coast, "Coast", b"picture").unwrap();
            let broken = |cloud| Flaky {
                cloud,
                left: Cell::new(stop_after),
                lose_answer,
            };
            let _ = s.pc.sync(&broken(&s.cloud));
            s.pc.add_record(&world, "Written while offline").unwrap();
            done(s.pc.sync(&s.cloud));
            let _ = s.mac.sync(&broken(&s.cloud));
            s.sync_both();
            assert_eq!(s.mac.all("record").unwrap().len(), 2);
            assert_eq!(s.mac.all("map").unwrap().len(), 1);
        }
    }
}

#[test]
fn a_damaged_file_is_refused_and_changes_nothing() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    s.pc.add_map(&coast, "Coast", b"picture").unwrap();
    done(s.pc.sync(&s.cloud));
    for folder in ["batches", "images"] {
        let dir = s.dir.path().join("cloud").join(folder);
        let file = fs::read_dir(dir).unwrap().next().unwrap().unwrap().path();
        let good = fs::read(&file).unwrap();
        fs::write(&file, &good[..good.len() - 2]).unwrap();
        assert!(matches!(s.mac.sync(&s.cloud), Err(Error::Damaged(_))));
        assert!(s.mac.content().unwrap().is_empty());
        fs::write(&file, &good).unwrap();
    }
    s.sync_both();
}

#[test]
fn a_batch_that_arrives_before_an_earlier_one_waits() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    done(s.pc.sync(&s.cloud));
    s.pc.add_record(&world, "Second").unwrap();
    done(s.pc.sync(&s.cloud));
    let dir = s.dir.path().join("cloud/batches");
    let mut files: Vec<_> = fs::read_dir(dir)
        .unwrap()
        .map(|f| f.unwrap().path())
        .collect();
    files.sort();
    let hidden = s.dir.path().join("not-listed-yet");
    fs::rename(&files[0], &hidden).unwrap();
    done(s.mac.sync(&s.cloud));
    assert!(s.mac.content().unwrap().is_empty());
    fs::rename(&hidden, &files[0]).unwrap();
    s.sync_both();
    assert_eq!(s.mac.all("record").unwrap().len(), 1);
}

#[test]
fn an_older_application_stops_writing() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    s.sync_both();
    // A newer version of the application has been at work elsewhere.
    s.cloud
        .put_status("newer", br#"{"data_version": 999, "something": "unknown"}"#)
        .unwrap();
    assert!(matches!(
        s.pc.sync(&s.cloud),
        Err(Error::UpdateRequired { needed: 999 })
    ));
    assert!(matches!(
        s.pc.add_record(&world, "Too late"),
        Err(Error::UpdateRequired { needed: 999 })
    ));
    // Reading still works.
    assert_eq!(s.pc.all("world").unwrap().len(), 1);
}

#[test]
fn a_database_copied_between_computers_is_noticed() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    done(s.pc.sync(&s.cloud));
    let copy = s.dir.path().join("copy");
    let backup = s.pc.full_backup().unwrap();
    fs::create_dir_all(&copy).unwrap();
    fs::copy(backup.join("world.db"), copy.join("world.db")).unwrap();
    let mut twin = Store::open(&copy, "Twin", s.pc_clock.clone()).unwrap();
    s.pc.add_record(&world, "From the PC").unwrap();
    done(s.pc.sync(&s.cloud));
    twin.add_record(&world, "From the twin").unwrap();
    assert!(matches!(twin.sync(&s.cloud), Err(Error::NotAllowed(_))));
}

/// The upload arrived, its answer was lost, and then an update of the
/// application wrote the same changes a little differently.
#[test]
fn a_batch_that_arrived_before_an_update_is_not_a_problem() {
    let mut s = setup();
    s.pc.add_world("Sample World").unwrap();
    let broken = Flaky {
        cloud: &s.cloud,
        left: Cell::new(3),
        lose_answer: true,
    };
    assert!(s.pc.sync(&broken).is_err());
    let dir = s.dir.path().join("cloud/batches");
    let file = fs::read_dir(dir).unwrap().next().unwrap().unwrap().path();
    let text = fs::read_to_string(&file).unwrap();
    let json = text.split_once('\n').unwrap().1.replacen('{', "{ ", 1);
    let sum = world_builder_core::model::sha256(json.as_bytes());
    fs::write(&file, format!("{sum}\n{json}")).unwrap();
    s.sync_both();
    assert_eq!(s.mac.all("world").unwrap().len(), 1);
}
