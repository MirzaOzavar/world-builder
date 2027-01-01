//! Project rule 1: older worlds open without loss.
//!
//! `tests/formats` holds a sample of every data version. The samples are never
//! edited. When a new version changes something on purpose, `expected` below
//! says what.

mod common;
use common::*;
use serde_json::Value;
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use world_builder_core::*;

fn sample(version: u32) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests/formats")
        .join(format!("v{version}"))
}

/// What the sample must look like after it was opened by this version.
fn expected(version: u32) -> Vec<(Id, Body, bool)> {
    let text = fs::read_to_string(sample(version).join("content.json")).unwrap();
    let mut content: Value = serde_json::from_str(&text).unwrap();
    for item in content.as_array_mut().unwrap() {
        as_now(version, &mut item[1]);
    }
    serde_json::from_value(content).unwrap()
}

fn copy_folder(from: &Path, to: &Path) {
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let path = entry.unwrap().path();
        let target = to.join(path.file_name().unwrap());
        if path.is_dir() {
            copy_folder(&path, &target);
        } else {
            fs::copy(&path, &target).unwrap();
        }
    }
}

fn images_are_there(store: &Store, version: u32) {
    let content = store.content().unwrap();
    let images: BTreeSet<_> = content.iter().flat_map(|(_, b, _)| b.images()).collect();
    // Kept like an image: since version 2 the relief of a map, since version 3 its
    // coast, since version 4 the colors of a political map, and since version 17 its
    // painted looks.
    let painted = usize::from(version >= 17);
    assert_eq!(images.len(), version.min(4) as usize + 1 + painted);
    for image in images {
        store.image(image).unwrap();
    }
}

#[test]
fn every_version_has_a_sample_with_every_kind_of_item() {
    for version in 1..=DATA_VERSION {
        let kinds: BTreeSet<_> = expected(version).iter().map(|(_, b, _)| b.kind()).collect();
        // Political maps came with version 4, roads with 5,
        // stops with 6, secrets with 7, fights and their fighters with 8,
        // creatures with 9, stars with 12, and the steps, cards and happenings
        // of a session with 19, the place of the party with 20, and the date of
        // today with 21. What only some players see came with 25,
        // and the headings under which they find records with 26.
        // Random tables came with 27.
        let expected = match version {
            ..4 => 19,
            4 => 20,
            5 => 21,
            6 => 22,
            7 => 23,
            8 => 25,
            9..12 => 26,
            12..19 => 27,
            19 => 30,
            20 => 31,
            21..25 => 32,
            25 => 33,
            26 => 34,
            _ => 35,
        };
        assert_eq!(kinds.len(), expected, "version {version}: {kinds:?}");
    }
}

#[test]
fn databases_of_every_version_open_unchanged() {
    for version in 1..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        assert_eq!(store.content().unwrap(), expected(version));
        images_are_there(&store, version);
        for (id, ..) in expected(version) {
            assert!(!store.history(&id).unwrap().is_empty(), "history of {id}");
        }
    }
}

#[test]
fn backups_of_every_version_can_be_restored() {
    for version in 1..=DATA_VERSION {
        let mut s = setup();
        let backup = s.dir.path().join("old-backup");
        copy_folder(&sample(version).join("backup"), &backup);
        let before = fs::read(backup.join("world.db")).unwrap();
        s.pc.restore_backup(&backup).unwrap();
        assert_eq!(s.pc.content().unwrap(), expected(version));
        images_are_there(&s.pc, version);
        assert_eq!(fs::read(backup.join("world.db")).unwrap(), before);
    }
}

#[test]
fn change_files_of_every_version_can_be_received() {
    for version in 1..=DATA_VERSION {
        let mut s = setup();
        let folder = s.dir.path().join("old-cloud");
        copy_folder(&sample(version).join("cloud"), &folder);
        let cloud = FolderTransport::new(&folder, s.server.clone()).unwrap();
        done(s.mac.sync(&cloud));
        images_are_there(&s.mac, version);
        // The computer that sent them had one more change it had not sent.
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let mut pc = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        assert_eq!(pc.sync_status().unwrap().unsent, 1);
        done(pc.sync(&cloud));
        done(s.mac.sync(&cloud));
        assert_eq!(s.mac.content().unwrap(), expected(version));
    }
}

#[test]
fn a_new_computer_starts_from_snapshots_of_every_version() {
    for version in 1..=DATA_VERSION {
        let mut s = setup();
        let folder = s.dir.path().join("short-cloud");
        let sample = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("tests/formats")
            .join(format!("short-cloud-v{version}"));
        copy_folder(&sample, &folder);
        let cloud = FolderTransport::new(&folder, s.server.clone()).unwrap();
        assert_eq!(cloud.list(FileKind::Snapshot).unwrap().len(), 1);
        assert_eq!(cloud.list(FileKind::Batch).unwrap().len(), 1);
        done(s.mac.sync(&cloud));
        assert_eq!(s.mac.content().unwrap(), expected(version));
        images_are_there(&s.mac, version);
    }
}

/// Nothing in the first version could have one, and nothing else changed.
#[test]
fn a_map_of_the_first_version_has_no_relief() {
    let s = setup();
    let dir = s.dir.path().join("old");
    copy_folder(&sample(1).join("backup"), &dir);
    let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
    let maps = store.all("map").unwrap();
    assert_eq!(maps.len(), 1);
    assert!(matches!(maps[0].body, Body::Map { relief: None, .. }));
}

#[test]
fn a_map_of_an_earlier_version_keeps_its_relief_and_has_no_coast() {
    for version in 1..=2 {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        let Body::Map { relief, coast, .. } = store.all("map").unwrap().remove(0).body else {
            unreachable!()
        };
        assert_eq!(coast, None);
        let heights = relief.map(|r| store.image(&r).unwrap());
        assert_eq!(heights, (version == 2).then(|| b"heights".to_vec()));
    }
}

#[test]
fn a_map_has_a_size_since_the_tenth_version() {
    for version in 1..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        let Body::Map { size, .. } = store.all("map").unwrap().remove(0).body else {
            unreachable!()
        };
        assert_eq!(size, (version >= 10).then_some([1_200_000, 800_500]));
    }
}

#[test]
fn a_pin_has_a_size_since_the_eleventh_version() {
    for version in 1..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        let pins = store.all("pin").unwrap();
        assert_eq!(pins.len(), 2);
        for pin in pins {
            let usual = if version < 11 { 100 } else { 65 };
            assert!(matches!(pin.body, Body::Pin { size, .. } if size == usual));
        }
    }
}

#[test]
fn only_since_the_thirteenth_version_a_road_can_be_automatic() {
    for version in 5..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        let roads = store.all("road").unwrap();
        assert_eq!(roads.len(), 1);
        for road in roads {
            assert!(
                matches!(road.body, Body::Road { automatic, .. } if automatic == (version >= 13))
            );
        }
    }
}

#[test]
fn a_map_has_a_size_for_its_pins_since_the_fourteenth_version() {
    for version in 1..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        let Body::Map { pin_size, .. } = store.all("map").unwrap().remove(0).body else {
            unreachable!()
        };
        assert_eq!(pin_size, if version < 14 { 100 } else { 80 });
    }
}

#[test]
fn a_map_can_have_a_look_of_its_own_since_the_sixteenth_version() {
    for version in 1..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        let Body::Map { styles, .. } = store.all("map").unwrap().remove(0).body else {
            unreachable!()
        };
        let forest = styles.map(|s| s["forest"].clone());
        assert_eq!(forest.as_deref(), (version >= 16).then_some("autumn"));
    }
}

#[test]
fn parts_of_a_map_can_look_different_since_the_seventeenth_version() {
    for version in 1..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        let Body::Map { painted, .. } = store.all("map").unwrap().remove(0).body else {
            unreachable!()
        };
        assert_eq!(painted.is_some(), version >= 17);
        for pin in store.all("pin").unwrap() {
            let wanted = (version >= 17).then_some("wooden");
            assert!(matches!(pin.body, Body::Pin { style, .. } if style.as_deref() == wanted));
        }
        for road in store.all("road").unwrap() {
            let wanted = (version >= 17).then_some("paved");
            assert!(matches!(road.body, Body::Road { style, .. } if style.as_deref() == wanted));
        }
    }
}

#[test]
fn a_road_can_be_shaped_by_hand_since_the_eighteenth_version() {
    for version in 5..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        for road in store.all("road").unwrap() {
            let Body::Road { joints, points, .. } = road.body else {
                unreachable!()
            };
            assert_eq!(joints, (version >= 18).then(|| vec![[300_000, 900_000]]));
            assert_eq!(points.len(), 3);
        }
    }
}

#[test]
fn a_calendar_has_weekdays_since_the_twenty_first_version() {
    for version in 1..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        let world = store.all("world").unwrap().remove(0).id;
        let calendar = store.all("calendar").unwrap().remove(0);
        let Body::Calendar { months, week, .. } = calendar.body else {
            unreachable!()
        };
        assert_eq!(months.len(), 3);
        let days = if version < 21 { 7 } else { 3 };
        assert_eq!(week.days.len(), days);
        let campaign = store
            .children("campaign", &world)
            .unwrap()
            .into_iter()
            .find(|c| matches!(&c.body, Body::Campaign { name, .. } if name == "The Salt Road"))
            .unwrap();
        let view = store.view(Scope::Campaign(&campaign.id), Viewer::Owner);
        let today = view.unwrap().today().unwrap();
        assert_eq!(today.is_some(), version >= 21);
    }
}

#[test]
fn a_link_can_keep_its_words_since_the_twenty_third_version() {
    for version in 1..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        let sections = store.all("section").unwrap();
        let has = |words: &str| {
            sections.iter().any(|s| {
                matches!(&s.body, Body::Section { content: Content::Text(t), .. } if t.contains(words))
            })
        };
        assert!(has("[Akçakale](record:"));
        assert_eq!(has("#written)"), version >= 23);
    }
}

#[test]
fn a_step_can_link_to_records_by_its_name_since_the_twenty_fourth_version() {
    for version in 19..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        let steps = store.all("step").unwrap();
        let names: Vec<_> = steps
            .iter()
            .filter_map(|s| match &s.body {
                Body::Step { name, .. } => Some(name.as_str()),
                _ => None,
            })
            .collect();
        assert!(names.contains(&"The dark lighthouse"));
        let up = names.iter().find(|n| n.starts_with("Up the stairs"));
        let up = up.unwrap();
        assert_eq!(up.contains("(record:"), version >= 24);
        let now = "Up the stairs with Kral Orhun";
        let read = if version >= 24 { now } else { "Up the stairs" };
        assert_eq!(in_words(up), read);
    }
}

#[test]
fn what_was_open_stays_open_to_every_player_since_the_twenty_fifth_version() {
    for version in 1..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        let mut told = 0;
        for campaign in store.all("campaign").unwrap() {
            let here = Scope::Campaign(&campaign.id);
            let seen = |viewer| {
                let view = store.view(here, viewer).unwrap();
                let records = view.records().unwrap();
                let pages = records.iter().map(|r| view.page(&r.id).unwrap());
                (pages.collect::<Vec<_>>(), view.maps().unwrap())
            };
            assert_eq!(seen(Viewer::Player), seen(Viewer::One("somebody")));
            for item in store.children("shown_to", &campaign.id).unwrap() {
                let Body::ShownTo { item, players, .. } = item.body else {
                    unreachable!()
                };
                let sees = |viewer| store.view(here, viewer).unwrap().item(&item).unwrap();
                assert!(sees(Viewer::One(&players[0])).is_some());
                assert!(sees(Viewer::One("somebody")).is_none());
                assert!(sees(Viewer::Player).is_none());
                told += 1;
            }
        }
        assert_eq!(told, usize::from(version >= 25));
    }
}

#[test]
fn the_name_of_a_pin_can_be_written_over_the_map_since_the_twenty_eighth_version() {
    for version in 1..=DATA_VERSION {
        let s = setup();
        let dir = s.dir.path().join("old");
        copy_folder(&sample(version).join("backup"), &dir);
        let store = Store::open(&dir, "PC", s.pc_clock.clone()).unwrap();
        let pins = store.all("pin").unwrap();
        assert_eq!(pins.len(), 2);
        for pin in pins {
            let Body::Pin { lettering, .. } = pin.body else {
                unreachable!()
            };
            let curve = lettering.map(|l| l.curve);
            assert_eq!(curve, (version >= 28).then_some(-40));
        }
    }
}
