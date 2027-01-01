//! Finding words everywhere, and putting others in their place.

mod common;
use common::*;
use world_builder_core::*;

fn wanted(words: &str) -> Wanted {
    Wanted {
        words: words.into(),
        whole: true,
        any_case: false,
    }
}

fn find(s: &Store, place: &str, wanted: &Wanted) -> Vec<Passage> {
    let (found, more) = s.find_words(place, wanted).unwrap();
    assert!(!more);
    found
}

/// Chooses those that fit.
fn choose(found: &[Passage], fits: impl Fn(&Passage) -> bool) -> Vec<Chosen> {
    let mut chosen: Vec<Chosen> = vec![];
    for p in found.iter().filter(|p| fits(p)) {
        match chosen.iter_mut().find(|c| c.item == p.item) {
            Some(c) => c.numbers.push(p.number),
            None => chosen.push(Chosen {
                item: p.item.clone(),
                seen: p.seen.clone(),
                numbers: vec![p.number],
            }),
        }
    }
    chosen
}

/// Replaces it everywhere.
fn replace(s: &mut Store, place: &str, words: &str, to: &str) -> Joined {
    let wanted = wanted(words);
    let found = find(s, place, &wanted);
    assert!(!found.is_empty());
    let all = choose(&found, |_| true);
    s.replace_words(&wanted, to, &all).unwrap()
}

#[test]
fn a_name_is_corrected_wherever_it_was_written() {
    let mut s = setup();
    let pc = &mut s.pc;
    let world = pc.create_world("Sample World").unwrap();
    let family = pc.add_record(&world, "House Talmirren").unwrap();
    let other = pc.add_record(&world, "Elsewhere").unwrap();
    let text = "Talmirren'in evi. TALMIRREN, Talmirrenler, **Talmirren**.";
    let house = pc.add_section(&family, "Description", text).unwrap();
    let link = pc
        .connect(
            Scope::World(&world),
            &family,
            &relation_id(&world, "allied_with"),
            &other,
        )
        .unwrap();
    let mut noted = pc.get(&link).unwrap().body;
    if let Body::Link { note, .. } = &mut noted {
        *note = "since Talmirren came".into();
    }
    pc.put(&link, &noted).unwrap();
    let campaign = pc
        .create_campaign(&world, "The Salt Road", CampaignMode::KeepDifferences)
        .unwrap();
    let session = pc.create_session(&campaign, "Night at the inn").unwrap();
    let step = pc
        .add_steps(&campaign, &session, None, &[("Ask Talmirren".into(), 0)])
        .unwrap()
        .remove(0);
    let gone = pc.add_record(&world, "Talmirren the Old").unwrap();
    pc.delete(&gone).unwrap();
    let before = pc.content().unwrap();

    let found = find(pc, &world, &wanted("Talmirren"));
    let where_: Vec<_> = found
        .iter()
        .map(|p| {
            let page = p.page.as_ref().map(|n| n.name.as_str()).unwrap_or_default();
            let campaign = p.campaign.as_ref().map(|c| c.name.as_str());
            (page, p.kind, p.title.as_str(), p.is_name, campaign)
        })
        .collect();
    assert_eq!(
        where_,
        [
            ("House Talmirren", "record", "", true, None),
            ("House Talmirren", "link", "Elsewhere", false, None),
            ("House Talmirren", "section", "Description", false, None),
            ("House Talmirren", "section", "Description", false, None),
            (
                "Night at the inn",
                "step",
                "Ask Talmirren",
                true,
                Some("The Salt Road")
            ),
        ]
    );
    assert_eq!(
        found[2].after,
        "'in evi. TALMIRREN, Talmirrenler, Talmirren."
    );
    assert_eq!(
        found[3].before,
        "Talmirren'in evi. TALMIRREN, Talmirrenler, "
    );
    // The same from the campaign.
    assert_eq!(find(pc, &campaign, &wanted("Talmirren")), found);

    let done = replace(pc, &world, "Talmirren", "Tallmiren");
    assert_eq!(
        text_of(&pc.get(&house).unwrap().body),
        "Tallmiren'in evi. TALMIRREN, Talmirrenler, **Tallmiren**."
    );
    assert!(
        matches!(pc.get(&family).unwrap().body, Body::Record { name, .. } if name == "House Tallmiren")
    );
    assert!(
        matches!(pc.get(&step).unwrap().body, Body::Step { name, .. } if name == "Ask Tallmiren")
    );
    assert!(find(pc, &world, &wanted("Talmirren")).is_empty());
    pc.separate(&done).unwrap();
    assert_eq!(pc.content().unwrap(), before);
}

#[test]
fn only_what_was_chosen_changes_and_only_as_it_was_seen() {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let page = s.pc.add_record(&world, "Harbour").unwrap();
    let text =
        s.pc.add_section(&page, "Description", "Ada, Ada, Ada")
            .unwrap();
    let ada = wanted("Ada");
    let found = find(&s.pc, &world, &ada);
    let second = choose(&found, |p| p.number == 1);
    s.pc.replace_words(&ada, "Eda [x]", &second).unwrap();
    assert_eq!(s.pc.text(&text).unwrap(), r"Ada, Eda \[x\], Ada");
    // The places are not those that were seen any more.
    let late = s.pc.replace_words(&ada, "Eda", &second);
    assert!(matches!(late, Err(Error::NotAllowed(_))));
    // A record cannot lose its name, and then nothing changes.
    let harbour = wanted("Harbour");
    let found = find(&s.pc, &world, &harbour);
    assert!(
        s.pc.replace_words(&harbour, "", &choose(&found, |_| true))
            .is_err()
    );
    assert_eq!(find(&s.pc, &world, &harbour), found);
}

#[test]
fn whole_words_and_capitals_are_the_users_choice() {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let page = s.pc.add_record(&world, "Page").unwrap();
    s.pc.add_section(&page, "", "Işık IŞIK ışıklar İnci inci")
        .unwrap();
    let count = |words: &str, whole, any_case| {
        let words = words.into();
        find(
            &s.pc,
            &world,
            &Wanted {
                words,
                whole,
                any_case,
            },
        )
        .len()
    };
    assert_eq!(count("Işık", true, false), 1);
    assert_eq!(count("Işık", true, true), 2);
    assert_eq!(count("Işık", false, true), 3);
    assert_eq!(count("inci", true, true), 2);
    assert_eq!(count(" ", false, true), 0);
}

#[test]
fn links_are_not_broken() {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let king = s.pc.add_record(&world, "Orhun").unwrap();
    let page = s.pc.add_record(&world, "Page").unwrap();
    let written = format!(
        "Orhun, [Orhun](record:{king}), [old Orhun](record:{king}#written), [x](https://a.example/Orhun) https://b.example/Orhun"
    );
    let text = s.pc.add_section(&page, "", &written).unwrap();
    let found = find(&s.pc, &world, &wanted("Orhun"));
    let here = choose(&found, |p| p.kind == "section");
    assert_eq!(here[0].numbers, [0, 1]);
    assert_eq!(found.last().unwrap().before, "Orhun, Orhun, old ");
    s.pc.replace_words(&wanted("Orhun"), "Orhan", &here)
        .unwrap();
    assert_eq!(
        s.pc.text(&text).unwrap(),
        written
            .replacen("Orhun", "Orhan", 1)
            .replace("old Orhun", "old Orhan")
    );
    // Words that are part of an identity are not found.
    assert!(
        find(
            &s.pc,
            &world,
            &Wanted {
                words: king[..6].into(),
                whole: false,
                any_case: true
            }
        )
        .is_empty()
    );
}

#[test]
fn a_choice_of_a_field_stays_one_of_its_choices() {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let page = s.pc.add_record(&world, "Page").unwrap();
    let template = Body::Template {
        world: world.clone(),
        name: "Kind".into(),
        key: None,
        position: 0,
    };
    let template = s.pc.add(template).unwrap();
    let options = vec!["Alive".into(), "Dead".into()];
    let field = Body::Field {
        template,
        name: "Fate".into(),
        key: None,
        expects: FieldKind::Choice { options },
        position: 0,
    };
    let field = s.pc.add(field).unwrap();
    let mut value = section(&page, "", "Alive");
    if let Body::Section { field: of, .. } = &mut value {
        *of = Some(field);
    }
    s.pc.add(value).unwrap();
    assert!(find(&s.pc, &world, &wanted("Alive")).is_empty());
}

#[test]
fn a_campaigns_own_version_is_corrected_with_the_world() {
    let mut s = setup();
    let pc = &mut s.pc;
    let world = pc.create_world("Sample World").unwrap();
    let king = pc.add_record(&world, "King").unwrap();
    let fate = pc.add_section(&king, "Fate", "Orhun lives.").unwrap();
    let campaign = pc
        .create_campaign(&world, "Main", CampaignMode::KeepDifferences)
        .unwrap();
    let scope = Scope::Campaign(&campaign);
    let seen = pc
        .view(scope, Viewer::Owner)
        .unwrap()
        .item(&fate)
        .unwrap()
        .unwrap()
        .body;
    let new = with_text(seen.clone(), "Orhun is dead.");
    pc.edit(scope, &fate, &seen, &new).unwrap();
    let found = find(pc, &world, &wanted("Orhun"));
    let of: Vec<_> = found
        .iter()
        .map(|p| (p.kind, p.campaign.is_some()))
        .collect();
    assert_eq!(of, [("section", false), ("section", true)]);

    let before = pc.content().unwrap();
    let done = replace(pc, &campaign, "Orhun", "Orhan");
    let shown = pc
        .view(scope, Viewer::Owner)
        .unwrap()
        .item(&fate)
        .unwrap()
        .unwrap();
    assert_eq!(text_of(&shown.body), "Orhan is dead.");
    assert_eq!(pc.text(&fate).unwrap(), "Orhan lives.");
    // Correcting a word in both gives nothing to look at again.
    let proposals = pc.proposals(&campaign).unwrap();
    assert_eq!(proposals.len(), 1);
    assert!(!proposals[0].world_changed_since);
    pc.separate(&done).unwrap();
    assert_eq!(pc.content().unwrap(), before);

    // Where the campaign had only corrected that word, it follows the world again.
    let seen = pc
        .view(scope, Viewer::Owner)
        .unwrap()
        .item(&fate)
        .unwrap()
        .unwrap()
        .body;
    pc.edit(
        scope,
        &fate,
        &seen,
        &with_text(seen.clone(), "Orhan lives."),
    )
    .unwrap();
    replace(pc, &world, "Orhun", "Orhan");
    assert!(pc.proposals(&campaign).unwrap().is_empty());
    let shown = pc
        .view(scope, Viewer::Owner)
        .unwrap()
        .item(&fate)
        .unwrap()
        .unwrap();
    assert_eq!(
        (text_of(&shown.body), shown.mark),
        ("Orhan lives.", Mark::World)
    );
}

#[test]
fn a_separate_copy_and_another_world_are_told_apart() {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let king = s.pc.add_record(&world, "Orhun").unwrap();
    s.pc.add_section(&king, "", "Orhun").unwrap();
    s.pc.create_campaign(&world, "Copy", CampaignMode::SeparateCopy)
        .unwrap();
    let other = s.pc.create_world("Other World").unwrap();
    s.pc.add_record(&other, "Orhun").unwrap();
    let found = find(&s.pc, &world, &wanted("Orhun"));
    let of: Vec<_> = found
        .iter()
        .map(|p| (p.kind, p.campaign.is_some()))
        .collect();
    assert_eq!(of.len(), 4);
    assert_eq!(of.iter().filter(|(_, copy)| *copy).count(), 2);
    assert_eq!(find(&s.pc, &other, &wanted("Orhun")).len(), 1);
}

#[test]
fn a_link_keeps_its_words_when_its_record_gets_another_name() {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let king = s.pc.add_record(&world, "Orhun").unwrap();
    let page = s.pc.add_record(&world, "Page").unwrap();
    let written = format!("[Orhun](record:{king}), [the king](record:{king}#written)");
    let text = s.pc.add_section(&page, "", &written).unwrap();
    s.pc.put(&king, &record(&world, "Orhan")).unwrap();
    let view = s.pc.view(Scope::World(&world), Viewer::Owner).unwrap();
    let shown = view.item(&text).unwrap().unwrap();
    assert_eq!(text_of(&shown.body), written.replacen("Orhun", "Orhan", 1));
    let mentioned = view.page(&king).unwrap().mentioned_in;
    assert_eq!(mentioned.len(), 1);
}

#[test]
fn a_table_is_read_as_words_and_stays_whole() {
    let mut s = setup();
    let pc = &mut s.pc;
    let world = pc.create_world("Sample World").unwrap();
    let inn = pc.add_record(&world, "The Grey Heron").unwrap();
    let owner = pc.add_record(&world, "Old Kerem").unwrap();
    let table = format!(
        "| Ware | Price |\n| --- | --- |\n| Lamp oil<br>small | 2 silver |\n| [Old Kerem](record:{owner}) | free |"
    );
    let prices = pc.add_section(&inn, "Prices", &table).unwrap();
    let passages = find(pc, &world, &wanted("silver"));
    assert_eq!(passages[0].before, "Ware · Price Lamp oil small · 2 ");

    // A sign that ends a cell is no such sign in what takes the place of a word.
    replace(pc, &world, "silver", "gold|silver");
    // Nor in the name of a record.
    let mut renamed = pc.get(&owner).unwrap().body;
    if let Body::Record { name, .. } = &mut renamed {
        *name = "Kerem | the Old".into();
    }
    pc.put(&owner, &renamed).unwrap();
    let view = pc.view(Scope::World(&world), Viewer::Owner).unwrap();
    let page = view.page(&inn).unwrap();
    let shown = page.sections.iter().find(|s| s.id == prices).unwrap();
    let Body::Section {
        content: Content::Text(text),
        ..
    } = &shown.body
    else {
        panic!("no text");
    };
    assert_eq!(
        *text,
        format!(
            "| Ware | Price |\n| --- | --- |\n| Lamp oil<br>small | 2 gold\\|silver |\n| [Kerem \\| the Old](record:{owner}) | free |"
        )
    );
}
