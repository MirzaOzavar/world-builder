//! The calendar and events in order.

mod common;
use common::*;
use world_builder_core::*;

fn date(year: i64, month: u16, day: u16) -> Date {
    let known = |n| (n > 0).then_some(n);
    Date {
        year,
        month: known(month),
        day: known(day),
    }
}

fn when(from: Option<Date>) -> When {
    When {
        from,
        certainty: Certainty::Exact,
        ..When::default()
    }
}

fn event(record: &str, when: When) -> Body {
    Body::Event {
        record: record.into(),
        when,
        progress: Progress::Happened,
        source: None,
        truth: Truth::True,
        visibility: Visibility::Private,
        home: Home::World,
    }
}

struct Sample {
    s: Setup,
    world: Id,
}

fn sample() -> Sample {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    Sample { s, world }
}

impl Sample {
    fn add(&mut self, name: &str, at: When) -> Result<Id> {
        let record = self.s.pc.add_record(&self.world, name)?;
        let scope = Scope::World(&self.world);
        self.s.pc.create(scope, event(&record, at), false)
    }
    fn order(&self, viewer: Viewer) -> Vec<String> {
        let view = self.s.pc.view(Scope::World(&self.world), viewer).unwrap();
        view.timeline()
            .unwrap()
            .into_iter()
            .map(|r| r.name)
            .collect()
    }
}

#[test]
fn events_are_in_order_however_exactly_they_are_dated() {
    let mut x = sample();
    x.add("Someday", when(None)).unwrap();
    x.add("Siege", when(Some(date(256, 4, 2)))).unwrap();
    x.add("Year of ash", when(Some(date(256, 0, 0)))).unwrap();
    x.add("Before time", when(Some(date(-300, 2, 0)))).unwrap();
    x.add("Truce", when(Some(date(256, 4, 11)))).unwrap();
    let mut only_end = when(None);
    only_end.to = Some(date(200, 1, 1));
    x.add("Old war", only_end).unwrap();
    assert_eq!(
        x.order(Viewer::Owner),
        [
            "Before time",
            "Old war",
            "Year of ash",
            "Siege",
            "Truce",
            "Someday"
        ]
    );
}

#[test]
fn the_user_orders_what_the_dates_cannot() {
    let mut x = sample();
    let year = || when(Some(date(256, 0, 0)));
    let a = x.add("A", year()).unwrap();
    let b = x.add("B", year()).unwrap();
    let c = x.add("C", year()).unwrap();
    let later = x.add("Later", when(Some(date(300, 0, 0)))).unwrap();
    let world = x.world.clone();
    let scope = Scope::World(&world);
    x.s.pc.place_event_after(scope, &a, Some(&c)).unwrap();
    assert_eq!(x.order(Viewer::Owner), ["B", "C", "A", "Later"]);
    x.s.pc.place_event_after(scope, &a, None).unwrap();
    assert_eq!(x.order(Viewer::Owner), ["A", "B", "C", "Later"]);
    for _ in 0..30 {
        x.s.pc.place_event_after(scope, &c, Some(&a)).unwrap();
        x.s.pc.place_event_after(scope, &b, Some(&a)).unwrap();
    }
    assert_eq!(x.order(Viewer::Owner), ["A", "B", "C", "Later"]);
    assert!(x.s.pc.place_event_after(scope, &later, Some(&a)).is_err());
}

#[test]
fn dates_must_exist() {
    let mut x = sample();
    // The plain calendar has twelve months of thirty days.
    for wrong in [date(1, 13, 0), date(1, 2, 31), date(1, 0, 5)] {
        assert!(x.add("Wrong", when(Some(wrong))).is_err());
    }
    let mut backwards = when(Some(date(5, 0, 0)));
    backwards.to = Some(date(4, 0, 0));
    assert!(x.add("Backwards", backwards).is_err());
    let mut within = when(Some(date(5, 3, 0)));
    within.to = Some(date(5, 0, 0));
    x.add("Some time in year 5", within).unwrap();
}

#[test]
fn a_new_calendar_keeps_old_dates_and_lists_those_it_lacks() {
    let mut x = sample();
    let siege = x.add("Siege", when(Some(date(256, 12, 30)))).unwrap();
    x.add("Truce", when(Some(date(256, 2, 1)))).unwrap();
    let month = |name: &str, days| Month {
        name: name.into(),
        days,
    };
    let world = x.world.clone();
    x.s.pc
        .set_calendar(
            &world,
            vec![month("Frost", 90), month("Bloom", 91)],
            Week::default(),
        )
        .unwrap();
    let scope = Scope::World(&world);
    let view = x.s.pc.view(scope, Viewer::Owner).unwrap();
    let outside = view.outside_calendar().unwrap();
    assert_eq!(outside.len(), 1);
    let seen = outside[0].body.clone();
    drop(view);
    assert_eq!(x.order(Viewer::Owner), ["Truce", "Siege"]);
    // It can still be edited without choosing a new date first.
    let mut new = seen.clone();
    if let Body::Event { progress, .. } = &mut new {
        *progress = Progress::Cancelled;
    }
    x.s.pc.edit(scope, &siege, &seen, &new).unwrap();
    // Long months are possible now.
    x.add("Harvest", when(Some(date(256, 2, 91)))).unwrap();
}

#[test]
fn a_period_is_as_exact_as_it_is_known() {
    let reign = Period {
        from: Some(date(230, 0, 0)),
        to: Some(date(256, 3, 14)),
        note: String::new(),
    };
    for (at, inside) in [
        (date(229, 12, 30), false),
        (date(230, 1, 1), true),
        (date(256, 0, 0), true),
        (date(256, 3, 14), true),
        (date(256, 3, 15), false),
        (date(256, 4, 1), false),
    ] {
        assert_eq!(reign.includes(&at), inside, "{at:?}");
    }
    assert!(Period::default().includes(&date(-5000, 0, 0)));
}

#[test]
fn a_campaigns_events_and_hidden_ones_stay_out_of_sight() {
    let mut x = sample();
    let open = x.add("Known battle", when(Some(date(10, 0, 0)))).unwrap();
    x.add("Secret pact", when(Some(date(9, 0, 0)))).unwrap();
    x.s.pc.open_up(&open).unwrap();
    assert_eq!(x.order(Viewer::Player), ["Known battle"]);

    let world = x.world.clone();
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&world, "Main", keep).unwrap();
    let other = x.s.pc.create_campaign(&world, "Other", keep).unwrap();
    let scope = Scope::Campaign(&main);
    let raid = x.s.pc.create(scope, record(&world, "Raid"), false).unwrap();
    let raid_event = event(&raid, when(Some(date(11, 0, 0))));
    x.s.pc.create(scope, raid_event, false).unwrap();
    // The campaign moves the battle to another year.
    let seen = x.s.pc.get(&open).unwrap().body;
    let mut new = seen.clone();
    if let Body::Event { when, .. } = &mut new {
        when.from = Some(date(12, 0, 0));
    }
    x.s.pc.edit(scope, &open, &seen, &new).unwrap();
    let names = |scope| -> Vec<String> {
        let view = x.s.pc.view(scope, Viewer::Owner).unwrap();
        view.timeline()
            .unwrap()
            .into_iter()
            .map(|r| r.name)
            .collect()
    };
    assert_eq!(names(scope), ["Secret pact", "Raid", "Known battle"]);
    assert_eq!(
        names(Scope::Campaign(&other)),
        ["Secret pact", "Known battle"]
    );
}
