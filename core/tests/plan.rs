//! The plan of a session, its cards and what happened. All content is invented.

mod common;
use common::*;
use world_builder_core::*;

struct Table {
    s: Setup,
    world: Id,
    campaign: Id,
    session: Id,
}

fn table() -> Table {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let campaign =
        s.pc.create_campaign(&world, "The Salt Road", CampaignMode::KeepDifferences)
            .unwrap();
    let session =
        s.pc.create_session(&campaign, "The harbour lights")
            .unwrap();
    Table {
        s,
        world,
        campaign,
        session,
    }
}

impl Table {
    fn steps(&mut self, after: Option<&str>, new: &[(&str, u8)]) -> Vec<Id> {
        let new: Vec<_> = new.iter().map(|(n, l)| (n.to_string(), *l)).collect();
        let pc = &mut self.s.pc;
        pc.add_steps(&self.campaign, &self.session, after, &new)
            .unwrap()
    }

    fn card(&mut self, step: Option<&str>, new: NewCard) -> Id {
        let pc = &mut self.s.pc;
        pc.add_card(&self.campaign, &self.session, step, new)
            .unwrap()
    }

    fn plan(&self) -> Plan {
        plan(&self.s.pc, &self.campaign, &self.session)
    }

    /// Each step with a dash for every level.
    fn list(&self) -> Vec<String> {
        let steps = self.plan().steps.into_iter();
        steps
            .map(|s| match s.body {
                Body::Step { name, level, .. } => "-".repeat(level.into()) + &name,
                _ => unreachable!(),
            })
            .collect()
    }
}

fn plan(store: &Store, campaign: &str, session: &str) -> Plan {
    let view = store.view(Scope::Campaign(campaign), Viewer::Owner);
    view.unwrap().plan(session).unwrap()
}

fn cards(plan: &Plan) -> Vec<(CardKind, String)> {
    let card = |c: &Shown| match &c.body {
        Body::Card { what, name, .. } => (*what, name.clone()),
        _ => unreachable!(),
    };
    plan.cards.iter().map(card).collect()
}

#[test]
fn steps_stand_under_each_other_and_move_together() {
    let mut t = table();
    let all = t.steps(
        None,
        &[("I", 0), ("Arrive", 1), ("Fight", 2), ("II", 0), ("III", 0)],
    );
    assert_eq!(t.list(), ["I", "-Arrive", "--Fight", "II", "III"]);
    // After a step means after what stands under it too.
    t.steps(Some(&all[0]), &[("Between", 0), ("Inside", 1)]);
    assert_eq!(
        t.list(),
        ["I", "-Arrive", "--Fight", "Between", "-Inside", "II", "III"]
    );
    let campaign = t.campaign.clone();
    t.s.pc.move_step(&campaign, &all[0], Some(&all[4])).unwrap();
    assert_eq!(
        t.list(),
        ["Between", "-Inside", "II", "III", "I", "-Arrive", "--Fight"]
    );
    t.s.pc.move_step(&campaign, &all[0], None).unwrap();
    assert_eq!(t.list()[..3], ["I", "-Arrive", "--Fight"]);
    assert!(t.s.pc.move_step(&campaign, &all[0], Some(&all[1])).is_err());
    // Out by one, with the one under it, and in again.
    t.s.pc.set_step_level(&campaign, &all[1], 0).unwrap();
    assert_eq!(t.list()[..3], ["I", "Arrive", "-Fight"]);
    t.s.pc.set_step_level(&campaign, &all[1], 1).unwrap();
    assert_eq!(t.list()[..3], ["I", "-Arrive", "--Fight"]);
    // The first one has nothing to stand under, and none stands too deep.
    t.s.pc.set_step_level(&campaign, &all[0], 2).unwrap();
    t.s.pc.set_step_level(&campaign, &all[1], 9).unwrap();
    assert_eq!(t.list()[..3], ["I", "-Arrive", "--Fight"]);

    let gone = t.s.pc.delete_step(&campaign, &all[0]).unwrap();
    assert_eq!(gone, all[..3]);
    assert_eq!(t.list(), ["Between", "-Inside", "II", "III"]);
    for id in &gone {
        t.s.pc.restore_from_trash(id).unwrap();
    }
    assert_eq!(t.list()[..3], ["I", "-Arrive", "--Fight"]);
}

#[test]
fn a_step_whose_part_is_gone_stands_one_level_higher() {
    let mut t = table();
    let all = t.steps(None, &[("I", 0), ("Arrive", 1), ("Fight", 2)]);
    t.s.pc.delete(&all[1]).unwrap();
    assert_eq!(t.list(), ["I", "-Fight"]);
}

#[test]
fn a_new_name_is_only_a_card_and_changes_nothing_else() {
    let mut t = table();
    let step = t.steps(None, &[("The dark lighthouse", 0)]).remove(0);
    let town = t.s.pc.add_record(&t.world, "Akçakale").unwrap();
    let settlement = template_id(&t.world, "settlement");
    let mut body = t.s.pc.get(&town).unwrap().body;
    if let Body::Record { template, .. } = &mut body {
        *template = Some(settlement);
    }
    t.s.pc.put(&town, &body).unwrap();
    let count = |t: &Table| t.s.pc.all("record").unwrap().len();
    let before = (count(&t), t.s.pc.proposals(&t.campaign).unwrap().len());

    let named = |name: &str| NewCard::Named(CardKind::Person, name.into());
    let kerem = t.card(Some(&step), named(" Old Kerem "));
    let known = t.card(Some(&step), NewCard::Record(town.clone()));
    assert_eq!(t.card(Some(&step), NewCard::Record(town.clone())), known);
    assert_ne!(t.card(None, NewCard::Record(town.clone())), known);
    assert_eq!(
        cards(&t.plan()),
        [
            (CardKind::Person, "Old Kerem".into()),
            (CardKind::Place, "Akçakale".into()),
            (CardKind::Place, "Akçakale".into()),
        ]
    );
    let after = (count(&t), t.s.pc.proposals(&t.campaign).unwrap().len());
    assert_eq!(before, after);
    let page = |scope| {
        let view = t.s.pc.view(scope, Viewer::Owner).unwrap();
        view.page(&town).unwrap()
    };
    assert!(page(Scope::Campaign(&t.campaign)).links.is_empty());
    assert!(page(Scope::World(&t.world)).links.is_empty());

    let campaign = t.campaign.clone();
    let mut change = |to| t.s.pc.change_card(&campaign, &kerem, to);
    change(CardChange::About("Half blind".into())).unwrap();
    change(CardChange::Kind(CardKind::Other)).unwrap();
    assert!(change(CardChange::Name(" ".into())).is_err());
    change(CardChange::Record(town)).unwrap();
    change(CardChange::Step(None)).unwrap();
    let Body::Card {
        name,
        about,
        step,
        record,
        ..
    } = t.s.pc.get(&kerem).unwrap().body
    else {
        unreachable!()
    };
    assert_eq!((name.as_str(), about.as_str()), ("Akçakale", "Half blind"));
    assert!(step.is_none() && record.is_some());
}

#[test]
fn what_a_record_is_follows_from_its_categories() {
    let mut t = table();
    let someone = t.s.pc.add_record(&t.world, "Mira").unwrap();
    let kind = |t: &Table| {
        let view = t.s.pc.view(Scope::Campaign(&t.campaign), Viewer::Owner);
        view.unwrap().card_kind(&someone).unwrap()
    };
    assert_eq!(kind(&t), CardKind::Other);
    let biographies = category_id(&t.world, "characters/biographies");
    t.s.pc.set_category(&someone, &biographies, true).unwrap();
    assert_eq!(kind(&t), CardKind::Person);
}

#[test]
fn what_happened_is_kept_in_order_with_its_step() {
    let mut t = table();
    let step = t.steps(None, &[("The dark lighthouse", 0)]).remove(0);
    let (campaign, session) = (t.campaign.clone(), t.session.clone());
    let mut add = |step: Option<&str>, text| {
        let pc = &mut t.s.pc;
        pc.add_happening(&campaign, &session, step, text)
    };
    let first = add(Some(&step), "They arrived").unwrap();
    // In the same moment.
    add(None, "They slept").unwrap();
    assert!(add(None, "  ").is_err());
    t.s.pc
        .change_happening(&campaign, &first, "They came by ship")
        .unwrap();
    let told = |plan: Plan| -> Vec<(String, bool)> {
        let line = |h: Shown| match h.body {
            Body::Happening { text, step, .. } => (text, step.is_some()),
            _ => unreachable!(),
        };
        plan.happenings.into_iter().map(line).collect()
    };
    let wanted = [
        ("They came by ship".to_string(), true),
        ("They slept".into(), false),
    ];
    assert_eq!(told(t.plan()), wanted);
    // What happened stays when its step is deleted.
    t.s.pc.delete_step(&campaign, &step).unwrap();
    assert_eq!(told(t.plan()), wanted);
}

#[test]
fn a_plan_belongs_to_its_session() {
    let mut t = table();
    let step = t.steps(None, &[("The dark lighthouse", 0)]).remove(0);
    t.card(Some(&step), NewCard::Named(CardKind::Item, "Oil".into()));
    let campaign = t.campaign.clone();
    let other = t.s.pc.create_session(&campaign, "The next one").unwrap();
    let inn = t.s.pc.add_record(&t.world, "Grey Inn").unwrap();
    let pc = &mut t.s.pc;
    let new = [("A step".to_string(), 0)];
    assert!(pc.add_steps(&campaign, &inn, None, &new).is_err());
    assert!(pc.add_steps(&campaign, &other, Some(&step), &new).is_err());
    assert!(
        pc.add_happening(&campaign, &other, Some(&step), "Hm")
            .is_err()
    );
    let oil = NewCard::Named(CardKind::Item, "Oil".into());
    assert!(pc.add_card(&campaign, &other, Some(&step), oil).is_err());
    let elsewhere = pc
        .create_campaign(&t.world, "Another", CampaignMode::SeparateCopy)
        .unwrap();
    let name = StepChange::Name("Mine".into());
    assert!(pc.change_step(&elsewhere, &step, name).is_err());

    // It goes to the trash with its session, and comes back with it.
    pc.delete(&t.session).unwrap();
    assert!(t.plan().steps.is_empty() && t.plan().cards.is_empty());
    t.s.pc.restore_from_trash(&t.session).unwrap();
    assert_eq!((t.plan().steps.len(), t.plan().cards.len()), (1, 1));
}

#[test]
fn players_see_nothing_of_a_plan() {
    let mut t = table();
    let step = t.steps(None, &[("The dark lighthouse", 0)]).remove(0);
    let kerem = NewCard::Named(CardKind::Person, "Old Kerem".into());
    t.card(Some(&step), kerem);
    let campaign = t.campaign.clone();
    t.s.pc
        .add_happening(&campaign, &t.session, None, "They slept")
        .unwrap();
    let view = t.s.pc.view(Scope::Campaign(&campaign), Viewer::Player);
    let plan = view.unwrap().plan(&t.session).unwrap();
    assert!(plan.steps.is_empty() && plan.cards.is_empty() && plan.happenings.is_empty());
    for word in ["lighthouse", "Kerem", "slept"] {
        let found = t.s.pc.search(&campaign, Viewer::Player, word, 10).unwrap();
        assert!(found.is_empty(), "{word}");
    }
}

#[test]
fn a_plan_is_synchronized_found_and_written_out() {
    let mut t = table();
    let all = t.steps(None, &[("The dark lighthouse", 0), ("Up the stairs", 1)]);
    let campaign = t.campaign.clone();
    let town = t.s.pc.add_record(&t.world, "Akçakale").unwrap();
    let text = format!("Lead them to [Akçakale](record:{town}).");
    t.s.pc
        .change_step(&campaign, &all[0], StepChange::Text(text))
        .unwrap();
    let progress = StepChange::Progress(Progress::Happened);
    t.s.pc.change_step(&campaign, &all[1], progress).unwrap();
    let kerem = NewCard::Named(CardKind::Person, "Old Kerem".into());
    t.card(Some(&all[1]), kerem);
    t.s.pc
        .add_happening(&campaign, &t.session, Some(&all[1]), "They drank wine")
        .unwrap();
    t.s.sync_both();
    assert_eq!(plan(&t.s.mac, &campaign, &t.session), t.plan());

    for (word, step) in [("lighthouse", 0), ("Kerem", 1), ("wine", 1)] {
        for place in [&campaign, &t.world] {
            let found = t.s.pc.search(place, Viewer::Owner, word, 10).unwrap();
            let found: Vec<_> = found.iter().map(|m| (m.kind, m.id.clone())).collect();
            assert_eq!(found, [(MatchKind::Step, all[step].clone())], "{word}");
        }
    }
    // The text follows the name of the record.
    let mut body = t.s.pc.get(&town).unwrap().body;
    if let Body::Record { name, .. } = &mut body {
        *name = "Whitecastle".into();
    }
    t.s.pc.put(&town, &body).unwrap();
    assert!(matches!(&t.plan().steps[0].body, Body::Step { text, .. }
        if text.contains("[Whitecastle]")));

    let out = t.s.dir.path().join("files");
    t.s.pc.export(&out).unwrap();
    let mut pages = String::new();
    let mut open = vec![out];
    while let Some(path) = open.pop() {
        if path.is_dir() {
            open.extend(std::fs::read_dir(path).unwrap().map(|e| e.unwrap().path()));
        } else if path.extension().is_some_and(|e| e == "md") {
            pages += &std::fs::read_to_string(path).unwrap();
        }
    }
    for line in [
        "- The dark lighthouse (planned)",
        "  - Up the stairs\n    - Old Kerem\n",
        "## What happened\n\n- They drank wine",
    ] {
        assert!(pages.contains(line), "{line}");
    }
}

#[test]
fn a_step_links_to_records_by_its_name() {
    let mut t = table();
    let inn = t.s.pc.add_record(&t.world, "Grey Inn").unwrap();
    let tower = t.s.pc.add_record(&t.world, "Old Tower").unwrap();
    let name = format!("From the [Grey Inn](record:{inn}) to [it](record:{tower}#written)");
    let step = t.steps(None, &[(&name, 0)]).remove(0);
    assert_eq!(t.list(), [name]);

    // The link shows the name of now, and keeps words of its own.
    let to = StepChange::Text("Bring the oil.".into());
    t.s.pc.change_step(&t.campaign, &step, to).unwrap();
    let mut body = t.s.pc.get(&inn).unwrap().body;
    if let Body::Record { name, .. } = &mut body {
        *name = "Red [Inn]".into();
    }
    t.s.pc.put(&inn, &body).unwrap();
    assert_eq!(in_words(&t.list()[0]), "From the Red [Inn] to it");

    // Search shows the words, and the links stay when words are replaced.
    let found = t.s.pc.search(&t.campaign, Viewer::Owner, "oil", 50);
    let found = found.unwrap();
    assert!(found.iter().any(|f| f.name == "From the Red [Inn] to it"));
    let find = |t: &Table, words: &str| {
        let wanted = Wanted {
            words: words.into(),
            whole: true,
            any_case: true,
        };
        let found = t.s.pc.find_words(&t.campaign, &wanted).unwrap().0;
        let found: Vec<_> = found.into_iter().filter(|p| p.kind == "step").collect();
        (wanted, found)
    };
    assert!(find(&t, "inn").1.is_empty() && find(&t, "record").1.is_empty());
    let (wanted, found) = find(&t, "to");
    let [one] = &found[..] else {
        panic!("{found:?}")
    };
    assert_eq!(
        (one.before.as_str(), one.after.as_str()),
        ("From the Red [Inn] ", " it")
    );
    assert_eq!(one.title, "From the Red [Inn] to it");
    let chosen = Chosen {
        item: one.item.clone(),
        seen: one.seen.clone(),
        numbers: vec![0],
    };
    t.s.pc.replace_words(&wanted, "*up* to", &[chosen]).unwrap();
    assert_eq!(in_words(&t.list()[0]), "From the Red [Inn] *up* to it");

    // Two pages that become one take the link along.
    t.s.pc.join(&t.world, &tower, &inn).unwrap();
    assert_eq!(t.list()[0].matches(&tower).count(), 2);
    assert_eq!(in_words(&t.list()[0]), "From the Old Tower *up* to it");
}
