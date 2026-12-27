//! Everything can leave the application and come back.

mod common;
use base64::prelude::{BASE64_STANDARD, Engine};
use common::*;
use std::collections::BTreeMap;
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
            let body: Body = serde_json::from_value(item["body"].clone()).unwrap();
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
