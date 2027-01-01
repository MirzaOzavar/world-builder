//! What is touched when a record is gone. All content is invented.

mod common;
use common::*;
use world_builder_core::*;

struct Coast {
    s: Setup,
    world: Id,
    campaign: Id,
    yelda: Id,
    town: Id,
}

fn coast() -> Coast {
    let mut s = setup();
    let pc = &mut s.pc;
    let world = pc.create_world("Sample World").unwrap();
    let campaign = pc
        .create_campaign(&world, "The Salt Road", CampaignMode::KeepDifferences)
        .unwrap();
    let yelda = pc.add(of(&world, "Captain Yelda", "character")).unwrap();
    let town = pc.add(of(&world, "Işık Limanı", "settlement")).unwrap();
    Coast {
        s,
        world,
        campaign,
        yelda,
        town,
    }
}

fn of(world: &str, name: &str, template: &str) -> Body {
    let mut body = record(world, name);
    if let Body::Record { template: t, .. } = &mut body {
        *t = Some(template_id(world, template));
    }
    body
}

fn date(year: i64, month: u16, day: u16) -> Date {
    Date {
        year,
        month: Some(month),
        day: Some(day),
    }
}

impl Coast {
    fn add(&mut self, name: &str, template: &str) -> Id {
        self.s.pc.add(of(&self.world, name, template)).unwrap()
    }

    fn link(&mut self, from: &str, key: &str, to: &str) -> Id {
        let relation = relation_id(&self.world, key);
        let world = Scope::World(&self.world);
        self.s.pc.connect(world, from, &relation, to).unwrap()
    }

    fn write(&mut self, record: &str, title: &str, text: &str) -> Id {
        self.s.pc.add(section(record, title, text)).unwrap()
    }

    fn event(&mut self, name: &str, from: Date, progress: Progress) -> Id {
        let record = self.s.pc.add(record(&self.world, name)).unwrap();
        let body = Body::Event {
            record: record.clone(),
            when: When {
                from: Some(from),
                ..When::default()
            },
            source: None,
            progress,
            truth: Truth::True,
            visibility: Visibility::Private,
            home: Home::World,
        };
        self.s.pc.add(body).unwrap();
        record
    }

    fn end(&mut self, link: &str, to: Date) {
        let mut body = self.s.pc.get(link).unwrap().body;
        if let Body::Link { period, .. } = &mut body {
            period.to = Some(to);
        }
        self.s.pc.put(link, &body).unwrap();
    }

    fn today(&mut self, date: Date) {
        let today = Some(Today { date, hour: None });
        self.s.pc.set_today(&self.campaign, today).unwrap();
    }

    fn seen(&self, viewer: Viewer, record: &str) -> Depends {
        let scope = Scope::Campaign(&self.campaign);
        let view = self.s.pc.view(scope, viewer).unwrap();
        view.depends_on(record).unwrap()
    }

    fn depends(&self, record: &str) -> Depends {
        self.seen(Viewer::Owner, record)
    }
}

fn names<'a>(of: impl IntoIterator<Item = &'a Touched>) -> Vec<&'a str> {
    of.into_iter().map(|t| t.name.as_str()).collect()
}

fn without(d: &Depends) -> Vec<(&str, Lost, Vec<&str>)> {
    let all = d.without.iter();
    all.map(|w| (w.of.name.as_str(), w.lost, names(&w.members)))
        .collect()
}

fn others(d: &Depends) -> Vec<(&str, &str)> {
    let all = d.others.iter();
    all.map(|t| (t.to.name.as_str(), t.label.as_str()))
        .collect()
}

#[test]
fn only_what_has_nobody_else_is_left_without_a_leader() {
    let mut c = coast();
    let (yelda, town) = (c.yelda.clone(), c.town.clone());
    let order = c.add("Order of the Lamp", "organization");
    let orhun = c.add("Orhun", "character");
    let mira = c.add("Mira", "character");
    for member in [&yelda, &orhun, &mira] {
        c.link(member, "member_of", &order);
    }
    c.link(&yelda, "leads", &order);
    c.link(&yelda, "governs", &town);
    let status = id_for_field(&c.world, "character", "status");
    let mut dead = section(&mira, "", "Dead");
    if let Body::Section { field, .. } = &mut dead {
        *field = Some(status);
    }
    c.s.pc.add(dead).unwrap();

    // Mira is dead, and leads nothing any more.
    let found = c.depends(&yelda);
    let expected = vec![
        ("Order of the Lamp", Lost::Leader, vec!["Orhun"]),
        ("Işık Limanı", Lost::Ruler, vec![]),
    ];
    assert_eq!(without(&found), expected);
    assert_eq!(others(&found), vec![], "what is shown once is enough");

    c.link(&mira, "governs", &town);
    assert_eq!(without(&c.depends(&yelda)), expected);
    let second = c.link(&orhun, "governs", &town);
    let found = c.depends(&yelda);
    assert_eq!(without(&found), expected[..1]);
    assert_eq!(others(&found), vec![("Işık Limanı", "governs")]);

    // Orhun governed it only until 250.
    c.end(&second, date(250, 1, 1));
    assert_eq!(without(&c.depends(&yelda)), expected);
    c.today(date(249, 5, 1));
    assert_eq!(without(&c.depends(&yelda)), expected[..1]);
    c.today(date(251, 5, 1));
    assert_eq!(without(&c.depends(&yelda)), expected);
}

/// The identity of a field of a ready template.
fn id_for_field(world: &str, template: &str, key: &str) -> Id {
    world_builder_core::model::id_for("field", &template_id(world, template), key)
}

#[test]
fn a_place_that_is_gone_leaves_those_who_live_and_stand_there() {
    let mut c = coast();
    let (yelda, town) = (c.yelda.clone(), c.town.clone());
    let guild = c.add("Salt Guild", "organization");
    let pier = c.add("The old pier", "settlement");
    let halim = c.add("Halim", "character");
    for person in [&yelda, &halim] {
        c.link(person, "lives_in", &town);
    }
    c.link(&halim, "member_of", &guild);
    for thing in [&guild, &pier] {
        c.link(thing, "located_in", &town);
    }
    c.link(&yelda, "friend_of", &halim);
    let found = c.depends(&town);
    assert_eq!(names(&found.residents), ["Captain Yelda", "Halim"]);
    assert_eq!(
        without(&found),
        [
            ("Salt Guild", Lost::Headquarters, vec!["Halim"]),
            ("The old pier", Lost::Place, vec![]),
        ]
    );
    assert_eq!(others(&found), vec![]);
    let found = c.depends(&yelda);
    assert_eq!(found.close[0].label, "friend of");
    assert_eq!(others(&found), [("Işık Limanı", "lives in")]);
}

#[test]
fn plans_that_are_not_played_yet_and_fights_that_are_not_over_are_found() {
    let mut c = coast();
    let (yelda, campaign) = (c.yelda.clone(), c.campaign.clone());
    let pc = &mut c.s.pc;
    let session = pc.create_session(&campaign, "The harbour lights").unwrap();
    let new = [
        ("The dark lighthouse".to_string(), 0),
        ("Talk to the captain".to_string(), 1),
        (format!("Ask [Captain Yelda](record:{yelda})"), 1),
        ("Finale with Captain Yelda".to_string(), 0),
        ("Something else".to_string(), 0),
    ];
    let steps = pc.add_steps(&campaign, &session, None, &new).unwrap();
    let card = NewCard::Record(yelda.clone());
    pc.add_card(&campaign, &session, Some(&steps[1]), card.clone())
        .unwrap();
    let rows = |c: &Coast| -> Vec<(String, String, bool)> {
        let plans = c.depends(&c.yelda).plans.into_iter();
        plans.map(|p| (p.name, p.under, p.alone)).collect()
    };
    let row = |name: &str, under: &str, alone| (name.to_string(), under.to_string(), alone);
    let above = "The dark lighthouse";
    let all = [
        row("Talk to the captain", above, true),
        row("Ask Captain Yelda", above, false),
        row("Finale with Captain Yelda", "", false),
    ];
    assert_eq!(rows(&c), all);

    let pc = &mut c.s.pc;
    let other = NewCard::Named(CardKind::Person, "Old Kerem".into());
    pc.add_card(&campaign, &session, Some(&steps[1]), other)
        .unwrap();
    let done = StepChange::Progress(Progress::Happened);
    for step in &steps[2..4] {
        pc.change_step(&campaign, step, done.clone()).unwrap();
    }
    assert_eq!(rows(&c), [row("Talk to the captain", above, false)]);

    // Without a step the session itself is named.
    let pc = &mut c.s.pc;
    pc.change_step(&campaign, &steps[1], done).unwrap();
    assert_eq!(rows(&c), []);
    c.s.pc.add_card(&campaign, &session, None, card).unwrap();
    assert_eq!(rows(&c), [row("The harbour lights", "", false)]);

    let pc = &mut c.s.pc;
    let fight = pc.add_combat(&campaign, "Wreckers").unwrap();
    // Each by itself, because those added together are numbered.
    let enemies = [(); 2].map(|_| pc.add_enemies(&campaign, &fight, 1).unwrap().remove(0));
    assert!(c.depends(&yelda).fights.is_empty());
    let pc = &mut c.s.pc;
    let name = FighterChange::Name("Captain Yelda".into());
    pc.change_fighter(&campaign, &enemies[0], name).unwrap();
    assert_eq!(c.depends(&yelda).fights, [(fight, "Wreckers".to_string())]);
    for enemy in &enemies {
        for change in [FighterChange::MaxHp(Some(5)), FighterChange::Hp(Some(0))] {
            let pc = &mut c.s.pc;
            pc.change_fighter(&campaign, enemy, change).unwrap();
        }
    }
    assert!(c.depends(&yelda).fights.is_empty(), "every enemy fell");
}

#[test]
fn only_secrets_that_players_do_not_know_are_told_and_only_to_the_owner() {
    let mut c = coast();
    let (yelda, town, campaign) = (c.yelda.clone(), c.town.clone(), c.campaign.clone());
    let own = c.write(&yelda, "What only she knows", "She put the light out.");
    let there = c.write(&town, "Who sold the oil", "Captain Yelda kept silent.");
    let unrelated = c.write(&town, "Under the pier", "A tunnel.");
    for section in [&own, &there, &unrelated] {
        let pc = &mut c.s.pc;
        pc.set_secret(&campaign, section, Audience::Nobody, None)
            .unwrap();
    }
    let titles = |c: &Coast| -> Vec<(String, bool)> {
        let secrets = c.depends(&c.yelda).secrets.into_iter();
        secrets.map(|s| (s.title, s.here)).collect()
    };
    let (first, second) = (
        ("What only she knows".to_string(), true),
        ("Who sold the oil".to_string(), false),
    );
    assert_eq!(titles(&c), [first.clone(), second]);
    let pc = &mut c.s.pc;
    pc.set_secret(&campaign, &there, Audience::Everyone, None)
        .unwrap();
    assert_eq!(titles(&c), [first]);
    for viewer in [Viewer::Player, Viewer::One(&yelda), Viewer::Anyone] {
        assert_eq!(c.seen(viewer, &yelda), Depends::default());
    }
}

#[test]
fn quests_and_events_to_come_are_apart_from_what_only_mentions_it() {
    let mut c = coast();
    let (yelda, campaign) = (c.yelda.clone(), c.campaign.clone());
    let quest = c.add("Relight the lighthouse", "encounter");
    c.write(&quest, "Reward", "Captain Yelda pays 200 crowns.");
    let quests = category_id(&campaign, "quests_objectives/side_quests");
    c.s.pc.set_category(&quest, &quests, true).unwrap();
    c.today(date(259, 7, 3));
    let sails = c.event("Yelda sails north", date(259, 7, 6), Progress::Planned);
    let fire = c.event("The mill fire", date(256, 7, 1), Progress::Happened);
    let feast = c.event("Night of lanterns", date(259, 7, 3), Progress::Happened);
    let off = c.event("The duel", date(259, 7, 9), Progress::Cancelled);
    let far = c.event("The comet", date(300, 1, 1), Progress::Happened);
    for event in [&sails, &fire, &feast, &off, &far] {
        c.link(&yelda, "took_part_in", event);
    }
    let text = format!("A friend of [the captain](record:{yelda}#written).");
    let heron = c.add("The Grey Heron", "organization");
    c.write(&heron, "Guests", &text);
    // Neither a longer word nor the word in small letters is the name.
    let wrong = c.add("Somewhere", "settlement");
    c.write(&wrong, "Text", "Captain Yeldan and a captain yelda.");

    let found = c.depends(&yelda);
    assert_eq!(
        names(found.quests.iter().map(|q| &q.of)),
        ["Relight the lighthouse"]
    );
    assert_eq!(found.quests[0].text, "Captain Yelda pays 200 crowns.");
    let coming: Vec<_> = found
        .coming
        .iter()
        .map(|e| (e.of.name.as_str(), e.days))
        .collect();
    let expected = [
        ("Night of lanterns", Some(0)),
        ("Yelda sails north", Some(3)),
        ("The comet", None),
    ];
    assert_eq!(coming, expected);
    assert_eq!(
        others(&found),
        [
            ("The duel", "took part in"),
            ("The mill fire", "took part in"),
            ("The Grey Heron", ""),
        ]
    );
    // Another name finds more.
    let name = Body::Name {
        record: yelda.clone(),
        name: "Yeldan".into(),
        note: String::new(),
        period: Period::default(),
        visibility: Visibility::Private,
        home: Home::World,
    };
    c.s.pc.add(name).unwrap();
    assert!(others(&c.depends(&yelda)).contains(&("Somewhere", "")));
}

#[test]
fn looking_changes_nothing_and_a_world_without_a_campaign_has_no_plans() {
    let c = coast();
    let before = c.s.pc.revision().unwrap();
    let view = c.s.pc.view(Scope::World(&c.world), Viewer::Owner).unwrap();
    assert_eq!(view.depends_on(&c.yelda).unwrap(), Depends::default());
    assert!(view.depends_on(&c.campaign).is_err());
    assert_eq!(c.s.pc.revision().unwrap(), before);
}
