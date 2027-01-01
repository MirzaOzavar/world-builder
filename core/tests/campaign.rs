//! Campaigns on their world: the three modes, differences, and approval.

mod common;
use common::*;
use world_builder_core::*;

struct Sample {
    s: Setup,
    world: Id,
    king: Id,
    town: Id,
    fate: Id,
    /// Keeps differences; the one that changes things.
    main: Id,
    /// Keeps differences and has not touched anything.
    second: Id,
    direct: Id,
    copy: Id,
}

fn sample() -> Sample {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let king = s.pc.add_record(&world, "Orhun").unwrap();
    let town = s.pc.add_record(&world, "Akçakale").unwrap();
    let text = format!("Alive in [Akçakale](record:{town}).");
    let fate = s.pc.add_section(&king, "Fate", &text).unwrap();
    s.pc.open_up(&fate).unwrap();
    let mut campaign = |name, mode| s.pc.create_campaign(&world, name, mode).unwrap();
    let main = campaign("Main", CampaignMode::KeepDifferences);
    let second = campaign("Second", CampaignMode::KeepDifferences);
    let direct = campaign("Direct", CampaignMode::ChangeWorld);
    let copy = campaign("Copy", CampaignMode::SeparateCopy);
    Sample {
        s,
        world,
        king,
        town,
        fate,
        main,
        second,
        direct,
        copy,
    }
}

impl Sample {
    fn see(&self, scope: Scope, viewer: Viewer, id: &str) -> Option<Shown> {
        let view = self.s.pc.view(scope, viewer).unwrap();
        view.item(id).unwrap()
    }
    fn text_in(&self, campaign: &str, id: &str) -> String {
        let shown = self.see(Scope::Campaign(campaign), Viewer::Owner, id);
        text_of(&shown.unwrap().body).into()
    }
    fn world_text(&self, id: &str) -> String {
        let shown = self.see(Scope::World(&self.world), Viewer::Owner, id);
        text_of(&shown.unwrap().body).into()
    }
    fn change(&mut self, campaign: &str, id: &str, with: impl FnOnce(&mut Body)) -> Result<()> {
        let scope = Scope::Campaign(campaign);
        let seen = self.s.pc.view(scope, Viewer::Owner)?.item(id)?;
        let seen = seen.ok_or(Error::NotFound(id.into()))?.body;
        let mut new = seen.clone();
        with(&mut new);
        self.s.pc.edit(scope, id, &seen, &new)
    }
    fn write(&mut self, campaign: &str, id: &str, text: &str) {
        self.change(campaign, id, |b| *b = with_text(b.clone(), text))
            .unwrap();
    }
    fn new_record(&mut self, campaign: &str, name: &str) -> Id {
        let body = record(&self.world, name);
        self.s
            .pc
            .create(Scope::Campaign(campaign), body, false)
            .unwrap()
    }
    fn proposals(&self, campaign: &str) -> Vec<Proposal> {
        self.s.pc.proposals(campaign).unwrap()
    }
    fn sees(&self, campaign: &str, id: &str) -> bool {
        self.see(Scope::Campaign(campaign), Viewer::Owner, id)
            .is_some()
    }
    fn link(&self, from: &str, to: &str) -> Body {
        Body::Link {
            from: from.into(),
            to: to.into(),
            relation: relation_id(&self.world, "lives_in"),
            note: String::new(),
            period: Period::default(),
            visibility: Visibility::Private,
            truth: Truth::True,
            home: Home::World,
        }
    }
}

fn set_visibility(body: &mut Body, to: Visibility) {
    match body {
        Body::Section { visibility, .. } => *visibility = to,
        other => panic!("{other:?}"),
    }
}

#[test]
fn a_campaign_has_its_own_lines_in_the_network() {
    let mut x = sample();
    let of_world = x.s.pc.add(x.link(&x.king, &x.town)).unwrap();
    let guest = x.new_record(&x.main.clone(), "Yelda");
    let body = x.link(&guest, &x.town);
    let main = Scope::Campaign(&x.main);
    let own = x.s.pc.create(main, body, false).unwrap();
    let lines = |scope| {
        let view = x.s.pc.view(scope, Viewer::Owner).unwrap();
        let ties = view.network().unwrap().into_iter();
        ties.map(|t| t.link.id).collect::<Vec<_>>()
    };
    let mut both = vec![of_world.clone(), own];
    both.sort();
    assert_eq!(lines(main), both);
    assert_eq!(lines(Scope::Campaign(&x.second)), [of_world]);
}

// ---- keeping differences -------------------------------------------------------

#[test]
fn a_difference_stays_in_its_campaign() {
    let mut x = sample();
    let (main, fate) = (x.main.clone(), x.fate.clone());
    x.write(&main, &fate, "Dead.");
    assert_eq!(x.text_in(&main, &fate), "Dead.");
    for other in [&x.second, &x.direct] {
        assert!(x.text_in(other, &fate).starts_with("Alive"));
    }
    assert!(x.world_text(&fate).starts_with("Alive"));
    let shown = x.see(Scope::Campaign(&main), Viewer::Owner, &fate);
    assert_eq!(shown.unwrap().mark, Mark::Differs);
    // Search finds each side's own words.
    let found = |scope, q| {
        let view = x.s.pc.view(scope, Viewer::Owner).unwrap();
        view.search(q, 10).unwrap().len()
    };
    assert_eq!(found(Scope::Campaign(&main), "dead"), 1);
    assert_eq!(found(Scope::Campaign(&main), "alive"), 0);
    assert_eq!(found(Scope::World(&x.world), "dead"), 0);
    assert_eq!(found(Scope::World(&x.world), "alive"), 1);
}

#[test]
fn what_the_campaign_did_not_touch_follows_the_world() {
    let mut x = sample();
    let (main, fate) = (x.main.clone(), x.fate.clone());
    x.write(&main, &fate, "Dead.");
    let mut body = x.s.pc.get(&fate).unwrap().body;
    if let Body::Section { title, .. } = &mut body {
        *title = "Life and death".into();
    }
    x.s.pc.put(&fate, &body).unwrap();
    let shown = x.see(Scope::Campaign(&main), Viewer::Owner, &fate);
    assert!(
        matches!(&shown.unwrap().body, Body::Section { title, .. } if title == "Life and death")
    );
    // The title is not what the campaign changed, so there is no warning.
    assert!(!x.proposals(&main)[0].world_changed_since);
}

#[test]
fn a_record_can_have_another_name_and_be_missing_in_a_campaign() {
    let mut x = sample();
    let (main, king, town, fate) = (
        x.main.clone(),
        x.king.clone(),
        x.town.clone(),
        x.fate.clone(),
    );
    x.change(&main, &town, |b| {
        if let Body::Record { name, .. } = b {
            *name = "Kül Kale".into();
        }
    })
    .unwrap();
    assert!(x.text_in(&main, &fate).contains("[Kül Kale]"));
    assert!(x.world_text(&fate).contains("[Akçakale]"));

    x.s.pc.remove(Scope::Campaign(&main), &king).unwrap();
    assert!(!x.sees(&main, &king) && !x.sees(&main, &fate));
    assert!(x.sees(&x.second, &king));
    x.s.pc.follow_world(&main, &king).unwrap();
    assert!(x.sees(&main, &fate));
}

#[test]
fn going_back_to_the_worlds_text_ends_the_difference() {
    let mut x = sample();
    let (main, town) = (x.main.clone(), x.town.clone());
    let plain = x.s.pc.add_section(&town, "Trade", "Salt.").unwrap();
    x.write(&main, &plain, "Amber.");
    x.write(&main, &plain, "Salt.");
    let shown = x.see(Scope::Campaign(&main), Viewer::Owner, &plain);
    assert_eq!(shown.unwrap().mark, Mark::World);
    assert!(x.proposals(&main).is_empty());
}

#[test]
fn a_campaigns_own_words_start_private() {
    let mut x = sample();
    let (main, fate) = (x.main.clone(), x.fate.clone());
    let player = |x: &Sample, campaign: &str| {
        let shown = x.see(Scope::Campaign(campaign), Viewer::Player, &fate);
        shown.map(|s| text_of(&s.body).to_string())
    };
    assert!(player(&x, &main).is_some());
    x.write(&main, &fate, "Secretly dead.");
    assert_eq!(player(&x, &main), None);
    assert!(player(&x, &x.second).is_some());
    // An editor that was opened before goes on typing. It must not open it.
    let mut seen = x.s.pc.get(&fate).unwrap().body;
    let new = with_text(seen.clone(), "Secretly dead, they say.");
    seen = with_text(seen, "Secretly dead.");
    x.s.pc
        .edit_while_typing(Scope::Campaign(&main), &fate, &seen, &new)
        .unwrap();
    assert_eq!(player(&x, &main), None);
    x.change(&main, &fate, |b| set_visibility(b, Visibility::Open))
        .unwrap();
    assert_eq!(player(&x, &main).unwrap(), "Secretly dead, they say.");
}

#[test]
fn the_structure_of_the_world_is_not_changed_from_such_a_campaign() {
    let mut x = sample();
    let main = x.main.clone();
    let category = category_id(&x.world, "characters");
    let rename = |b: &mut Body| {
        if let Body::Category { name, .. } = b {
            *name = "People".into();
        }
    };
    assert!(x.change(&main, &category, rename).is_err());
    let own = category_id(&main, "quests_objectives");
    x.change(&main, &own, rename).unwrap();
}

// ---- approval ----------------------------------------------------------------------

#[test]
fn approval_changes_the_world_and_the_campaigns_that_follow_it() {
    let mut x = sample();
    let (main, fate) = (x.main.clone(), x.fate.clone());
    x.write(&main, &fate, "Dead.");
    let proposals = x.proposals(&main);
    assert_eq!(proposals.len(), 1);
    let p = &proposals[0];
    assert_eq!(p.about.name, "Orhun");
    assert!(!p.world_changed_since);
    let mut told = p.also_changes.clone();
    told.sort();
    let mut expected = vec![x.second.clone(), x.direct.clone()];
    expected.sort();
    assert_eq!(told, expected);

    x.s.pc.approve(&main, &proposals, &[]).unwrap();
    assert_eq!(x.world_text(&fate), "Dead.");
    for campaign in [&main, &x.second, &x.direct] {
        assert_eq!(x.text_in(campaign, &fate), "Dead.");
    }
    assert!(x.proposals(&main).is_empty());
}

#[test]
fn approval_never_opens_a_secret_to_players() {
    let mut x = sample();
    let (main, fate) = (x.main.clone(), x.fate.clone());
    x.write(&main, &fate, "Secretly dead.");
    let proposals = x.proposals(&main);
    let Proposed::Edit { before, after } = &proposals[0].change else {
        panic!()
    };
    // The screen can show what happens to an open section.
    assert_eq!(before.visibility(), Some(Visibility::Open));
    assert_eq!(after.visibility(), Some(Visibility::Private));
    x.s.pc.approve(&main, &proposals, &[]).unwrap();
    for scope in [
        Scope::World(&x.world),
        Scope::Campaign(&main),
        Scope::Campaign(&x.second),
    ] {
        assert_eq!(x.see(scope, Viewer::Player, &fate), None);
    }
}

#[test]
fn what_a_campaign_showed_its_players_stays_open_there_only() {
    let mut x = sample();
    let (main, town) = (x.main.clone(), x.town.clone());
    let plan = x.s.pc.add_section(&town, "Plan", "Attack.").unwrap();
    x.change(&main, &plan, |b| {
        *b = with_text(b.clone(), "Retreat.");
        set_visibility(b, Visibility::Open);
    })
    .unwrap();
    let proposals = x.proposals(&main);
    x.s.pc.approve(&main, &proposals, &[]).unwrap();
    assert_eq!(x.world_text(&plan), "Retreat.");
    let player = |c: &str| x.see(Scope::Campaign(c), Viewer::Player, &plan).is_some();
    assert!(player(&main));
    assert!(!player(&x.second));
    // Only who sees it is left, and that is nothing to approve.
    assert!(x.proposals(&main).is_empty());
}

#[test]
fn a_running_campaign_can_go_on_without_a_change() {
    let mut x = sample();
    let (main, second, fate) = (x.main.clone(), x.second.clone(), x.fate.clone());
    let before = x.see(Scope::Campaign(&second), Viewer::Player, &fate);
    x.write(&main, &fate, "Dead.");
    let ship = x.new_record(&main, "The Grey Heron");
    let home = x.link(&x.king, &x.town);
    let home = x.s.pc.add(home).unwrap();
    x.s.pc.remove(Scope::Campaign(&main), &home).unwrap();
    let proposals = x.proposals(&main);
    assert_eq!(proposals.len(), 3);
    x.s.pc
        .approve(&main, &proposals, std::slice::from_ref(&second))
        .unwrap();
    assert_eq!(x.world_text(&fate), "Dead.");
    // The other campaign still has the old text, no ship, and the link.
    let after = x.see(Scope::Campaign(&second), Viewer::Player, &fate);
    assert_eq!(after.unwrap().body, before.unwrap().body);
    assert!(!x.sees(&second, &ship) && x.sees(&x.direct, &ship));
    let links = |c: &str| {
        let view = x.s.pc.view(Scope::Campaign(c), Viewer::Owner).unwrap();
        view.links(&x.king).unwrap().len()
    };
    assert_eq!((links(&second), links(&main), links(&x.direct)), (1, 0, 0));
}

#[test]
fn a_campaign_with_its_own_text_keeps_it_and_is_warned() {
    let mut x = sample();
    let (main, second, fate) = (x.main.clone(), x.second.clone(), x.fate.clone());
    x.write(&main, &fate, "Dead.");
    x.write(&second, &fate, "Missing.");
    let proposals = x.proposals(&main);
    assert!(!proposals[0].also_changes.contains(&second));
    x.s.pc.approve(&main, &proposals, &[]).unwrap();
    assert_eq!(x.text_in(&second, &fate), "Missing.");
    // Approving this one now would overwrite the new world text.
    assert!(x.proposals(&second)[0].world_changed_since);
}

#[test]
fn approval_applies_only_what_was_shown() {
    let mut x = sample();
    let (main, fate) = (x.main.clone(), x.fate.clone());
    x.write(&main, &fate, "Dead.");
    let shown = x.proposals(&main);
    x.s.pc.set_text(&fate, "Alive but ill.").unwrap();
    assert!(x.s.pc.approve(&main, &shown, &[]).is_err());
    assert_eq!(x.world_text(&fate), "Alive but ill.");
}

#[test]
fn several_changes_are_approved_together_or_not_at_all() {
    let mut x = sample();
    let (main, fate) = (x.main.clone(), x.fate.clone());
    x.write(&main, &fate, "Dead.");
    let ship = x.new_record(&main, "The Grey Heron");
    let shown = x.proposals(&main);
    assert_eq!(shown.len(), 2);
    x.s.pc.delete(&ship).unwrap();
    assert!(x.s.pc.approve(&main, &shown, &[]).is_err());
    assert!(x.world_text(&fate).starts_with("Alive"));
    x.s.pc.restore_from_trash(&ship).unwrap();
    x.s.pc.approve(&main, &shown, &[]).unwrap();
    assert_eq!(x.world_text(&fate), "Dead.");
    let shown = x.see(Scope::World(&x.world), Viewer::Owner, &ship).unwrap();
    // It is the world's now, and its source is still known.
    assert_eq!(shown.mark, Mark::From(main));
}

#[test]
fn a_new_record_is_approved_with_its_parts_and_before_its_links() {
    let mut x = sample();
    let main = x.main.clone();
    let scope = Scope::Campaign(&main);
    let ship = x.new_record(&main, "The Grey Heron");
    let hull = section(&ship, "Hull", "Oak.");
    let hull = x.s.pc.create(scope, hull, false).unwrap();
    let secret = section(&ship, "For the session", "It leaks.");
    let secret = x.s.pc.create(scope, secret, true).unwrap();
    let link = x.link(&ship, &x.town);
    let link = x.s.pc.create(scope, link, false).unwrap();

    let shown = x.proposals(&main);
    assert_eq!(shown.len(), 2);
    let of = |id: &Id| shown.iter().find(|p| p.item == *id).unwrap().clone();
    assert!(
        matches!(&of(&ship).change, Proposed::New { parts, .. } if parts == std::slice::from_ref(&hull))
    );
    assert!(x.s.pc.approve(&main, &[of(&link)], &[]).is_err());
    x.s.pc.approve(&main, &[of(&link), of(&ship)], &[]).unwrap();
    for id in [&ship, &hull, &link] {
        assert!(x.sees(&x.second, id));
    }
    // What was only for the campaign stays there.
    assert!(x.sees(&main, &secret) && !x.sees(&x.second, &secret));
    let world = x.see(Scope::World(&x.world), Viewer::Owner, &secret);
    assert_eq!(world, None);
    // An edit now is a difference again.
    x.write(&main, &hull, "Pine.");
    assert_eq!(x.world_text(&hull), "Oak.");
}

#[test]
fn a_campaign_can_add_to_a_record_of_the_world() {
    let mut x = sample();
    let main = x.main.clone();
    let rumor = section(&x.king, "Rumor", "He has a twin.");
    let rumor = x.s.pc.create(Scope::Campaign(&main), rumor, false).unwrap();
    assert!(!x.sees(&x.second, &rumor));
    let world = x.see(Scope::World(&x.world), Viewer::Owner, &rumor);
    assert_eq!(world.unwrap().mark, Mark::NotYetCanon(main.clone()));
    let shown = x.proposals(&main);
    assert_eq!(shown[0].about.name, "Orhun");
    x.s.pc.approve(&main, &shown, &[]).unwrap();
    assert!(x.sees(&x.second, &rumor));
}

#[test]
fn removing_a_record_from_the_world_needs_every_campaigns_agreement() {
    let mut x = sample();
    let (main, king) = (x.main.clone(), x.king.clone());
    x.write(&main, &x.fate.clone(), "Dead.");
    x.s.pc.remove(Scope::Campaign(&main), &king).unwrap();
    // The change of a section of the removed record is not asked separately.
    let shown = x.proposals(&main);
    assert_eq!(shown.len(), 1);
    let keep = std::slice::from_ref(&x.second);
    assert!(x.s.pc.approve(&main, &shown, keep).is_err());
    x.s.pc.approve(&main, &shown, &[]).unwrap();
    assert!(!x.sees(&x.second, &king));
    assert!(x.s.pc.trash().unwrap().iter().any(|i| i.id == king));
}

// ---- the other two modes --------------------------------------------------------------

#[test]
fn a_direct_campaign_changes_the_world_at_once() {
    let mut x = sample();
    let (direct, fate) = (x.direct.clone(), x.fate.clone());
    x.write(&direct, &fate, "Crowned again.");
    assert_eq!(x.world_text(&fate), "Crowned again.");
    assert_eq!(x.text_in(&x.main, &fate), "Crowned again.");
    let ship = x.new_record(&direct, "The Grey Heron");
    let shown = x.see(Scope::World(&x.world), Viewer::Owner, &ship);
    assert_eq!(shown.unwrap().mark, Mark::From(direct.clone()));
    assert!(x.proposals(&direct).is_empty());
}

#[test]
fn a_separate_copy_and_the_world_do_not_touch_each_other() {
    let mut x = sample();
    let copy = x.copy.clone();
    let view = x.s.pc.view(Scope::Campaign(&copy), Viewer::Owner).unwrap();
    let records = view.records().unwrap();
    assert_eq!(records.len(), 2);
    let copied = |of: &Id| {
        let found = records
            .iter()
            .find(|r| matches!(&r.body, Body::Record { copy_of: Some(o), .. } if o == of));
        found.unwrap().id.clone()
    };
    let (king, town) = (copied(&x.king), copied(&x.town));
    let fate = view.page(&king).unwrap().sections[0].id.clone();
    // Mentions lead to the copy, not back into the world.
    assert_eq!(view.page(&town).unwrap().mentioned_in[0].id, king);
    drop(view);

    x.write(&copy, &fate, "Exiled.");
    assert!(x.world_text(&x.fate).starts_with("Alive"));
    let original = x.fate.clone();
    x.s.pc.set_text(&original, "Dead.").unwrap();
    assert_eq!(x.text_in(&copy, &fate), "Exiled.");
    assert!(x.change(&copy, &original, |_| {}).is_err());
    x.new_record(&copy, "The Grey Heron");
    let world = x.s.pc.view(Scope::World(&x.world), Viewer::Owner).unwrap();
    assert_eq!(world.records().unwrap().len(), 2);
    drop(world);
    assert!(x.proposals(&copy).is_empty());
}

#[test]
fn a_separate_copy_has_everything_of_the_world() {
    let mut x = sample();
    let map = x.s.pc.add_map(&x.town, "Harbour", b"picture").unwrap();
    let pin = Body::Pin {
        map,
        record: Some(x.king.clone()),
        title: "Seen here".into(),
        note: String::new(),
        x: 5,
        y: 6,
        icon: String::new(),
        color: String::new(),
        from_zoom: 0,
        size: 100,
        style: None,
        lettering: None,
        visibility: Visibility::Open,
        home: Home::World,
    };
    x.s.pc.add(pin).unwrap();
    let link = x.link(&x.king, &x.town);
    x.s.pc.add(link).unwrap();
    let characters = category_id(&x.world, "characters");
    x.s.pc.set_category(&x.king, &characters, true).unwrap();
    let main = x.main.clone();
    x.new_record(&main, "Not part of the world yet");
    let copy =
        x.s.pc
            .create_campaign(&x.world, "Late copy", CampaignMode::SeparateCopy)
            .unwrap();
    let count = |scope: Scope| {
        let view = x.s.pc.view(scope, Viewer::Owner).unwrap();
        let mut counts = vec![view.records_in(&characters, false).unwrap().len()];
        for record in view.records().unwrap() {
            let page = view.page(&record.id).unwrap();
            counts.push(page.sections.len() * 100 + page.links.len() * 10 + page.maps.len());
            for map in &page.maps {
                counts.push(view.parts("pin", &map.id).unwrap().len());
            }
        }
        counts
    };
    assert_eq!(count(Scope::Campaign(&copy)), [1, 11, 1, 110]);
}

// ---- categories, roles, sessions ----------------------------------------------------

#[test]
fn a_campaigns_character_appears_in_the_world_with_its_role() {
    let mut x = sample();
    let main = x.main.clone();
    let npcs = category_id(&main, "characters_npcs");
    let side = Body::Category {
        world: x.world.clone(),
        campaign: Some(main.clone()),
        parent: Some(npcs),
        name: "Side Characters".into(),
        key: None,
        position: 0,
        hidden: false,
        maps_to: None,
    };
    let side = x.s.pc.add(side).unwrap();
    let smith = x.new_record(&main, "Ferhat");
    let king = x.king.clone();
    for r in [&smith, &king] {
        x.s.pc.set_category(r, &side, true).unwrap();
    }
    let characters = category_id(&x.world, "characters");
    let view = x.s.pc.view(Scope::World(&x.world), Viewer::Owner).unwrap();
    // The king is the world's own, so the campaign does not place him.
    let listed = view.records_in(&characters, false).unwrap();
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].id, smith);
    assert_eq!(listed[0].mark, Mark::NotYetCanon(main.clone()));
    assert_eq!(
        view.categories_of(&smith).unwrap(),
        std::slice::from_ref(&characters)
    );
    for r in [&smith, &king] {
        let labels = view.campaign_labels(r).unwrap();
        assert_eq!(labels[0].campaign_name, "Main");
        assert_eq!(
            labels[0].categories,
            ["Characters & NPCs", "Side Characters"]
        );
    }
    drop(view);

    // Approved, it stays there whatever the campaign does later.
    let shown = x.proposals(&main);
    x.s.pc.approve(&main, &shown, &[]).unwrap();
    x.s.pc.set_category(&smith, &side, false).unwrap();
    let view = x.s.pc.view(Scope::World(&x.world), Viewer::Owner).unwrap();
    assert_eq!(view.records_in(&characters, false).unwrap().len(), 1);
    assert!(view.campaign_labels(&smith).unwrap().is_empty());
}

#[test]
fn a_category_chosen_in_the_world_comes_before_the_campaigns() {
    let mut x = sample();
    let main = x.main.clone();
    let smith = x.new_record(&main, "Ferhat");
    let npcs = category_id(&main, "characters_npcs");
    x.s.pc.set_category(&smith, &npcs, true).unwrap();
    let history = category_id(&x.world, "history_chronology");
    x.s.pc.set_category(&smith, &history, true).unwrap();
    let view = x.s.pc.view(Scope::World(&x.world), Viewer::Owner).unwrap();
    assert_eq!(view.categories_of(&smith).unwrap(), [history]);
}

#[test]
fn a_session_page_shows_its_cast_and_stays_in_the_campaign() {
    let mut x = sample();
    let main = x.main.clone();
    let scope = Scope::Campaign(&main);
    let first = x.s.pc.create_session(&main, "The harbour").unwrap();
    let second = x.s.pc.create_session(&main, "The storm").unwrap();
    let elsewhere = x.s.pc.create_session(&x.second, "Another table").unwrap();
    let plan = section(&second, "Preparation", "Ask for a storm roll.");
    x.s.pc.create(scope, plan, false).unwrap();
    let link = x.link(&x.king, &second);
    x.s.pc.create(scope, link, false).unwrap();

    let view = x.s.pc.view(scope, Viewer::Owner).unwrap();
    let number = |id: &Id| {
        let page = view.session_page(id).unwrap();
        match page.session.session.unwrap().body {
            Body::Session { number, .. } => number,
            _ => 0,
        }
    };
    assert_eq!((number(&first), number(&second)), (1, 2));
    let page = view.session_page(&second).unwrap();
    assert_eq!(page.session.sections.len(), 1);
    assert_eq!(page.beside[0].record.id, x.king);
    let sessions = category_id(&main, "campaign_chronicle/sessions");
    assert_eq!(view.records_in(&sessions, false).unwrap().len(), 2);
    // Plans are neither shown in the world nor proposed to it.
    assert!(x.proposals(&main).is_empty());
    let world = x.s.pc.view(Scope::World(&x.world), Viewer::Owner).unwrap();
    assert_eq!(world.records().unwrap().len(), 2);
    let other = x.s.pc.view(Scope::Campaign(&x.second), Viewer::Owner);
    let other = other.unwrap();
    assert!(other.session_page(&elsewhere).is_ok());
    assert!(other.item(&second).unwrap().is_none());
}

#[test]
fn a_session_has_the_stops_of_the_party_in_order() {
    let mut x = sample();
    let (main, world) = (x.main.clone(), x.world.clone());
    let scope = Scope::Campaign(&main);
    let pc = &mut x.s.pc;
    let harbour = pc.add_record(&world, "Harbour").unwrap();
    let hollow = pc.create(scope, record(&world, "Hollow"), true).unwrap();
    let session = pc.create_session(&main, "The harbour").unwrap();
    // The party comes back to where it began.
    let stops = [&harbour, &hollow, &harbour].map(|to| pc.add_stop(&main, &session, to).unwrap());
    let way = |store: &Store| {
        let view = store.view(scope, Viewer::Owner).unwrap();
        let page = view.page(&session).unwrap();
        let way: Vec<_> = page.stops.into_iter().map(|s| s.place.name).collect();
        way.join(", ")
    };
    assert_eq!(way(pc), "Harbour, Hollow, Harbour");
    pc.arrange(scope, &stops[2], None).unwrap();
    assert_eq!(way(pc), "Harbour, Harbour, Hollow");
    pc.remove(scope, &stops[2]).unwrap();
    assert_eq!(way(pc), "Harbour, Hollow");
    pc.bring_back(scope, &stops[2]).unwrap();
    assert_eq!(way(pc), "Harbour, Harbour, Hollow");
    // It leads to a place while that is there.
    pc.delete(&harbour).unwrap();
    assert_eq!(way(pc), "Hollow");
    pc.restore_from_trash(&harbour).unwrap();
    assert_eq!(way(pc), "Harbour, Harbour, Hollow");

    // Only a session has stops, and only at places that the campaign knows.
    assert!(pc.add_stop(&main, &harbour, &hollow).is_err());
    let other = pc.create_session(&x.second, "Another table").unwrap();
    assert!(pc.add_stop(&main, &other, &harbour).is_err());
    assert!(pc.add_stop(&x.second, &other, &hollow).is_err());

    // It is the campaign's own, and players do not see it.
    assert!(
        pc.proposals(&main)
            .unwrap()
            .iter()
            .all(|p| !stops.contains(&p.item))
    );
    let players = pc.view(scope, Viewer::Player).unwrap();
    assert!(stops.iter().all(|s| players.item(s).unwrap().is_none()));
    x.s.pc.sync(&x.s.cloud).unwrap();
    x.s.mac.sync(&x.s.cloud).unwrap();
    assert_eq!(way(&x.s.mac), "Harbour, Harbour, Hollow");
}

#[test]
fn a_campaign_knows_what_its_players_learned_and_when() {
    let mut x = sample();
    let (main, second) = (x.main.clone(), x.second.clone());
    let scope = Scope::Campaign(&main);
    let pc = &mut x.s.pc;
    let truth = pc.add_section(&x.king, "The truth", "He is dead.").unwrap();
    let clue = pc
        .create(scope, section(&x.king, "The ring", "It is a copy."), true)
        .unwrap();
    let session = pc.create_session(&main, "The feast").unwrap();
    let list = |store: &Store, campaign: &Id| -> Vec<(String, Option<Id>)> {
        let view = store
            .view(Scope::Campaign(campaign), Viewer::Owner)
            .unwrap();
        let secrets = view.secrets().unwrap().into_iter();
        let title = |s: &Secret| match &s.section.body {
            Body::Section { title, .. } => title.clone(),
            _ => String::new(),
        };
        secrets.map(|s| (title(&s), s.learned_in)).collect()
    };
    let pair = |title: &str, learned: Option<&Id>| (title.to_string(), learned.cloned());
    pc.set_secret(&main, &truth, Audience::Nobody, None)
        .unwrap();
    pc.set_secret(&main, &clue, Audience::Nobody, None).unwrap();
    pc.set_secret(&main, &truth, Audience::Everyone, Some(&session))
        .unwrap();
    let expected = [pair("The truth", Some(&session)), pair("The ring", None)];
    assert_eq!(list(pc, &main), expected);
    let page = pc
        .view(scope, Viewer::Owner)
        .unwrap()
        .page(&session)
        .unwrap();
    assert_eq!(page.learned.len(), 1);
    assert_eq!(page.learned[0].record.id, x.king);

    // Each campaign has its own players, and nobody else hears of it.
    pc.set_secret(&second, &truth, Audience::Nobody, None)
        .unwrap();
    assert_eq!(list(pc, &second), [pair("The truth", None)]);
    assert!(
        pc.set_secret(&second, &clue, Audience::Nobody, None)
            .is_err()
    );
    assert!(
        pc.set_secret(&second, &truth, Audience::Everyone, Some(&session))
            .is_err()
    );
    assert!(
        pc.set_secret(&main, &truth, Audience::Everyone, Some(&x.king))
            .is_err()
    );
    let players = pc.view(scope, Viewer::Player).unwrap();
    assert!(players.secrets().unwrap().is_empty());
    let known: Vec<_> = pc
        .proposals(&main)
        .unwrap()
        .into_iter()
        .map(|p| p.change)
        .collect();
    assert!(known.iter().all(|c| !format!("{c:?}").contains("Secret")));

    // It goes and returns with its text.
    pc.delete(&truth).unwrap();
    assert_eq!(list(pc, &main), [pair("The ring", None)]);
    pc.restore_from_trash(&truth).unwrap();
    pc.forget_secret(&main, &clue).unwrap();
    assert_eq!(list(pc, &main), expected[..1]);
    pc.set_secret(&main, &clue, Audience::Nobody, None).unwrap();
    assert_eq!(list(pc, &main), expected);
    x.s.pc.sync(&x.s.cloud).unwrap();
    x.s.mac.sync(&x.s.cloud).unwrap();
    assert_eq!(list(&x.s.mac, &main), expected);
}

#[test]
fn the_mode_of_a_campaign_cannot_be_changed() {
    let mut x = sample();
    let main = x.main.clone();
    let body = Body::Campaign {
        world: x.world.clone(),
        name: "Main".into(),
        mode: CampaignMode::ChangeWorld,
    };
    assert!(x.s.pc.put(&main, &body).is_err());
}

// ---- two computers ---------------------------------------------------------------------

#[test]
fn the_same_campaign_edited_on_both_computers_gives_one_difference() {
    let mut x = sample();
    let (main, fate) = (x.main.clone(), x.fate.clone());
    x.s.sync_both();
    x.s.pass(HOUR);
    x.write(&main, &fate, "Dead.");
    x.s.pass(MINUTE);
    std::mem::swap(&mut x.s.pc, &mut x.s.mac);
    x.write(&main, &fate, "Dead, buried in the hills.");
    std::mem::swap(&mut x.s.pc, &mut x.s.mac);
    done(x.s.pc.sync(&x.s.cloud));
    let q = asked(x.s.mac.sync(&x.s.cloud));
    assert_eq!(q.changed_on_both.len(), 1);
    done(x.s.mac.answer(&x.s.cloud, &q, Choice::Merge));
    x.s.sync_both();
    assert_eq!(x.proposals(&main).len(), 1);
    assert_eq!(x.text_in(&main, &fate), "Dead, buried in the hills.");
}

#[test]
fn approving_here_while_the_world_is_edited_there_is_a_conflict() {
    let mut x = sample();
    let (main, fate) = (x.main.clone(), x.fate.clone());
    x.write(&main, &fate, "Dead.");
    x.s.sync_both();
    x.s.pass(HOUR);
    let shown = x.proposals(&main);
    x.s.pc.approve(&main, &shown, &[]).unwrap();
    x.s.mac.set_text(&fate, "Alive but ill.").unwrap();
    done(x.s.pc.sync(&x.s.cloud));
    let q = asked(x.s.mac.sync(&x.s.cloud));
    assert_eq!(q.changed_on_both, [fate]);
}

/// What a campaign arranges or takes out stays in the campaign, and what it
/// wrote comes back with what it took out.
#[test]
fn a_campaign_arranges_its_own_pages_and_brings_things_back() {
    let mut t = sample();
    let campaign = t.main.clone();
    let scope = Scope::Campaign(&campaign);
    let world = t.world.clone();
    let inn = t.s.pc.add(record(&world, "Grey Inn")).unwrap();
    let sections: Vec<Id> = ["One", "Two", "Three"]
        .into_iter()
        .map(|title| {
            let body = new_section(&inn, title, Content::Text(title.into()));
            t.s.pc.create(Scope::World(&world), body, false).unwrap()
        })
        .collect();
    let order = |t: &Sample, scope: Scope| -> Vec<Id> {
        let view = t.s.pc.view(scope, Viewer::Owner).unwrap();
        let parts = view.parts("section", &inn).unwrap();
        parts.into_iter().map(|p| p.id).collect()
    };
    t.s.pc.arrange(scope, &sections[2], None).unwrap();
    let [one, two, three] = [&sections[0], &sections[1], &sections[2]].map(Id::clone);
    assert_eq!(order(&t, scope), [three.clone(), one.clone(), two.clone()]);
    assert_eq!(order(&t, Scope::World(&world)), sections);
    // The world is arranged as before.
    let world_scope = Scope::World(&world);
    t.s.pc.arrange(world_scope, &one, Some(&two)).unwrap();
    assert_eq!(order(&t, world_scope), [two.clone(), one, three]);

    t.write(&campaign, &two, "The campaign's words");
    t.s.pc.remove(scope, &two).unwrap();
    assert!(!t.sees(&campaign, &two));
    assert_eq!(order(&t, world_scope).len(), 3);
    t.s.pc.bring_back(scope, &two).unwrap();
    let view = t.s.pc.view(scope, Viewer::Owner).unwrap();
    let Body::Section { content, .. } = view.item(&two).unwrap().unwrap().body else {
        panic!("not a section");
    };
    assert_eq!(content, Content::Text("The campaign's words".into()));
}

/// They are for any game. What earlier versions gave a campaign is still among them.
#[test]
fn a_new_campaign_has_ready_categories() {
    let t = sample();
    let view =
        t.s.pc
            .view(Scope::Campaign(&t.main), Viewer::Owner)
            .unwrap();
    let own: Vec<_> = view
        .categories()
        .unwrap()
        .into_iter()
        .filter(|row| matches!(&row.category.body, Body::Category { campaign, .. } if campaign.is_some()))
        .collect();
    assert_eq!(own.iter().filter(|row| row.depth == 0).count(), 14);
    let leads_to = |key: &str| {
        let id = category_id(&t.main, key);
        let row = own.iter().find(|row| row.category.id == id).expect(key);
        match &row.category.body {
            Body::Category { maps_to, .. } => maps_to.clone(),
            _ => unreachable!(),
        }
    };
    for (key, of_world) in [
        ("characters_npcs", Some("characters")),
        ("player_characters", Some("characters")),
        ("campaign_locations", Some("world_atlas")),
        ("factions_reputation", Some("organizations_factions")),
        ("storyline_dm_dashboard/session_overview", None),
        ("campaign_chronicle/sessions", None),
        ("handouts_player_knowledge", None),
        ("table_house_rules", None),
    ] {
        assert_eq!(leads_to(key), of_world.map(|w| category_id(&t.world, w)));
    }
}

#[test]
fn a_campaign_has_categories_of_its_own() {
    let mut t = sample();
    let campaign = t.main.clone();
    let world = t.world.clone();
    let scope = t.s.pc.scope_of(&campaign).unwrap();
    assert_eq!(scope, Scope::Campaign(&campaign));
    let own = t.s.pc.add_category(scope, None, "Rumors").unwrap();
    let below = t.s.pc.add_category(scope, Some(&own), "At sea").unwrap();
    assert!(t.sees(&campaign, &own) && t.sees(&campaign, &below));
    let of_world = t.s.pc.view(Scope::World(&world), Viewer::Owner).unwrap();
    assert!(of_world.item(&own).unwrap().is_none());
    drop(of_world);
    let atlas = category_id(&world, "world_atlas");
    assert!(t.s.pc.add_category(scope, Some(&atlas), "Harbors").is_err());
}
