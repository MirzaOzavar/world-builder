//! What is written on the timeline by itself. All content is invented.

mod common;
use common::*;
use world_builder_core::*;

fn date(month: u16, day: u16) -> Date {
    Date {
        year: 259,
        month: Some(month),
        day: Some(day),
    }
}
fn on(month: u16, day: u16) -> Option<Today> {
    Some(Today {
        date: date(month, day),
        hour: None,
    })
}

struct Table {
    s: Setup,
    world: Id,
    campaign: Id,
}

fn table(mode: CampaignMode) -> Table {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let campaign = s.pc.create_campaign(&world, "The Salt Road", mode).unwrap();
    Table { s, world, campaign }
}

impl Table {
    fn view<'a>(&'a self, place: &str, viewer: Viewer<'a>) -> View<'a> {
        let pc = &self.s.pc;
        pc.view(pc.scope_of(place).unwrap(), viewer).unwrap()
    }
    fn plan(&mut self, name: &str, from: Date, progress: Progress) -> Id {
        let record = self.s.pc.add_record(&self.world, name).unwrap();
        let event = Body::Event {
            record,
            when: When {
                from: Some(from),
                certainty: Certainty::Exact,
                ..When::default()
            },
            progress,
            source: None,
            truth: Truth::True,
            visibility: Visibility::Open,
            home: Home::World,
        };
        self.s.pc.add(event).unwrap()
    }
    fn rows(&self, place: &str, viewer: Viewer) -> Vec<(String, Progress, Option<Source>)> {
        let rows = self.view(place, viewer).timeline().unwrap().into_iter();
        rows.map(|r| match r.event.body {
            Body::Event {
                progress, source, ..
            } => (r.name, progress, source),
            _ => unreachable!(),
        })
        .collect()
    }
    fn states(&self, place: &str) -> Vec<Progress> {
        let rows = self.rows(place, Viewer::Owner).into_iter();
        rows.map(|(_, p, _)| p).collect()
    }
}

use Progress::{Cancelled, Happened, Planned};

#[test]
fn a_planned_event_has_happened_when_its_day_came() {
    let mut t = table(CampaignMode::KeepDifferences);
    let (world, campaign) = (t.world.clone(), t.campaign.clone());
    t.plan("Long ago", date(6, 1), Planned);
    t.plan("Market", date(7, 2), Planned);
    t.plan("Duel", date(7, 4), Cancelled);
    t.plan("Lanterns", date(7, 5), Planned);
    let month = Date {
        day: None,
        ..date(7, 1)
    };
    t.plan("Some day in the month", month, Planned);
    t.plan("Council", date(8, 1), Planned);
    let before = t.states(&campaign);
    // The first date says nothing about what was before it.
    let first = t.s.pc.go_to_day(&campaign, on(7, 2)).unwrap();
    assert_eq!(first, Passed::default());

    let passed = t.s.pc.go_to_day(&campaign, on(7, 5)).unwrap();
    assert_eq!((passed.before, passed.came.len()), (on(7, 2), 2));
    let now: Vec<_> = t
        .rows(&campaign, Viewer::Owner)
        .into_iter()
        .filter(|(_, _, source)| *source == Some(Source::Day))
        .map(|(name, progress, _)| (name, progress))
        .collect();
    let happened = |n: &str| (n.to_string(), Happened);
    assert_eq!(now, [happened("Market"), happened("Lanterns")]);
    // The world is as it was, and the players of the campaign still see all of them,
    // but not what wrote them.
    assert_eq!(t.states(&world), before);
    let seen = t.rows(&campaign, Viewer::Player);
    assert_eq!(seen.len(), before.len());
    assert!(seen.iter().all(|(_, _, source)| source.is_none()));

    t.s.pc.take_back(&campaign, &passed).unwrap();
    assert_eq!(t.states(&campaign), before);
    assert_eq!(t.view(&campaign, Viewer::Owner).today().unwrap(), on(7, 2));
    // Nothing is left that differs from the world.
    assert!(t.s.pc.all("difference").unwrap().is_empty());

    // Back in time nothing comes.
    t.s.pc.set_today(&campaign, on(7, 9)).unwrap();
    let back = t.s.pc.go_to_day(&campaign, on(7, 1)).unwrap();
    assert_eq!((back.came.len(), t.states(&campaign)), (0, before));
}

#[test]
fn an_arrival_stands_on_the_day_the_party_came() {
    let mut t = table(CampaignMode::ChangeWorld);
    let (world, campaign) = (t.world.clone(), t.campaign.clone());
    let town = t.s.pc.add_record(&world, "Harbor").unwrap();
    let map = t.s.pc.add_map(&town, "Coast", b"a drawing").unwrap();
    t.plan("Lanterns", date(7, 3), Planned);
    let arrival = || {
        Some(Arrival {
            name: "The party reaches Harbor".into(),
            place: Some(town.clone()),
        })
    };
    let go = |t: &mut Table, days| {
        t.s.pc
            .travel_and_tell(&campaign, &map, [3, 4], days, true, arrival())
            .unwrap()
    };
    // Without a date there is no day to write it on.
    assert_eq!(go(&mut t, 2).2, None);
    t.s.pc.set_today(&campaign, on(7, 1)).unwrap();
    let went = go(&mut t, 3);
    let record = went.2.clone().unwrap();
    let rows = t.rows(&campaign, Viewer::Owner);
    assert_eq!(rows[0].2, Some(Source::Day));
    let arrived = (
        "The party reaches Harbor".to_string(),
        Happened,
        Some(Source::Party),
    );
    assert_eq!(rows[1], arrived);
    {
        let view = t.view(&campaign, Viewer::Owner);
        assert_eq!(view.timeline().unwrap()[1].when().from, Some(date(7, 4)));
        let place = view.place(&town).unwrap();
        assert!(place.events.iter().any(|e| e.record == record));
        let chapter = category_id(&campaign, "chronological_timeline");
        assert_eq!(view.categories_of(&record).unwrap(), [chapter]);
        assert!(t.s.pc.proposals(&campaign).unwrap().is_empty());
    }
    // It is the campaign's own, also where the campaign changes its world.
    assert_eq!(t.rows(&world, Viewer::Owner).len(), 1);
    // The same again on the same day is not written twice.
    assert_eq!(go(&mut t, 0).2, None);

    t.s.pc.travel_back(&campaign, &map, went).unwrap();
    assert_eq!(t.states(&campaign), [Planned]);
    assert_eq!(t.view(&campaign, Viewer::Owner).today().unwrap(), on(7, 1));
}

#[test]
fn a_fight_is_told_once() {
    let mut t = table(CampaignMode::KeepDifferences);
    let campaign = t.campaign.clone();
    let fight = t.s.pc.add_combat(&campaign, "At the ferry").unwrap();
    let fell = |t: &Table| {
        let view = t.view(&campaign, Viewer::Owner);
        view.all_enemies_fell(&fight).unwrap()
    };
    assert!(!fell(&t));
    let wolves = t.s.pc.add_enemies(&campaign, &fight, 2).unwrap();
    for (wolf, over) in [(&wolves[0], false), (&wolves[1], true)] {
        assert!(!fell(&t));
        for change in [FighterChange::MaxHp(Some(9)), FighterChange::Hurt(12)] {
            t.s.pc.change_fighter(&campaign, wolf, change).unwrap();
        }
        assert_eq!(fell(&t), over);
    }
    assert_eq!(t.s.pc.tell_combat(&campaign, &fight).unwrap(), None);
    t.s.pc.set_today(&campaign, on(7, 9)).unwrap();
    let record = t.s.pc.tell_combat(&campaign, &fight).unwrap().unwrap();
    assert_eq!(t.s.pc.tell_combat(&campaign, &fight).unwrap(), None);
    let told = |t: &Table| {
        let view = t.view(&campaign, Viewer::Owner);
        view.combat_event(&fight).unwrap()
    };
    assert_eq!(told(&t), Some(record.clone()));
    assert_eq!(t.rows(&campaign, Viewer::Owner)[0].0, "At the ferry");
    t.s.pc.delete(&record).unwrap();
    assert_eq!(told(&t), None);
}

#[test]
fn lines_of_a_session_wait_for_the_user() {
    let mut t = table(CampaignMode::KeepDifferences);
    let (world, campaign) = (t.world.clone(), t.campaign.clone());
    let session = t.s.pc.create_session(&campaign, "Smoke").unwrap();
    let mut line = |text: &str| {
        let pc = &mut t.s.pc;
        pc.add_happening(&campaign, &session, None, text).unwrap()
    };
    let [ferry, joke, gate] = ["They took the ferry", "A joke", "The gate fell"].map(&mut line);
    let waiting = |t: &Table| -> Vec<Id> {
        let lines = t.view(&campaign, Viewer::Owner).waiting_lines().unwrap();
        assert!(lines.iter().all(|l| l.session_name == "Smoke"));
        lines.into_iter().map(|l| l.id).collect()
    };
    assert_eq!(waiting(&t), [&*ferry, &*joke, &*gate]);
    let none = t.view(&world, Viewer::Owner).waiting_lines().unwrap();
    assert!(none.is_empty());

    t.s.pc.leave_line(&campaign, &joke, true).unwrap();
    let name = "Over the river";
    let record =
        t.s.pc
            .take_line(&campaign, &ferry, name, date(7, 2))
            .unwrap();
    assert_eq!(waiting(&t), [&*gate]);
    assert!(
        t.s.pc
            .take_line(&campaign, &ferry, name, date(7, 2))
            .is_err()
    );
    assert!(t.s.pc.take_line(&campaign, &gate, " ", date(7, 2)).is_err());
    {
        // The whole line is kept where the name is another one.
        let view = t.view(&campaign, Viewer::Owner);
        let parts = view.parts("section", &record).unwrap();
        assert_eq!(text_of(&parts[0].body), "They took the ferry");
    }
    t.s.pc.leave_line(&campaign, &joke, false).unwrap();
    t.s.pc.delete(&record).unwrap();
    assert_eq!(waiting(&t), [&*ferry, &*joke, &*gate]);
}
