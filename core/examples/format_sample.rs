//! Writes a small sample of the current data format, for the test that opens
//! data of every earlier version. All content is invented.
//!
//! Run it once, when a data version is new: `cargo run --example format_sample`.
//! It never replaces a sample that exists.

use std::sync::Arc;
use world_builder_core::*;

struct Noon;

impl Clock for Noon {
    fn now(&self) -> i64 {
        1_798_804_800_000
    }
}

fn main() -> Result<()> {
    let formats = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/formats");
    let target = formats.join(format!("v{DATA_VERSION}"));
    let export = formats.join(format!("export-v{DATA_VERSION}"));
    let short = formats.join(format!("short-cloud-v{DATA_VERSION}"));
    if target.exists() && export.exists() && short.exists() {
        return Err(Error::NotAllowed(
            "the samples exist and must not change".into(),
        ));
    }
    let work = std::env::temp_dir().join(format!("format-sample-{}", std::process::id()));
    if !target.exists() {
        write_sample(&target, &work.join("new"))?;
        println!("written: {}", target.display());
    }
    if !export.exists() {
        let mut store = Store::open(&work.join("export"), "Windows PC", Arc::new(Noon))?;
        store.restore_backup(&target.join("backup"))?;
        store.export(&export)?;
        // The pages are for people. Only the data is read back.
        std::fs::remove_dir_all(export.join("text"))?;
        println!("written: {}", export.display());
    }
    if !short.exists() {
        // A cloud folder after old batches were replaced by a snapshot.
        let cloud = FolderTransport::new(&short, Arc::new(Noon))?;
        let mut store = Store::open(&work.join("short"), "Windows PC", Arc::new(Noon))?;
        store.shorten_at(1);
        store.restore_backup(&target.join("backup"))?;
        store.sync(&cloud)?;
        let note = store.all("note")?.remove(0);
        store.delete(&note.id)?;
        store.sync(&cloud)?;
        store.restore_from_trash(&note.id)?;
        store.sync(&cloud)?;
        println!("written: {}", short.display());
    }
    std::fs::remove_dir_all(work)?;
    Ok(())
}

fn write_sample(target: &std::path::Path, work: &std::path::Path) -> Result<()> {
    let cloud = FolderTransport::new(&target.join("cloud"), Arc::new(Noon))?;
    let mut store = Store::open(work, "Windows PC", Arc::new(Noon))?;
    store.atomically(fill)?;
    store.sync(&cloud)?;
    // A change that was not sent when the application was updated.
    let note = store.all("note")?.remove(0);
    store.put(
        &note.id,
        &Body::Note {
            world: None,
            campaign: None,
            text: "Not sent yet: ışık, İğde, çöl".into(),
        },
    )?;
    let backup = store.full_backup()?;
    std::fs::rename(backup, target.join("backup"))?;
    let content = serde_json::to_string_pretty(&store.content()?)?;
    std::fs::write(target.join("content.json"), content + "\n")?;
    Ok(())
}

/// At least one item of every kind, with every field in use somewhere.
fn fill(s: &mut Store) -> Result<()> {
    let date = |year, month, day| Date { year, month, day };
    let period = Period {
        from: Some(date(-12, None, None)),
        to: Some(date(256, Some(3), Some(14))),
        note: "until the flood".into(),
    };
    let when = When {
        from: Some(date(256, Some(1), None)),
        to: Some(date(256, Some(4), None)),
        certainty: Certainty::Estimated,
        order: 3,
        words: "early 256".into(),
        elsewhere: "one night in the Hollow".into(),
    };

    let world = s.add(Body::World {
        name: "Sample World".into(),
    })?;
    let month = |name: &str, days| Month {
        name: name.into(),
        days,
    };
    s.add(Body::Calendar {
        world: world.clone(),
        months: vec![month("Frost", 40), month("Bloom", 41), month("Ember", 39)],
        week: Week {
            days: vec!["Tideday".into(), "Saltday".into(), "Restday".into()],
            first: 2,
        },
    })?;
    let campaign = s.add(Body::Campaign {
        world: world.clone(),
        name: "The Salt Road".into(),
        mode: CampaignMode::KeepDifferences,
    })?;
    for (name, mode) in [
        ("Direct", CampaignMode::ChangeWorld),
        ("Copy", CampaignMode::SeparateCopy),
    ] {
        s.add(Body::Campaign {
            world: world.clone(),
            name: name.into(),
            mode,
        })?;
    }
    let from_campaign = |standing| Home::Campaign {
        campaign: campaign.clone(),
        standing,
    };

    let category =
        |name: &str, parent: Option<&Id>, of: Option<&Id>, maps_to: Option<&Id>| Body::Category {
            world: world.clone(),
            campaign: of.cloned(),
            parent: parent.cloned(),
            name: name.into(),
            key: parent.is_none().then(|| "characters".into()),
            position: 1024,
            hidden: parent.is_some(),
            maps_to: maps_to.cloned(),
        };
    let characters = s.add(category("Characters", None, None, None))?;
    s.add(category("Biographies", Some(&characters), None, None))?;
    let npcs = s.add(category(
        "Characters & NPCs",
        None,
        Some(&campaign),
        Some(&characters),
    ))?;

    let lives_in = s.add(Body::Relation {
        world: world.clone(),
        name: "lives in".into(),
        inverse: "home of".into(),
        key: Some("lives_in".into()),
    })?;
    let template = s.add(Body::Template {
        world: world.clone(),
        name: "Character".into(),
        key: Some("character".into()),
        position: 0,
    })?;
    let mut fields = vec![];
    for expects in [
        FieldKind::Text,
        FieldKind::Number,
        FieldKind::YesNo,
        FieldKind::Date,
        FieldKind::Choice {
            options: vec!["alive".into(), "dead".into()],
        },
        FieldKind::Records {
            relation: lives_in.clone(),
            inverse: true,
        },
    ] {
        fields.push(s.add(Body::Field {
            template: template.clone(),
            name: format!("Field {}", fields.len() + 1),
            key: None,
            expects,
            position: fields.len() as i64,
        })?);
    }

    let record = |name: &str, home: Home, copy_of: Option<&Id>| Body::Record {
        world: world.clone(),
        name: name.into(),
        template: Some(template.clone()),
        home,
        copy_of: copy_of.cloned(),
        created: 1_798_000_000_000,
    };
    let king = s.add(record("Kral Orhun", Home::World, None))?;
    let town = s.add(record("Akçakale", Home::World, None))?;
    let ship = s.add(record(
        "The Grey Heron",
        from_campaign(Standing::Proposed),
        None,
    ))?;
    s.add(record(
        "Kral Orhun",
        from_campaign(Standing::Own),
        Some(&king),
    ))?;
    s.add(Body::Name {
        record: king.clone(),
        name: "Orhun the Younger".into(),
        note: "before the crown".into(),
        period: period.clone(),
        visibility: Visibility::Open,
        home: Home::World,
    })?;

    let section = |field: Option<&Id>, content, truth, writing, home| Body::Section {
        record: king.clone(),
        field: field.cloned(),
        tab: "Secrets".into(),
        title: "Fate".into(),
        content,
        period: period.clone(),
        position: 2048,
        visibility: Visibility::Private,
        truth,
        believed_by: "the people of the coast".into(),
        writing,
        home,
    };
    let fate = section(
        None,
        Content::Text(format!(
            "**Alive**, seen in [Akçakale](record:{town}) and near [the white town](record:{town}#written).\n\n- ğüşıöç İ"
        )),
        Truth::True,
        Writing::Finished,
        Home::World,
    );
    let fate_id = s.add(fate.clone())?;
    s.put(&fate_id, &fate)?;
    s.add(section(
        Some(&fields[1]),
        Content::Number("41.50".into()),
        Truth::Rumor,
        Writing::Draft,
        Home::World,
    ))?;
    s.add(section(
        Some(&fields[2]),
        Content::YesNo(true),
        Truth::False,
        Writing::Undecided,
        from_campaign(Standing::Canon),
    ))?;
    s.add(section(
        Some(&fields[3]),
        Content::Date(when.clone()),
        Truth::True,
        Writing::Draft,
        from_campaign(Standing::Own),
    ))?;

    let link = Body::Link {
        from: king.clone(),
        to: town.clone(),
        relation: lives_in,
        note: "in the old tower".into(),
        period,
        visibility: Visibility::Open,
        truth: Truth::True,
        home: Home::World,
    };
    let link_id = s.add(link.clone())?;
    s.add(Body::Event {
        record: ship.clone(),
        when,
        progress: Progress::Happened,
        source: Some(Source::Party),
        truth: Truth::Rumor,
        visibility: Visibility::Private,
        home: from_campaign(Standing::Proposed),
    })?;
    s.add(Body::Session {
        record: ship.clone(),
        number: 12,
        played_on: Some("2026-11-30".into()),
        progress: Progress::Cancelled,
    })?;
    s.add(Body::Stop {
        session: ship.clone(),
        place: king.clone(),
        position: 1 << 20,
    })?;
    s.add(Body::Secret {
        campaign: campaign.clone(),
        section: fate_id.clone(),
        learned_in: Some(ship.clone()),
    })?;
    // The fate is private. Only the king's player has read of it.
    s.show_parts(
        Scope::Campaign(&campaign),
        &[(fate_id.clone(), Audience::Only(vec![king.clone()]))],
    )?;
    let guard = s.add(Body::Creature {
        world: world.clone(),
        name: "Drowned Guard".into(),
        about: "Medium Undead".into(),
        armor: Some(18),
        hp: Some(103),
        initiative: Some(-1),
        challenge: "1/2".into(),
        text: "Speed 20 ft.\n\nActions\nRusty Halberd. It hits.".into(),
    })?;
    s.add(Body::RandomTable {
        world: world.clone(),
        name: "Names of the Salt Folk".into(),
        gives: "people".into(),
        people: "Salt Folk".into(),
        entries: "Mirra\n{Tam|Tem} Dune\nOne of {2d6} sisters".into(),
    })?;
    let combat = s.add(Body::Combat {
        campaign: campaign.clone(),
        name: "At the old lighthouse".into(),
        position: 1 << 20,
        round: 2,
        turn: None,
    })?;
    let mut fighters = vec![];
    for (part, name) in [
        (Part::Player, "Orhun"),
        (Part::Enemy, "Drowned Guard 1"),
        (Part::Lair, "Lair Action"),
    ] {
        let place = part == Part::Lair;
        let enemy = part == Part::Enemy;
        fighters.push(s.add(Body::Fighter {
            combat: combat.clone(),
            part,
            record: (part == Part::Player).then(|| king.clone()),
            creature: enemy.then(|| guard.clone()),
            name: name.into(),
            group: enemy.then(|| "drowned guards".into()),
            number: enemy.then_some(1),
            initiative: Some(if enemy { -1 } else { 20 }),
            armor: (!place).then_some(18),
            hp: (!place).then_some(74),
            max_hp: (!place).then_some(103),
            temp_hp: if enemy { 0 } else { 13 },
            conditions: match enemy {
                true => vec![
                    Condition {
                        name: "Exhaustion".into(),
                        round: 1,
                        level: Some(2),
                    },
                    Condition {
                        name: "Prone".into(),
                        round: 2,
                        level: None,
                    },
                ],
                false => vec![],
            },
            position: fighters.len() as i64 * (1 << 20),
        })?);
    }
    s.put(
        &combat,
        &Body::Combat {
            campaign: campaign.clone(),
            name: "At the old lighthouse".into(),
            position: 1 << 20,
            round: 2,
            turn: Some(fighters[1].clone()),
        },
    )?;
    let part = s.add(Body::Step {
        session: ship.clone(),
        name: "The dark lighthouse".into(),
        text: format!(
            "Ask [Kral Orhun](record:{king}) about the oil.\n\n\
             | Ware | Price |\n| --- | --- |\n\
             | Lamp oil \\| small | 2 silver<br>[Kral Orhun](record:{king}) pays |"
        ),
        level: 0,
        progress: Progress::Happened,
        position: 1 << 20,
    })?;
    let step = s.add(Body::Step {
        session: ship.clone(),
        name: format!("Up the stairs with [Kral Orhun](record:{king})"),
        text: String::new(),
        level: 1,
        progress: Progress::Planned,
        position: 2 << 20,
    })?;
    for (what, name, step, record, combat) in [
        (CardKind::Person, "Old Kerem", Some(&step), None, None),
        (CardKind::Place, "Akçakale", None, Some(&town), None),
        (
            CardKind::Encounter,
            "At the old lighthouse",
            Some(&part),
            None,
            Some(&combat),
        ),
    ] {
        s.add(Body::Card {
            session: ship.clone(),
            step: step.cloned(),
            what,
            name: name.into(),
            about: "Knows the way inside".into(),
            record: record.cloned(),
            combat: combat.cloned(),
            position: 1 << 20,
        })?;
    }
    s.add(Body::Happening {
        session: ship.clone(),
        step: Some(part),
        text: "They drank with Old Kerem".into(),
        written: 1_798_804_800_000,
        left_out: true,
    })?;
    for category in [&characters, &npcs] {
        s.add(Body::Membership {
            record: king.clone(),
            category: category.clone(),
        })?;
    }
    s.set_star(Scope::World(&world), &town, true)?;
    s.set_star(Scope::Campaign(&campaign), &king, true)?;
    s.set_heading(Scope::World(&world), &town, Some(Heading::Places))?;
    s.set_heading(Scope::Campaign(&campaign), &king, Some(Heading::Others))?;

    let old = s.save_image(b"an old drawing")?;
    let new = s.save_image(b"a new drawing")?;
    let map = Body::Map {
        record: town.clone(),
        name: "Harbour".into(),
        image: new.clone(),
        relief: Some(s.save_image(b"heights")?),
        coast: Some(s.save_image(b"coast")?),
        size: Some([1_200_000, 800_500]),
        pin_size: 80,
        styles: Some(
            [("forest", "autumn"), ("water", "cartoon")]
                .map(|(part, style)| (part.into(), style.into()))
                .into(),
        ),
        painted: Some(s.save_image(b"painted")?),
        position: 1,
        visibility: Visibility::Open,
        home: Home::World,
    };
    let map = s.add(map)?;
    s.add(Body::PoliticalMap {
        map: map.clone(),
        name: "Before the war".into(),
        colors: Some(s.save_image(b"colors")?),
        position: 2,
        visibility: Visibility::Open,
        home: Home::World,
    })?;
    s.add(Body::Picture {
        record: town.clone(),
        image: old,
        caption: "The lighthouse".into(),
        position: 0,
        visibility: Visibility::Private,
        home: Home::World,
    })?;
    let mut pins = vec![];
    for record in [None, Some(town.clone())] {
        pins.push(s.add(Body::Pin {
            map: map.clone(),
            record,
            title: "Cove".into(),
            note: "Smugglers land here.".into(),
            x: 250_000,
            y: 1_000_000,
            icon: "anchor".into(),
            color: "#2266aa".into(),
            from_zoom: 150,
            size: 65,
            style: Some("wooden".into()),
            lettering: Some(Lettering {
                size: 350,
                curve: -40,
                turn: 15,
                spacing: 60,
                kind: "water".into(),
                dx: -20_000,
                dy: 35_000,
                alone: true,
            }),
            visibility: Visibility::Private,
            home: Home::World,
        })?);
    }
    s.add(Body::Road {
        map: map.clone(),
        from: pins[0].clone(),
        to: pins[1].clone(),
        name: "The Salt Road".into(),
        points: vec![
            [250_000, 1_000_000],
            [300_000, 900_000],
            [250_000, 1_000_000],
        ],
        automatic: true,
        joints: Some(vec![[300_000, 900_000]]),
        style: Some("paved".into()),
        visibility: Visibility::Private,
        home: Home::World,
    })?;

    let party = PartyPlace {
        at: [310_000, 905_000],
        moved: 1_798_804_800_000,
        hidden: true,
        visibility: Visibility::Private,
    };
    s.set_party(&campaign, &map, Some(party))?;
    let today = Today {
        date: date(256, Some(2), Some(9)),
        hour: Some(Hour::Evening),
    };
    s.set_today(&campaign, Some(today))?;

    let mut dead = fate.clone();
    if let Body::Section { content, .. } = &mut dead {
        *content = Content::Text("Dead.".into());
    }
    s.add(Body::Difference {
        campaign: campaign.clone(),
        item: fate_id,
        change: Change::Instead(Box::new(dead)),
        world_version: Box::new(fate),
    })?;
    s.add(Body::Difference {
        campaign: campaign.clone(),
        item: link_id,
        change: Change::Removed,
        world_version: Box::new(link),
    })?;
    s.add(Body::Note {
        world: Some(world.clone()),
        campaign: Some(campaign.clone()),
        text: "A bell that rings under water\n| Hour | Strokes |\n| --- | --- |\n| Dusk | 2 |"
            .into(),
    })?;
    let gone = s.add(record("In the trash", Home::World, None))?;
    s.delete(&gone)
}
