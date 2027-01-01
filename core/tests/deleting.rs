//! A whole campaign or world goes to the trash, comes back as it was, and the
//! other computer follows.

mod common;
use common::*;
use world_builder_core::*;

struct Sample {
    s: Setup,
    world: Id,
    town: Id,
    about: Id,
    campaign: Id,
}

fn sample(mode: CampaignMode) -> Sample {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let town = s.pc.add_record(&world, "Akçakale").unwrap();
    let about = s.pc.add_section(&town, "Description", "Quiet.").unwrap();
    let campaign = s.pc.create_campaign(&world, "Main", mode).unwrap();
    s.sync_both();
    s.pass(HOUR);
    Sample {
        s,
        world,
        town,
        about,
        campaign,
    }
}

/// Everything that a world or campaign shows, in words that can be compared.
fn all_of(store: &Store, scope: Scope) -> Vec<String> {
    let view = store.view(scope, Viewer::Owner).unwrap();
    let mut seen = vec![];
    for (id, body, _) in store.content().unwrap() {
        // The list of campaigns is not a part of what they show.
        if matches!(body, Body::Campaign { .. }) {
            continue;
        }
        if let Some(shown) = view.item(&id).unwrap() {
            seen.push(format!("{} {:?} {:?}", shown.id, shown.body, shown.mark));
        }
    }
    seen.push(format!("{:?}", view.network().unwrap()));
    seen.push(format!("{:?}", view.categories().unwrap()));
    seen.push(format!("{:?}", view.without_category().unwrap()));
    seen.push(format!("{:?}", view.search("heron", 50).unwrap()));
    seen
}

impl Sample {
    fn link(&self, from: &str, to: &str) -> Body {
        Body::Link {
            from: from.into(),
            to: to.into(),
            relation: relation_id(&self.world, "lives_in"),
            note: String::new(),
            period: Period::default(),
            visibility: Visibility::Open,
            truth: Truth::True,
            home: Home::World,
        }
    }

    /// Writes something of every kind in the campaign. Gives a record of it.
    fn play(&mut self) -> Id {
        let (campaign, about) = (self.campaign.clone(), self.about.clone());
        // A separate copy has a town of its own.
        let view = self.s.pc.view(Scope::Campaign(&campaign), Viewer::Owner);
        let town = view.unwrap().records().unwrap().remove(0).id;
        let link = self.link("", &town);
        let pc = &mut self.s.pc;
        let scope = Scope::Campaign(&campaign);
        let guest = pc
            .create(scope, record(&self.world, "The Grey Heron"), false)
            .unwrap();
        let text = section(&guest, "Story", "A heron at the gate.");
        let text = pc.create(scope, text, false).unwrap();
        let mut link = link;
        if let Body::Link { from, .. } = &mut link {
            *from = guest.clone();
        }
        pc.create(scope, link, false).unwrap();
        let session = pc.create_session(&campaign, "First evening").unwrap();
        pc.add_stop(&campaign, &session, &guest).unwrap();
        pc.set_secret(&campaign, &text, Audience::Everyone, Some(&session))
            .unwrap();
        pc.add(Body::Note {
            world: Some(self.world.clone()),
            campaign: Some(campaign.clone()),
            text: "Ask about the gate.".into(),
        })
        .unwrap();
        pc.add(Body::Combat {
            campaign: campaign.clone(),
            name: "At the gate".into(),
            position: 0,
            round: 0,
            turn: None,
        })
        .unwrap();
        if let Some(seen) = pc.view(scope, Viewer::Owner).unwrap().item(&about).unwrap() {
            let new = with_text(seen.body.clone(), "Burnt down.");
            pc.edit(scope, &about, &seen.body, &new).unwrap();
        }
        guest
    }
}

#[test]
fn a_deleted_campaign_leaves_its_world_as_it_was_and_comes_back_whole() {
    for mode in [CampaignMode::KeepDifferences, CampaignMode::SeparateCopy] {
        let mut x = sample(mode);
        let world = x.world.clone();
        let before = all_of(&x.s.pc, Scope::World(&world));
        x.play();
        let with_it = all_of(&x.s.pc, Scope::World(&world));
        assert_eq!(with_it != before, mode == CampaignMode::KeepDifferences);
        let inside = all_of(&x.s.pc, Scope::Campaign(&x.campaign));

        x.s.pc.delete(&x.campaign).unwrap();
        assert_eq!(all_of(&x.s.pc, Scope::World(&world)), before, "{mode:?}");
        assert!(
            x.s.pc
                .view(Scope::Campaign(&x.campaign), Viewer::Owner)
                .is_err()
        );
        assert!(x.s.pc.children("campaign", &world).unwrap().is_empty());
        x.s.sync_both();
        assert_eq!(all_of(&x.s.mac, Scope::World(&world)), before, "{mode:?}");

        // The other computer may be the one that wants it back.
        x.s.mac.restore_from_trash(&x.campaign).unwrap();
        x.s.sync_both();
        for store in [&x.s.pc, &x.s.mac] {
            assert_eq!(all_of(store, Scope::Campaign(&x.campaign)), inside);
            assert_eq!(all_of(store, Scope::World(&world)), with_it);
        }
    }
}

#[test]
fn what_became_part_of_the_world_stays() {
    let mut x = sample(CampaignMode::KeepDifferences);
    let guest = x.play();
    let new = x.s.pc.proposals(&x.campaign).unwrap();
    let guest_alone: Vec<_> = new.into_iter().filter(|p| p.item == guest).collect();
    x.s.pc.approve(&x.campaign, &guest_alone, &[]).unwrap();
    let second = CampaignMode::KeepDifferences;
    let second = x.s.pc.create_campaign(&x.world, "Second", second).unwrap();
    x.s.pc.delete(&x.campaign).unwrap();
    for scope in [Scope::World(&x.world), Scope::Campaign(&second)] {
        let view = x.s.pc.view(scope, Viewer::Owner).unwrap();
        let page = view.page(&guest).unwrap();
        assert_eq!(text_of(&page.sections[0].body), "A heron at the gate.");
        // The campaign only proposed that the Heron lives there.
        assert!(page.links.is_empty());
        assert!(view.campaign_labels(&guest).unwrap().is_empty());
        // One page, by its name and its text.
        let hits = view.search("heron", 10).unwrap();
        assert_eq!((hits.len(), hits[0].parts.len()), (1, 2));
    }
    // It can still be changed, although it names the campaign as its source.
    let mut body = x.s.pc.get(&guest).unwrap().body;
    if let Body::Record { name, .. } = &mut body {
        *name = "The White Heron".into();
    }
    x.s.pc.put(&guest, &body).unwrap();

    let mut direct = sample(CampaignMode::ChangeWorld);
    let guest = direct.play();
    direct.s.pc.delete(&direct.campaign).unwrap();
    let view = direct.s.pc.view(Scope::World(&direct.world), Viewer::Owner);
    let view = view.unwrap();
    assert_eq!(view.page(&guest).unwrap().links.len(), 1);
    assert_eq!(
        text_of(&view.item(&direct.about).unwrap().unwrap().body),
        "Burnt down."
    );
}

#[test]
fn players_do_not_see_what_a_deleted_campaign_proposed() {
    let mut x = sample(CampaignMode::KeepDifferences);
    let guest = x.play();
    let story = x.s.pc.children("section", &guest).unwrap().remove(0);
    x.s.pc.open_up(&story.id).unwrap();
    let sees = |x: &Sample| {
        let view = x.s.pc.view(Scope::World(&x.world), Viewer::Player).unwrap();
        view.records().unwrap().iter().any(|r| r.id == guest)
    };
    assert!(sees(&x));
    x.s.pc.delete(&x.campaign).unwrap();
    assert!(!sees(&x));
}

/// Both work offline; one deletes the campaign. Then both computers merge.
fn merged_after(x: &mut Sample, on_the_mac: impl FnOnce(&mut Store)) -> bool {
    x.s.pc.delete(&x.campaign).unwrap();
    x.s.pass(MINUTE);
    on_the_mac(&mut x.s.mac);
    x.s.pass(MINUTE);
    done(x.s.pc.sync(&x.s.cloud));
    let q = asked(x.s.mac.sync(&x.s.cloud));
    done(x.s.mac.answer(&x.s.cloud, &q, Choice::Merge));
    x.s.sync_both();
    x.s.pc.get(&x.campaign).is_ok()
}

#[test]
fn writing_in_the_world_elsewhere_does_not_bring_the_campaign_back() {
    let mut x = sample(CampaignMode::ChangeWorld);
    let guest = x.play();
    x.s.sync_both();
    let (world, town) = (x.world.clone(), x.town.clone());
    let link = x.link(&guest, &town);
    let mut added = String::new();
    let back = merged_after(&mut x, |mac| {
        // Both of these belong to a record that began in the campaign.
        let story = mac.children("section", &guest).unwrap().remove(0);
        mac.set_text(&story.id, "A heron, long gone.").unwrap();
        added = mac.create(Scope::World(&world), link, false).unwrap();
    });
    assert!(!back);
    let view = x.s.pc.view(Scope::World(&world), Viewer::Owner).unwrap();
    let page = view.page(&guest).unwrap();
    assert_eq!(text_of(&page.sections[0].body), "A heron, long gone.");
    assert!(page.links.iter().any(|l| l.link.id == added));
}

#[test]
fn work_in_the_campaign_elsewhere_is_not_lost() {
    let mut x = sample(CampaignMode::KeepDifferences);
    let guest = x.play();
    x.s.sync_both();
    let campaign = x.campaign.clone();
    assert!(merged_after(&mut x, |mac| {
        mac.create_session(&campaign, "Second evening").unwrap();
    }));

    // Also in what it proposed, written from the page in the world.
    x.s.pass(HOUR);
    assert!(merged_after(&mut x, |mac| {
        let story = mac.children("section", &guest).unwrap().remove(0);
        mac.set_text(&story.id, "Two herons.").unwrap();
    }));

    // And in the campaign's own words about the world.
    let about = x.about.clone();
    x.s.pass(HOUR);
    assert!(merged_after(&mut x, |mac| {
        let scope = Scope::Campaign(&campaign);
        let view = mac.view(scope, Viewer::Owner).unwrap();
        let seen = view.item(&about).unwrap().unwrap().body;
        let new = with_text(seen.clone(), "Built again.");
        mac.edit(scope, &about, &seen, &new).unwrap();
    }));
}

#[test]
fn a_backup_from_before_brings_a_campaign_back_on_both_computers() {
    let mut x = sample(CampaignMode::KeepDifferences);
    x.play();
    x.s.sync_both();
    let inside = all_of(&x.s.pc, Scope::Campaign(&x.campaign));
    let backup = x.s.pc.full_backup().unwrap();
    x.s.pass(HOUR);
    x.s.pc.delete(&x.campaign).unwrap();
    x.s.pc.delete(&x.world).unwrap();
    x.s.sync_both();
    assert!(x.s.mac.all("world").unwrap().is_empty());
    assert_eq!(x.s.pc.restore_backup(&backup).unwrap(), 2);
    x.s.sync_both();
    assert_eq!(all_of(&x.s.mac, Scope::Campaign(&x.campaign)), inside);
}

#[test]
fn an_export_keeps_a_deleted_campaign_in_the_data_but_not_in_the_pages() {
    let mut x = sample(CampaignMode::KeepDifferences);
    x.play();
    let inside = all_of(&x.s.pc, Scope::Campaign(&x.campaign));
    x.s.pc.delete(&x.campaign).unwrap();
    let folder = x.s.dir.path().join("export");
    x.s.pc.export(&folder).unwrap();
    let pages = folder.join("text/Sample World");
    assert!(pages.join("Akçakale.md").exists());
    assert!(!pages.join("The Grey Heron.md").exists());
    assert!(!pages.join("Campaigns").exists());
    let dir = x.s.dir.path().join("new");
    let mut new = Store::open(&dir, "New", x.s.pc_clock.clone()).unwrap();
    new.import(&folder).unwrap();
    new.restore_from_trash(&x.campaign).unwrap();
    assert_eq!(all_of(&new, Scope::Campaign(&x.campaign)), inside);
}
