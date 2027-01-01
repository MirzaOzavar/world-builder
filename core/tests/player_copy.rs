//! The copy of a campaign for one player holds nothing that this player may not see. All
//! content is invented.

mod common;
#[path = "common/lumira.rs"]
mod story;
use common::*;
use std::collections::{BTreeMap, BTreeSet};
use std::io::Cursor;
use story::*;
use world_builder_core::*;

struct Made {
    bytes: Vec<u8>,
    about: PlayerCopy,
    copy: OpenCopy,
    /// All of its contents, as they are read.
    text: String,
}

fn made(s: &Store, campaign: &str, player: &str) -> Made {
    let mut bytes = Cursor::new(vec![]);
    let small = |image: &str| s.image(image).ok();
    let about = s
        .write_player_copy(campaign, player, &mut bytes, small)
        .unwrap();
    let bytes = bytes.into_inner();
    let copy = OpenCopy::read(bytes.clone(), &about.key).unwrap();
    let text = serde_json::to_string(&copy.contents).unwrap();
    Made {
        bytes,
        about,
        copy,
        text,
    }
}

fn holds(bytes: &[u8], words: &str) -> bool {
    bytes.windows(words.len()).any(|w| w == words.as_bytes())
}

/// No identity and no file name of the data is in a copy, whatever it is of.
#[track_caller]
fn has_no_identity(s: &Store, made: &Made) {
    for (id, body, _) in s.content().unwrap() {
        assert!(!made.text.contains(&id), "the identity of {body:?}");
        for image in body.images() {
            assert!(!made.text.contains(image), "the file name {image}");
        }
    }
    assert!(!made.text.contains(s.device_id()));
}

#[test]
fn boran_and_derin_get_only_what_is_theirs() {
    let mut made_in = setup();
    let s = &mut made_in.pc;
    let l = lumira(s);
    let boran = made(s, &l.campaign, &l.boran);
    let derin = made(s, &l.campaign, &l.derin);
    for (copy, own, other) in [
        (&boran, &ONLY_BORAN[..], &ONLY_DERIN[..]),
        (&derin, &ONLY_DERIN[..], &ONLY_BORAN[..]),
    ] {
        let plain = turkish::plain(&copy.text);
        for secret in SECRETS.iter().chain(other) {
            assert!(!plain.contains(&turkish::plain(secret)), "{secret}");
        }
        for known in own.iter().filter(|o| **o != "Mektup") {
            assert!(copy.text.contains(known), "{known}");
        }
        has_no_identity(s, copy);
        assert_eq!(copy.about.named, Vec::<String>::new());
        assert_eq!((copy.about.maps, copy.about.pictures), (1, 1));
        assert_eq!(copy.about.missing, 0);

        // What they have in common is there.
        let c = &copy.copy.contents;
        assert_eq!(c.campaign, "Sönmeyen Fener");
        let map = &c.maps[0];
        let labels: Vec<_> = map.pins.iter().map(|p| p.label.as_str()).collect();
        assert_eq!(labels, ["Kumru Limanı", "Eski Maden"]);
        assert_eq!(map.roads.len(), 1, "no road to a hidden pin");
        let realms: Vec<_> = map.political.iter().map(|p| p.name.as_str()).collect();
        assert_eq!(realms, ["Beylikler"]);
        assert_eq!(map.party, Some([836_000, 792_000]));
        assert_eq!(copy.copy.file(&map.image).unwrap(), MAP);
        let keeper = c.records.iter().find(|r| r.name == "Toren Askal").unwrap();
        assert_eq!(keeper.links.len() + keeper.fields.len(), 1);
        assert_eq!(keeper.names.len(), 1);
        // Who else knows it is not told.
        let known = keeper.sections.iter().find(|s| s.some).unwrap();
        assert_eq!(known.title, "What is known");
        let rumor = c.records.iter().flat_map(|r| &r.sections);
        assert_eq!(rumor.filter(|s| s.said.rumor).count(), 1);
        // The files are the map, a picture and its small version, and no others.
        assert_eq!(c.files.len(), 5);
    }
    assert_eq!(boran.about.records, derin.about.records + 1, "the key");
    // Nobody can see that two copies are of the same world.
    let ids = |made: &Made| -> BTreeSet<String> {
        let c = &made.copy.contents;
        let records = c.records.iter().map(|r| r.id.clone());
        records.chain(c.files.keys().cloned()).collect()
    };
    assert!(ids(&boran).is_disjoint(&ids(&derin)));
    assert!(ids(&boran).is_disjoint(&ids(&made(s, &l.campaign, &l.boran))));
}

#[test]
fn without_its_key_nothing_can_be_read() {
    let mut made_in = setup();
    let s = &mut made_in.pc;
    let l = lumira(s);
    let boran = made(s, &l.campaign, &l.boran);
    let derin = made(s, &l.campaign, &l.derin);
    for words in ["Boran", "Kumru", "Lumira", "records", "contents", "WEBP"] {
        assert!(!holds(&boran.bytes, words), "{words}");
    }
    assert!(!holds(&boran.bytes, &boran.about.key));
    assert_ne!(boran.about.key, derin.about.key);
    assert!(OpenCopy::read(boran.bytes.clone(), &derin.about.key).is_err());
    assert!(OpenCopy::read(boran.bytes.clone(), "").is_err());
    assert!(OpenCopy::read(b"something else".to_vec(), &boran.about.key).is_err());
    // A changed file is noticed, also one that was put in the place of another.
    let (mut places, mut changed) = (boran.copy.contents.files.values(), boran.bytes.clone());
    let (from, _) = *places.next().unwrap();
    changed[from as usize + 20] ^= 1;
    let changed = OpenCopy::read(changed, &boran.about.key).unwrap();
    let broken = changed.contents.files.keys();
    assert_eq!(broken.filter(|f| changed.file(f).is_err()).count(), 1);
    let mut swapped = boran.copy;
    let names: Vec<String> = swapped.contents.files.keys().cloned().collect();
    let other = swapped.contents.files[&names[1]];
    swapped.contents.files.insert(names[0].clone(), other);
    assert!(swapped.file(&names[0]).is_err());
}

#[test]
fn only_a_player_of_the_campaign_gets_a_copy() {
    let mut made_in = setup();
    let s = &mut made_in.pc;
    let l = lumira(s);
    for (campaign, player) in [(&l.campaign, &l.keeper), (&l.boran, &l.boran)] {
        let mut out = Cursor::new(vec![]);
        let none = |_: &str| None;
        assert!(
            s.write_player_copy(campaign, player, &mut out, none)
                .is_err()
        );
        assert!(out.into_inner().is_empty());
    }
}

#[test]
fn the_owner_is_told_which_closed_pages_an_opened_text_names() {
    let mut made_in = setup();
    let s = &mut made_in.pc;
    let l = lumira(s);
    let here = Scope::Campaign(&l.campaign);
    let closed = s
        .all("record")
        .unwrap()
        .into_iter()
        .find(|r| matches!(&r.body, Body::Record { name, .. } if name == "Sis Avcıları"))
        .unwrap()
        .id;
    let words = format!("[Sis Avcıları](record:{closed}) ve kaptan ruhan'ın gemisi");
    s.tell_players(here, &l.harbor, &words, Audience::Everyone)
        .unwrap();
    let copy = made(s, &l.campaign, &l.derin);
    assert_eq!(copy.about.named, ["Sis Avcıları"]);
    // The words that were opened are there, and nothing that leads to the page.
    assert!(copy.text.contains("Sis Avcıları ve kaptan"));
    has_no_identity(s, &copy);
}

#[test]
fn a_file_that_is_not_here_yet_is_left_out() {
    let s = setup();
    let mut pc = s.pc;
    let l = lumira(&mut pc);
    let assets = s.dir.path().join("pc/assets");
    for file in std::fs::read_dir(assets).unwrap() {
        std::fs::remove_file(file.unwrap().path()).unwrap();
    }
    let copy = made(&pc, &l.campaign, &l.boran);
    assert_eq!((copy.about.maps, copy.about.pictures), (0, 0));
    assert_eq!(copy.about.missing, 2);
}

/// Writes words that stand nowhere else, and remembers who may read them.
#[derive(Default)]
struct Words {
    /// For each word, what has to be seen for it.
    of: BTreeMap<String, Why>,
}

#[derive(Debug, Clone)]
enum Why {
    Never,
    Item(Id),
    Record(Id),
    /// Shown instead of the name of the record, if that is not known.
    Instead(Id, Id),
    /// All of them have to be seen.
    Each(Vec<Id>),
}

impl Words {
    fn word(&mut self, why: Why) -> String {
        let word = format!("w{}q", self.of.len() + 10_000);
        self.of.insert(word.clone(), why);
        word
    }

    /// Gives words to something that has no identity yet.
    fn later(&mut self) -> String {
        self.word(Why::Never)
    }

    fn are_of(&mut self, words: &[String], why: Why) {
        for word in words {
            self.of.insert(word.clone(), why.clone());
        }
    }
}

fn said_by(s: &Store, word: &str) -> String {
    let all = s.content().unwrap().into_iter();
    let has = all.filter(|(_, body, _)| serde_json::to_string(body).unwrap().contains(word));
    has.map(|(_, body, _)| format!("\n{body:?}")).collect()
}

/// Fills a campaign at random and compares each copy with what was meant to be open.
fn at_random(seed: u64) {
    let mut rng = fastrand::Rng::with_seed(seed);
    let mut made_in = setup();
    let s = &mut made_in.pc;
    s.do_not_wait_for_disk().unwrap();
    let mut w = Words::default();
    let world = s.create_world(&w.later()).unwrap();
    let mode = CampaignMode::KeepDifferences;
    let campaign = s.create_campaign(&world, "Campaign", mode).unwrap();
    let here = Scope::Campaign(&campaign);
    let template = s
        .add(Body::Template {
            world: world.clone(),
            name: w.later(),
            key: None,
            position: 0,
        })
        .unwrap();
    let category = s.add_category(here, None, &w.later()).unwrap();
    let mut records: Vec<Id> = vec![];
    let mut names = BTreeMap::new();
    for n in 0..14 {
        let name = w.later();
        let mut body = record(&world, &name);
        if let Body::Record { template: t, .. } = &mut body {
            *t = rng.bool().then(|| template.clone());
        }
        // Some are of the world, and some of the campaign alone.
        let id = s.create(here, body, rng.bool()).unwrap();
        w.are_of(std::slice::from_ref(&name), Why::Record(id.clone()));
        names.insert(id.clone(), name);
        match n < 3 {
            true => s.add_player(&campaign, &id).unwrap(),
            false => s.set_category(&id, &category, true).unwrap(),
        }
        records.push(id);
    }
    let players = records[..3].to_vec();
    let mut parts: Vec<(Id, Audience)> = vec![];
    let mut of_record: Vec<(Id, Id)> = vec![];
    let mut dated = BTreeSet::new();
    let mut maps = vec![];
    let mut pins: Vec<(Id, Id, Option<Id>)> = vec![];
    let any = |rng: &mut fastrand::Rng, from: &[Id]| from[rng.usize(..from.len())].clone();
    for n in 0..90 {
        let record = any(&mut rng, &records);
        let (a, b, c) = (w.later(), w.later(), w.later());
        let period = || Period {
            from: None,
            to: None,
            note: c.clone(),
        };
        let (visibility, home) = (Visibility::Private, Home::World);
        let mut instead = vec![];
        let mut text = |w: &mut Words, rng: &mut fastrand::Rng| {
            let to = any(rng, &records);
            let word = w.later();
            let keep = rng.bool();
            instead.push((word.clone(), to.clone(), keep));
            format!(
                "{a} [{word}](record:{to}{})",
                if keep { "#written" } else { "" }
            )
        };
        let needs_map = maps.is_empty() || n % 9 == 0;
        let body = match if needs_map { 4 } else { rng.u8(..9) } {
            0 => Body::Name {
                record: record.clone(),
                name: a.clone(),
                note: b.clone(),
                period: period(),
                visibility,
                home,
            },
            // A page has one date at most.
            5 if dated.insert(record.clone()) => Body::Event {
                record: record.clone(),
                when: When {
                    words: a.clone(),
                    elsewhere: b.clone(),
                    ..When::default()
                },
                progress: Progress::Happened,
                source: None,
                truth: Truth::False,
                visibility,
                home,
            },
            1 | 2 | 5 => {
                let mut new = section(&record, &b, &text(&mut w, &mut rng));
                if let Body::Section { period: p, .. } = &mut new {
                    *p = period();
                }
                new
            }
            3 => Body::Picture {
                record: record.clone(),
                image: s.save_image(HARBOR).unwrap(),
                caption: a.clone(),
                position: n,
                visibility,
                home,
            },
            4 => {
                let image = s.save_image(MAP).unwrap();
                Body::Map {
                    record: record.clone(),
                    name: a.clone(),
                    image,
                    relief: None,
                    coast: None,
                    size: None,
                    pin_size: 100,
                    styles: None,
                    painted: None,
                    position: n,
                    visibility,
                    home,
                }
            }
            6 => Body::PoliticalMap {
                map: any(&mut rng, &maps),
                name: a.clone(),
                colors: None,
                position: n,
                visibility,
                home,
            },
            7 => Body::Link {
                from: record.clone(),
                to: any(&mut rng, &records),
                relation: relation_id(&world, "lives_in"),
                note: a.clone(),
                period: Period::default(),
                visibility,
                truth: Truth::False,
                home,
            },
            _ => Body::Pin {
                map: any(&mut rng, &maps),
                record: rng.bool().then(|| record.clone()),
                title: a.clone(),
                note: b.clone(),
                x: 1,
                y: 1,
                icon: String::new(),
                color: String::new(),
                from_zoom: 0,
                size: 100,
                style: None,
                lettering: None,
                visibility,
                home,
            },
        };
        let id = s.create(here, body.clone(), rng.bool()).unwrap();
        let words = [a, b, c];
        let why = match &body {
            Body::PoliticalMap { map, .. } => Why::Each(vec![id.clone(), map.clone()]),
            Body::Link { from, to, .. } => {
                // A link from a page to itself says nothing.
                Why::Each(vec![id.clone(), from.clone(), to.clone()])
            }
            Body::Pin { map, record, .. } => {
                pins.push((id.clone(), map.clone(), record.clone()));
                Why::Each(vec![id.clone(), map.clone()])
            }
            _ => {
                of_record.push((record.clone(), id.clone()));
                Why::Item(id.clone())
            }
        };
        let used: Vec<String> = words
            .into_iter()
            .filter(|x| serde_json::to_string(&body).unwrap().contains(x))
            .collect();
        w.are_of(&used, why);
        // Names have a remark of their own.
        if let Body::Name { period, .. } = &body {
            w.are_of(std::slice::from_ref(&period.note), Why::Never);
        }
        // The title of a pin with a page is not used.
        if let Body::Pin {
            record: Some(_),
            title,
            ..
        } = &body
        {
            w.are_of(std::slice::from_ref(title), Why::Never);
        }
        for (word, to, keep) in instead {
            w.are_of(
                &[word],
                match keep {
                    true => Why::Item(id.clone()),
                    false => Why::Instead(id.clone(), to),
                },
            );
        }
        if matches!(body, Body::Map { .. }) {
            maps.push(id.clone());
        }
        let audience = match rng.u8(..4) {
            0 => Audience::Everyone,
            1 => Audience::Only(vec![any(&mut rng, &players)]),
            2 => Audience::Only(rng.choose_multiple(players.iter().cloned(), 2)),
            _ => Audience::Nobody,
        };
        s.show_parts(here, &[(id.clone(), audience.clone())])
            .unwrap();
        parts.push((id, audience));
    }
    // What players never get, whatever is open.
    let session = s.create_session(&campaign, &w.later()).unwrap();
    s.add(Body::Note {
        world: Some(world.clone()),
        campaign: Some(campaign.clone()),
        text: w.later(),
    })
    .unwrap();
    s.add(Body::Happening {
        session,
        step: None,
        text: w.later(),
        written: 0,
        left_out: false,
    })
    .unwrap();

    let parts: BTreeMap<Id, Audience> = parts.into_iter().collect();
    for player in &players {
        let sees = |id: &Id| match &parts[id] {
            Audience::Everyone => true,
            Audience::Only(players) => players.contains(player),
            Audience::Nobody => false,
        };
        let knows = |record: &Id| {
            of_record.iter().any(|(r, part)| r == record && sees(part))
                || pins
                    .iter()
                    .any(|(pin, map, r)| r.as_ref() == Some(record) && sees(pin) && sees(map))
        };
        let copy = made(s, &campaign, player);
        has_no_identity(s, &copy);
        let mut there = 0;
        for (word, why) in &w.of {
            let may = match why {
                Why::Never => false,
                Why::Item(id) => sees(id),
                Why::Record(id) => knows(id) || id == player,
                Why::Instead(id, to) => sees(id) && !knows(to),
                Why::Each(ids) => ids.iter().all(|id| match parts.contains_key(id) {
                    true => sees(id),
                    false => knows(id),
                }),
            };
            let is = copy.text.contains(word);
            assert_eq!(is, may, "world {seed}, {word}: {why:?}{}", said_by(s, word));
            there += usize::from(is);
        }
        assert!(there > 20, "world {seed} tests nothing");
    }
}

#[test]
fn nothing_hidden_is_in_a_copy_of_any_world() {
    for seed in 0..12 {
        at_random(seed);
    }
}

/// Writes the copies with which the page for players is tried in a browser.
#[test]
#[ignore = "only for trying the page"]
fn copies_for_the_page() {
    let Some(to) = std::env::var_os("PLAYER_COPIES") else {
        return;
    };
    let mut made_in = setup();
    let s = &mut made_in.pc;
    let l = lumira(s);
    for (name, player) in [("boran", &l.boran), ("derin", &l.derin)] {
        let copy = made(s, &l.campaign, player);
        let file = |end: &str| std::path::Path::new(&to).join(format!("{name}.{end}"));
        std::fs::write(file("copy"), copy.bytes).unwrap();
        std::fs::write(file("key"), copy.about.key).unwrap();
    }
}

#[test]
fn a_player_whose_own_page_is_closed_gets_a_copy_without_a_warning() {
    let mut made_in = setup();
    let s = &mut made_in.pc;
    let l = lumira(s);
    let here = Scope::Campaign(&l.campaign);
    let body = record(&l.world, "Mira Sol");
    let mira = s.create(here, body, true).unwrap();
    s.add_player(&l.campaign, &mira).unwrap();
    let copy = made(s, &l.campaign, &mira);
    assert_eq!(copy.copy.contents.player.name, "Mira Sol");
    assert!(
        copy.copy
            .contents
            .records
            .iter()
            .all(|r| r.name != "Mira Sol")
    );
    assert_eq!(copy.about.named, Vec::<String>::new());
}
