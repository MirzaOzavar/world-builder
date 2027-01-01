//! Everything can leave the application and come back.

mod common;
use base64::prelude::{BASE64_STANDARD, Engine};
use common::*;
use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Path, PathBuf};
use world_builder_core::*;

fn formats() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/formats")
}

/// The format sample, because it has every kind of item with every field used.
fn everything() -> Setup {
    let mut s = setup();
    let backup = s.dir.path().join("sample");
    fs::create_dir_all(backup.join("assets")).unwrap();
    let from = formats().join(format!("v{DATA_VERSION}/backup"));
    fs::copy(from.join("world.db"), backup.join("world.db")).unwrap();
    for image in fs::read_dir(from.join("assets")).unwrap() {
        let image = image.unwrap();
        let to = backup.join("assets").join(image.file_name());
        fs::copy(image.path(), to).unwrap();
    }
    s.pc.restore_backup(&backup).unwrap();
    s
}

/// All text files with their path from `dir`.
fn texts(dir: &Path) -> BTreeMap<String, String> {
    let mut found = BTreeMap::new();
    let mut open = vec![dir.to_path_buf()];
    while let Some(folder) = open.pop() {
        for entry in fs::read_dir(folder).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                open.push(path);
            } else {
                let name = path.strip_prefix(dir).unwrap().to_str().unwrap();
                found.insert(name.replace('\\', "/"), fs::read_to_string(&path).unwrap());
            }
        }
    }
    found
}

#[test]
fn an_export_read_back_is_the_same() {
    let mut s = everything();
    let to = s.dir.path().join("export");
    s.pc.export(&to).unwrap();
    let count = s.mac.import(&to).unwrap();
    assert_eq!(count, s.pc.content().unwrap().len());
    s.assert_equal();
    for (_, body, _) in s.pc.content().unwrap() {
        for image in body.images() {
            assert_eq!(s.mac.image(image).unwrap(), s.pc.image(image).unwrap());
        }
    }
    // What was imported is a normal start: it synchronizes.
    done(s.mac.sync(&s.cloud));
    let mut third = Store::open(&s.dir.path().join("3"), "Third", s.pc_clock.clone()).unwrap();
    done(third.sync(&s.cloud));
    assert_eq!(third.content().unwrap(), s.pc.content().unwrap());
}

#[test]
fn an_export_does_not_replace_anything() {
    let mut s = everything();
    let to = s.dir.path().join("export");
    s.pc.export(&to).unwrap();
    assert!(s.pc.export(&to).is_err());
    assert!(s.pc.import(&to).is_err());
}

#[test]
fn a_failed_export_leaves_nothing_behind() {
    let s = everything();
    let image = fs::read_dir(s.dir.path().join("pc/assets")).unwrap();
    let image = image.map(|i| i.unwrap().path()).next().unwrap();
    fs::write(image, b"damaged").unwrap();
    let folder = s.dir.path().join("exports");
    fs::create_dir(&folder).unwrap();
    assert!(s.pc.export(&folder.join("today")).is_err());
    assert_eq!(fs::read_dir(&folder).unwrap().count(), 0);
}

#[test]
fn exports_of_every_version_can_be_read() {
    for version in 1..=DATA_VERSION {
        let mut s = setup();
        let sample = formats().join(format!("export-v{version}"));
        s.pc.import(&sample).unwrap();
        let expected = fs::read_to_string(sample.join("data.json")).unwrap();
        let expected: serde_json::Value = serde_json::from_str(&expected).unwrap();
        let items = expected["items"].as_array().unwrap();
        assert!(items.len() > 30);
        for item in items {
            let id = item["id"].as_str().unwrap();
            let there = s.pc.get_any(id).unwrap().unwrap();
            let mut body = item["body"].clone();
            as_now(version, &mut body);
            let body: Body = serde_json::from_value(body).unwrap();
            assert_eq!((there.body, there.deleted), (body, item["deleted"] == true));
            assert_eq!(there.at, item["at"].as_i64().unwrap());
        }
    }
}

#[test]
fn pages_can_be_read_without_the_application() {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let town = s.pc.add_record(&world, "Akçakale (old)").unwrap();
    let king = s.pc.add_record(&world, "Orhun").unwrap();
    let text = format!("Fled to [Akçakale](record:{town})'ye, not [Nowhere](record:gone).");
    let fate = s.pc.add_section(&king, "Fate", &text).unwrap();
    let characters = category_id(&world, "characters");
    s.pc.set_category(&king, &characters, true).unwrap();
    s.pc.add_map(&town, "Harbour", &[0x89, b'P', b'N', b'G', 1])
        .unwrap();
    let keep = CampaignMode::KeepDifferences;
    let main = s.pc.create_campaign(&world, "The Salt Road", keep).unwrap();
    let scope = Scope::Campaign(&main);
    let seen = s.pc.get(&fate).unwrap().body;
    let dead = with_text(seen.clone(), &format!("Died in [x](record:{town})."));
    s.pc.edit(scope, &fate, &seen, &dead).unwrap();
    let to = s.dir.path().join("export");
    s.pc.export(&to).unwrap();
    let pages = texts(&to.join("text"));

    let page = &pages["Sample World/Orhun.md"];
    assert!(page.starts_with("# Orhun\n"));
    assert!(page.contains("## Fate\n\n*private*\n"), "{page}");
    assert!(
        page.contains("Fled to [Akçakale (old)](Akçakale%20%28old%29.md)'ye, not Nowhere."),
        "{page}"
    );
    let town = &pages["Sample World/Akçakale (old).md"];
    assert!(town.contains("## Mentioned in\n\n- [Orhun](Orhun.md)"));
    assert!(town.contains("![Harbour](../../images/"));
    assert!(pages["Sample World/index.md"].contains("## Characters\n\n- [Orhun](Orhun.md)"));
    // In the campaign only the page that differs, leading back to the world's.
    let there = "Sample World/Campaigns/The Salt Road";
    let page = &pages[&format!("{there}/Orhun.md")];
    assert!(page.contains("differs from the world"));
    assert!(page.contains("(../../Akçakale%20%28old%29.md)"));
    assert!(!pages.contains_key(&format!("{there}/Akçakale (old).md")));
}

#[test]
fn tables_stay_tables_on_the_pages() {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let table = "| Ware | Price |\n| --- | --- |\n| Oil \\| small | 2*<br>silver |";
    s.pc.add(Body::Creature {
        world: world.clone(),
        name: "Lamp Crab".into(),
        about: String::new(),
        armor: None,
        hp: None,
        initiative: None,
        challenge: String::new(),
        text: format!("Loot\n{table}\nRuns."),
    })
    .unwrap();
    let keep = CampaignMode::KeepDifferences;
    let main = s.pc.create_campaign(&world, "The Salt Road", keep).unwrap();
    let session = s.pc.create_session(&main, "Market").unwrap();
    let step =
        s.pc.add_steps(&main, &session, None, &[("Shop".into(), 0)])
            .unwrap()
            .remove(0);
    let mut body = s.pc.get(&step).unwrap().body;
    if let Body::Step { text, .. } = &mut body {
        *text = format!("Look:\n\n{table}\n\nThen go.");
    }
    s.pc.put(&step, &body).unwrap();
    let to = s.dir.path().join("export");
    s.pc.export(&to).unwrap();
    let pages = texts(&to.join("text"));
    let all: String = pages.values().map(String::as_str).collect();
    let shown = table.replace('*', "\\*");
    assert!(
        all.contains(&format!("\nLoot\n\n{shown}\n\nRuns.\n")),
        "{all}"
    );
    let inside = table.replace('\n', "\n  ");
    assert!(
        all.contains(&format!("  Look:\n\n  {inside}\n\n  Then go.\n")),
        "{all}"
    );
}

#[test]
fn every_link_between_exported_files_leads_somewhere() {
    let s = everything();
    let to = s.dir.path().join("export");
    s.pc.export(&to).unwrap();
    let mut links = 0;
    for (name, text) in texts(&to.join("text")) {
        let folder = to.join("text").join(&name);
        for part in text.split("](").skip(1) {
            let address = part.split_once(')').unwrap().0;
            let file = address
                .replace("%20", " ")
                .replace("%28", "(")
                .replace("%29", ")");
            assert!(
                folder.parent().unwrap().join(&file).exists(),
                "{name}: {file}"
            );
            links += 1;
        }
    }
    assert!(links > 10);
}

/// The one file that [`Store::add_worlds`] reads, made from an export.
fn in_one_file(export: &Path) -> serde_json::Value {
    let data = fs::read_to_string(export.join("data.json")).unwrap();
    let mut data: serde_json::Value = serde_json::from_str(&data).unwrap();
    for image in fs::read_dir(export.join("images")).unwrap() {
        let path = image.unwrap().path();
        let name = path.file_stem().unwrap().to_str().unwrap();
        data["images"][name] = BASE64_STANDARD.encode(fs::read(&path).unwrap()).into();
    }
    data
}

fn add(store: &mut Store, file: &serde_json::Value) -> Result<Id> {
    store.add_worlds(file.to_string().as_bytes())
}

#[test]
fn worlds_of_every_version_can_be_added_from_a_file() {
    for version in 1..=DATA_VERSION {
        let mut s = setup();
        let own = s.mac.create_world("Already here").unwrap();
        s.mac.add_record(&own, "Orhun").unwrap();
        let before = s.mac.content().unwrap();
        done(s.mac.sync(&s.cloud));

        let sample = formats().join(format!("export-v{version}"));
        let file = in_one_file(&sample);
        s.mac_clock.pass(HOUR);
        let world = add(&mut s.mac, &file).unwrap();
        assert!(matches!(
            s.mac.get(&world).unwrap().body,
            Body::World { .. }
        ));

        // What was here is still there, and so is everything from the file.
        for (id, body, deleted) in &before {
            let there = s.mac.get_any(id).unwrap().unwrap();
            assert_eq!((&there.body, there.deleted), (body, *deleted));
        }
        s.pc.import(&sample).unwrap();
        let expected = s.pc.content().unwrap();
        assert_eq!(
            s.mac.content().unwrap().len(),
            before.len() + expected.len()
        );
        for (id, body, deleted) in expected {
            let there = s.mac.get_any(&id).unwrap().unwrap();
            assert_eq!((&there.body, there.deleted), (&body, deleted));
            for image in body.images() {
                assert_eq!(s.mac.image(image).unwrap(), s.pc.image(image).unwrap());
            }
        }

        // Another computer gets it, although it synchronized before.
        done(s.mac.sync(&s.cloud));
        let mut third = Store::open(&s.dir.path().join("3"), "Third", s.pc_clock.clone()).unwrap();
        done(third.sync(&s.cloud));
        assert_eq!(third.content().unwrap(), s.mac.content().unwrap());
    }
}

#[test]
fn a_file_that_is_refused_changes_nothing() {
    let mut s = everything();
    let to = s.dir.path().join("export");
    s.pc.export(&to).unwrap();
    let file = in_one_file(&to);
    let own = s.mac.create_world("Already here").unwrap();
    let before = s.mac.content().unwrap();
    let mut refused = |change: &dyn Fn(&mut serde_json::Value)| {
        let mut file = file.clone();
        change(&mut file);
        let error = add(&mut s.mac, &file).unwrap_err();
        assert_eq!(s.mac.content().unwrap(), before);
        error
    };
    refused(&|f| *f = "something else".into());
    refused(&|f| f["format"] = "something else".into());
    refused(&|f| f["items"] = serde_json::json!([]));
    refused(&|f| f["images"] = serde_json::json!({}));
    refused(&|f| {
        let images = f["images"].as_object_mut().unwrap();
        *images.values_mut().next().unwrap() = "AAAA".into();
    });
    let newer = refused(&|f| f["data_version"] = (DATA_VERSION + 1).into());
    assert!(matches!(newer, Error::UpdateRequired { .. }));
    // The same item twice.
    refused(&|f| {
        let items = f["items"].as_array_mut().unwrap();
        items.push(items[0].clone());
    });
    // A record without the world it belongs to, or in a world that is here.
    let first = |f: &mut serde_json::Value, kind: &str| {
        let items = f["items"].as_array_mut().unwrap();
        items
            .iter()
            .position(|i| i["body"]["kind"] == kind)
            .unwrap()
    };
    refused(&|f| {
        let record = first(f, "record");
        f["items"][record]["body"]["world"] = "gone".into();
    });
    refused(&|f| {
        let record = first(f, "record");
        f["items"][record]["body"]["world"] = own.as_str().into();
    });
    // Something without a name: found only after everything is written.
    refused(&|f| {
        let record = first(f, "record");
        f["items"][record]["body"]["name"] = " ".into();
    });
    assert!(s.mac.add_worlds(b"{ not JSON").is_err());

    // As it is, it can be added once, also when it is deleted afterwards.
    let world = add(&mut s.mac, &file).unwrap();
    let after = s.mac.content().unwrap();
    assert!(add(&mut s.mac, &file).is_err());
    assert_eq!(s.mac.content().unwrap(), after);
    s.mac.delete(&world).unwrap();
    assert!(add(&mut s.mac, &file).is_err());
}

/// Cuts an export in two: a campaign with all that belongs to it, and the rest.
fn campaign_apart(file: &serde_json::Value, name: &str) -> (serde_json::Value, serde_json::Value) {
    let items = file["items"].as_array().unwrap();
    let campaign = items
        .iter()
        .find(|i| i["body"]["kind"] == "campaign" && i["body"]["name"] == name)
        .unwrap();
    let mut inside = BTreeSet::from([campaign["id"].as_str().unwrap()]);
    loop {
        let before = inside.len();
        for item in items {
            let body = &item["body"];
            let belongs = match body.get("home") {
                Some(home) => home["campaign"] == campaign["id"],
                None => body
                    .as_object()
                    .unwrap()
                    .values()
                    .any(|v| v.as_str().is_some_and(|v| inside.contains(v))),
            };
            if belongs {
                inside.insert(item["id"].as_str().unwrap());
            }
        }
        if inside.len() == before {
            break;
        }
    }
    let part = |wanted: bool| {
        let mut part = file.clone();
        let items = part["items"].as_array_mut().unwrap();
        items.retain(|i| inside.contains(i["id"].as_str().unwrap()) == wanted);
        part
    };
    (part(true), part(false))
}

fn add_campaign(store: &mut Store, file: &serde_json::Value) -> Result<Id> {
    store.add_campaign(file.to_string().as_bytes())
}

#[test]
fn campaigns_of_every_version_can_be_added_to_their_world() {
    for version in 1..=DATA_VERSION {
        let mut s = setup();
        let sample = formats().join(format!("export-v{version}"));
        s.pc.import(&sample).unwrap();
        let expected = s.pc.content().unwrap();

        let (campaign, rest) = campaign_apart(&in_one_file(&sample), "The Salt Road");
        assert!(campaign["items"].as_array().unwrap().len() > 5);
        add(&mut s.mac, &rest).unwrap();
        let before = s.mac.content().unwrap();
        done(s.mac.sync(&s.cloud));
        s.mac_clock.pass(HOUR);
        let id = add_campaign(&mut s.mac, &campaign).unwrap();
        assert!(matches!(
            s.mac.get(&id).unwrap().body,
            Body::Campaign { .. }
        ));

        // The two parts together are the whole again.
        let after = s.mac.content().unwrap();
        for item in &before {
            assert!(after.contains(item));
        }
        assert_eq!(after.len(), expected.len());
        for item in &expected {
            assert!(after.contains(item), "version {version}: {item:?}");
            for image in item.1.images() {
                assert_eq!(s.mac.image(image).unwrap(), s.pc.image(image).unwrap());
            }
        }

        // Another computer gets it, although it synchronized before.
        done(s.mac.sync(&s.cloud));
        let mut third = Store::open(&s.dir.path().join("3"), "Third", s.pc_clock.clone()).unwrap();
        done(third.sync(&s.cloud));
        assert_eq!(third.content().unwrap(), after);
    }
}

#[test]
fn a_campaign_from_a_file_is_linked_to_the_world_as_it_is_now() {
    let mut s = setup();
    let world = s.pc.create_world("Orhun").unwrap();
    let inn = s.pc.add_record(&world, "Grey Inn").unwrap();
    let mill = s.pc.add_record(&world, "Old Mill").unwrap();
    let to = s.dir.path().join("world");
    s.pc.export(&to).unwrap();
    add(&mut s.mac, &in_one_file(&to)).unwrap();

    // The campaign is prepared on one computer.
    let mode = CampaignMode::KeepDifferences;
    let road = s.pc.create_campaign(&world, "The Long Road", mode).unwrap();
    let first = s.pc.create_session(&road, "The first evening").unwrap();
    s.pc.add_stop(&road, &first, &inn).unwrap();
    s.pc.add_stop(&road, &first, &mill).unwrap();
    let to = s.dir.path().join("campaign");
    s.pc.export(&to).unwrap();
    let (file, _) = campaign_apart(&in_one_file(&to), "The Long Road");

    // Meanwhile the world changed on the other.
    let mut body = s.mac.get(&inn).unwrap().body;
    if let Body::Record { name, .. } = &mut body {
        *name = "Green Inn".into();
    }
    s.mac.put(&inn, &body).unwrap();
    s.mac.delete(&mill).unwrap();

    assert_eq!(add_campaign(&mut s.mac, &file).unwrap(), road);
    let stops = |store: &Store| {
        let view = store.view(Scope::Campaign(&road), Viewer::Owner).unwrap();
        let stops = view.page(&first).unwrap().stops;
        stops.into_iter().map(|s| s.place.name).collect::<Vec<_>>()
    };
    assert_eq!(stops(&s.mac), ["Green Inn"]);
    s.mac.restore_from_trash(&mill).unwrap();
    assert_eq!(stops(&s.mac), ["Green Inn", "Old Mill"]);
}

#[test]
fn a_campaign_file_that_is_refused_changes_nothing() {
    let mut s = setup();
    let sample = formats().join(format!("export-v{DATA_VERSION}"));
    let whole = in_one_file(&sample);
    let (file, rest) = campaign_apart(&whole, "The Salt Road");

    // Without its world.
    assert!(add_campaign(&mut s.mac, &file).is_err());
    assert!(s.mac.content().unwrap().is_empty());

    add(&mut s.mac, &rest).unwrap();
    let other = s.mac.create_world("Another").unwrap();
    let elsewhere = s.mac.add_record(&other, "Orhun").unwrap();
    let before = s.mac.content().unwrap();
    let mut refused = |change: &dyn Fn(&mut serde_json::Value)| {
        let mut file = file.clone();
        change(&mut file);
        let error = add_campaign(&mut s.mac, &file).unwrap_err();
        assert_eq!(s.mac.content().unwrap(), before);
        error
    };
    let item = |body: serde_json::Value| serde_json::json!({ "id": "new", "at": 1, "deleted": false, "body": body });
    let push = |f: &mut serde_json::Value, body| {
        f["items"].as_array_mut().unwrap().push(item(body));
    };
    let record = |f: &serde_json::Value| {
        let mut items = f["items"].as_array().unwrap().iter();
        items.position(|i| i["body"]["kind"] == "record").unwrap()
    };
    refused(&|f| f["items"] = serde_json::json!([]));
    refused(&|f| f["items"] = rest["items"].clone());
    // The world itself, or something for the world and not for the campaign.
    refused(&|f| *f = whole.clone());
    refused(&|f| {
        let record = record(f);
        f["items"][record]["body"]["home"] = serde_json::json!({ "in": "world" });
    });
    let world = campaign_world(&file);
    refused(&|f| {
        let months = serde_json::json!([{ "name": "Only", "days": 1 }]);
        push(
            f,
            serde_json::json!({ "kind": "calendar", "world": world, "months": months, "week": { "days": [], "first": 0 } }),
        );
    });
    // A record of another world, or none at all.
    for wrong in [elsewhere.as_str(), "gone"] {
        refused(&|f| {
            let category = f["items"].as_array().unwrap().iter();
            let category = category
                .clone()
                .find(|i| i["body"]["kind"] == "category")
                .unwrap()["id"]
                .clone();
            push(
                f,
                serde_json::json!({ "kind": "membership", "record": wrong, "category": category }),
            );
        });
    }
    // A world that is deleted.
    s.mac.delete(&world).unwrap();
    assert!(add_campaign(&mut s.mac, &file).is_err());
    s.mac.restore_from_trash(&world).unwrap();

    // As it is, it can be added once, also when it is deleted afterwards.
    let campaign = add_campaign(&mut s.mac, &file).unwrap();
    let after = s.mac.content().unwrap();
    assert!(add_campaign(&mut s.mac, &file).is_err());
    assert_eq!(s.mac.content().unwrap(), after);
    s.mac.delete(&campaign).unwrap();
    assert!(add_campaign(&mut s.mac, &file).is_err());
}

fn campaign_world(file: &serde_json::Value) -> Id {
    let items = file["items"].as_array().unwrap();
    let campaign = items.iter().find(|i| i["body"]["kind"] == "campaign");
    campaign.unwrap()["body"]["world"].as_str().unwrap().into()
}

/// A world on both computers, and a file with a map for it: a record of the world
/// and a new one have a pin on it, with a road between them.
fn maps_apart(s: &mut Setup) -> (Id, Id, serde_json::Value) {
    let world = s.pc.create_world("Orhun").unwrap();
    let inn = s.pc.add_record(&world, "Grey Inn").unwrap();
    let to = s.dir.path().join("world");
    s.pc.export(&to).unwrap();
    let before = in_one_file(&to);
    add(&mut s.mac, &before).unwrap();

    let mill = s.pc.add_record(&world, "Old Mill").unwrap();
    let image = s.pc.save_image(b"a picture of a coast").unwrap();
    let mut create = |body| s.pc.create(Scope::World(&world), body, false).unwrap();
    let mut pins = vec![];
    let map = create(Body::Map {
        record: mill.clone(),
        name: "Coast".into(),
        image,
        relief: None,
        coast: None,
        size: Some([5_000, 4_000]),
        pin_size: 100,
        styles: None,
        painted: None,
        position: 0,
        visibility: Visibility::Private,
        home: Home::World,
    });
    for (n, record) in [&inn, &mill].into_iter().enumerate() {
        pins.push(create(Body::Pin {
            map: map.clone(),
            record: Some(record.clone()),
            title: String::new(),
            note: String::new(),
            x: 250_000 * (n as u32 + 1),
            y: 500_000,
            icon: String::new(),
            color: String::new(),
            from_zoom: 0,
            size: 100,
            style: None,
            lettering: None,
            visibility: Visibility::Private,
            home: Home::World,
        }));
    }
    create(Body::Road {
        map: map.clone(),
        from: pins[0].clone(),
        to: pins[1].clone(),
        name: String::new(),
        points: vec![[250_000, 500_000], [500_000, 500_000]],
        automatic: false,
        joints: None,
        style: None,
        visibility: Visibility::Private,
        home: Home::World,
    });
    let to = s.dir.path().join("maps");
    s.pc.export(&to).unwrap();
    let mut file = in_one_file(&to);
    let known = before["items"].as_array().unwrap();
    let known: BTreeSet<&str> = known.iter().map(|i| i["id"].as_str().unwrap()).collect();
    let items = file["items"].as_array_mut().unwrap();
    items.retain(|i| !known.contains(i["id"].as_str().unwrap()));
    (world, map, file)
}

fn add_maps(store: &mut Store, world: &str, file: &serde_json::Value) -> Result<Id> {
    store.add_maps(world, file.to_string().as_bytes())
}

#[test]
fn maps_from_a_file_are_connected_to_the_records_of_the_world() {
    let mut s = setup();
    let (world, map, file) = maps_apart(&mut s);
    let before = s.mac.content().unwrap();
    done(s.mac.sync(&s.cloud));
    s.mac_clock.pass(HOUR);
    assert_eq!(add_maps(&mut s.mac, &world, &file).unwrap(), map);

    let after = s.mac.content().unwrap();
    for item in &before {
        assert!(after.contains(item));
    }
    assert_eq!(after, s.pc.content().unwrap());
    let view = s.mac.view(Scope::World(&world), Viewer::Owner).unwrap();
    let page = view.map(&map).unwrap();
    let labels: BTreeSet<&str> = page.pins.iter().map(|p| p.label.as_str()).collect();
    assert_eq!(labels, BTreeSet::from(["Grey Inn", "Old Mill"]));
    assert_eq!(page.roads.len(), 1);
    let image = page.map.body.image().unwrap();
    assert_eq!(s.mac.image(image).unwrap(), b"a picture of a coast");

    // Another computer gets them, although it synchronized before.
    done(s.mac.sync(&s.cloud));
    let mut third = Store::open(&s.dir.path().join("3"), "Third", s.pc_clock.clone()).unwrap();
    done(third.sync(&s.cloud));
    assert_eq!(third.content().unwrap(), after);
}

#[test]
fn a_file_with_maps_that_is_refused_changes_nothing() {
    let mut s = setup();
    let (world, map, file) = maps_apart(&mut s);
    let other = s.mac.create_world("Another").unwrap();
    let before = s.mac.content().unwrap();
    let mut refused = |world: &str, change: &dyn Fn(&mut Vec<serde_json::Value>)| {
        let mut file = file.clone();
        change(file["items"].as_array_mut().unwrap());
        let error = add_maps(&mut s.mac, world, &file).unwrap_err();
        assert_eq!(s.mac.content().unwrap(), before);
        error
    };
    let of = |items: &mut Vec<serde_json::Value>, kind: &str| {
        let mut all = items.iter();
        all.position(|i| i["body"]["kind"] == kind).unwrap()
    };
    // For another world, or one that is not here.
    assert!(matches!(refused(&other, &|_| {}), Error::NotAllowed(_)));
    refused("gone", &|_| {});
    // Without a map, or with something that is no part of one.
    refused(&world, &|items| items.clear());
    refused(&world, &|items| {
        items.push(serde_json::json!({ "id": "new", "at": 1, "deleted": false,
            "body": { "kind": "world", "name": "New" } }));
    });
    refused(&world, &|items| {
        let pin = of(items, "pin");
        items[pin]["body"]["record"] = "gone".into();
    });
    // A category for a record that is here already.
    let known = before
        .iter()
        .find(|i| i.1.kind() == "record")
        .unwrap()
        .0
        .clone();
    let category = before.iter().find(|i| i.1.kind() == "category").unwrap();
    let category = category.0.clone();
    refused(&world, &|items| {
        items.push(serde_json::json!({ "id": "new", "at": 1, "deleted": false,
            "body": { "kind": "membership", "record": known, "category": category } }));
    });

    // As it is, it can be added once, also when it is deleted afterwards.
    add_maps(&mut s.mac, &world, &file).unwrap();
    assert!(add_maps(&mut s.mac, &world, &file).is_err());
    s.mac.delete(&map).unwrap();
    assert!(add_maps(&mut s.mac, &world, &file).is_err());
}
