//! The date the story has come to. All content is invented.

mod common;
use common::*;
use world_builder_core::*;

fn date(year: i64, month: u16, day: u16) -> Date {
    Date {
        year,
        month: Some(month),
        day: Some(day),
    }
}

fn on(year: i64, month: u16, day: u16) -> Option<Today> {
    Some(Today {
        date: date(year, month, day),
        hour: None,
    })
}

struct Table {
    s: Setup,
    world: Id,
    campaigns: [Id; 2],
}

fn table() -> Table {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let campaigns = ["The Salt Road", "The Long Road"].map(|name| {
        s.pc.create_campaign(&world, name, CampaignMode::KeepDifferences)
            .unwrap()
    });
    Table {
        s,
        world,
        campaigns,
    }
}

impl Table {
    fn today(&self, place: &str) -> Option<Today> {
        let pc = &self.s.pc;
        let view = pc.view(pc.scope_of(place).unwrap(), Viewer::Owner);
        view.unwrap().today().unwrap()
    }

    fn event(&mut self, name: &str, from: Date, to: Option<Date>, open: bool) {
        let world = self.world.clone();
        let record = self.s.pc.add_record(&world, name).unwrap();
        self.s
            .pc
            .add(Body::Event {
                record,
                when: When {
                    from: Some(from),
                    to,
                    ..When::default()
                },
                progress: Progress::Planned,
                source: None,
                truth: Truth::True,
                visibility: if open {
                    Visibility::Open
                } else {
                    Visibility::Private
                },
                home: Home::World,
            })
            .unwrap();
    }

    fn near(&self, viewer: Viewer) -> Vec<(String, u32)> {
        let view = self.s.pc.view(Scope::World(&self.world), viewer).unwrap();
        let near = view.near_today().unwrap().into_iter();
        near.map(|n| (n.name, n.days)).collect()
    }
}

#[test]
fn a_world_and_each_campaign_have_a_date_of_their_own() {
    let mut t = table();
    let [salt, long] = t.campaigns.clone();
    assert_eq!(t.s.pc.set_today(&salt, on(259, 7, 2)).unwrap(), None);
    assert_eq!(t.s.pc.pass_days(&salt, 3).unwrap(), on(259, 7, 2));
    assert_eq!(t.today(&salt), on(259, 7, 5));
    assert_eq!((t.today(&long), t.today(&t.world)), (None, None));
    // Where no day is known, none can pass.
    assert_eq!(t.s.pc.pass_days(&long, 3).unwrap(), None);
    assert_eq!(t.today(&long), None);
    t.s.sync_both();
    t.s.pc.set_today(&salt, None).unwrap();
    assert_eq!(t.today(&salt), None);
    t.s.pc.set_today(&salt, on(260, 1, 1)).unwrap();
    assert_eq!(t.today(&salt), on(260, 1, 1));
}

#[test]
fn days_pass_over_months_and_years_and_keep_the_hour() {
    let mut t = table();
    let world = t.world.clone();
    let evening = |date| {
        Some(Today {
            date,
            hour: Some(Hour::Evening),
        })
    };
    t.s.pc.set_today(&world, evening(date(1, 12, 30))).unwrap();
    t.s.pc.pass_days(&world, 1).unwrap();
    assert_eq!(t.today(&world), evening(date(2, 1, 1)));
    t.s.pc.pass_days(&world, -361).unwrap();
    assert_eq!(t.today(&world), evening(date(0, 12, 30)));
}

#[test]
fn only_a_whole_date_of_the_calendar_can_be_today() {
    let mut t = table();
    let world = t.world.clone();
    let mut refused = |date| {
        let to = Some(Today { date, hour: None });
        assert!(t.s.pc.set_today(&world, to).is_err());
    };
    refused(date(259, 13, 1));
    refused(date(259, 2, 31));
    refused(Date {
        day: None,
        ..date(259, 2, 1)
    });
    // A shorter calendar leaves it as it is, and the next day is one that exists.
    t.s.pc.set_today(&world, on(259, 12, 30)).unwrap();
    let month = Month {
        name: "Frost".into(),
        days: 20,
    };
    t.s.pc
        .set_calendar(&world, vec![month], Week::default())
        .unwrap();
    assert_eq!(t.today(&world), on(259, 12, 30));
    t.s.pc.pass_days(&world, 1).unwrap();
    assert_eq!(t.today(&world), on(260, 1, 1));
}

#[test]
fn what_is_near_comes_from_the_timeline_and_players_see_only_what_is_open() {
    let mut t = table();
    let world = t.world.clone();
    t.event("Yesterday", date(259, 7, 1), None, true);
    t.event("Market", date(259, 6, 28), Some(date(259, 7, 4)), true);
    t.event("Ambush", date(259, 7, 5), None, false);
    t.event("Feast", date(259, 8, 2), None, true);
    t.event("Too far", date(259, 8, 3), None, true);
    t.event("Long war", date(250, 1, 1), Some(date(270, 1, 1)), true);
    t.event(
        "Some day",
        Date {
            day: None,
            ..date(259, 7, 1)
        },
        None,
        true,
    );
    assert_eq!(t.near(Viewer::Owner), []);
    t.s.pc.set_today(&world, on(259, 7, 2)).unwrap();
    let near = |list: &[(&str, u32)]| -> Vec<(String, u32)> {
        list.iter().map(|(n, d)| (n.to_string(), *d)).collect()
    };
    let all = near(&[("Market", 0), ("Ambush", 3), ("Feast", 30)]);
    assert_eq!(t.near(Viewer::Owner), all);
    let open = near(&[("Market", 0), ("Feast", 30)]);
    assert_eq!(t.near(Viewer::Player), open);
}

#[test]
fn the_date_follows_the_party_and_both_go_back_together() {
    let mut t = table();
    let [salt, _] = t.campaigns.clone();
    let world = t.world.clone();
    let record = t.s.pc.add_record(&world, "Coast").unwrap();
    let map = t.s.pc.add_map(&record, "Coast", b"a drawing").unwrap();
    t.s.pc.set_today(&salt, on(259, 7, 29)).unwrap();
    t.s.pc.move_party(&salt, &map, [1, 2]).unwrap();
    let before =
        t.s.pc
            .travel_and_tell(&salt, &map, [30, 40], 3, false, None)
            .unwrap();
    assert_eq!(t.today(&salt), on(259, 8, 2));
    t.s.pc.travel_back(&salt, &map, before).unwrap();
    assert_eq!(t.today(&salt), on(259, 7, 29));
    let view = t.s.pc.view(Scope::Campaign(&salt), Viewer::Owner).unwrap();
    assert_eq!(view.party_on(&map).unwrap().unwrap().at, [1, 2]);
    drop(view);
    // Moved by hand, or where no day is known, there is only the place.
    t.s.pc.set_today(&salt, None).unwrap();
    let before =
        t.s.pc
            .travel_and_tell(&salt, &map, [30, 40], 3, false, None)
            .unwrap();
    assert_eq!((before.1.before, t.today(&salt)), (None, None));
    assert!(
        t.s.pc
            .travel_and_tell(&world, &map, [3, 4], 1, false, None)
            .is_err()
    );
}

#[test]
fn weekdays_need_names_and_can_be_left_out() {
    let mut t = table();
    let world = t.world.clone();
    assert_eq!(t.s.pc.week(&world).unwrap().days.len(), 7);
    let months = t.s.pc.calendar(&world).unwrap();
    let mut set = |days: &[&str], first| {
        let days = days.iter().map(|d| d.to_string()).collect();
        t.s.pc
            .set_calendar(&world, months.clone(), Week { days, first })
            .is_ok()
    };
    assert!(set(&["Tideday", "Restday"], 1));
    assert!(set(&[], 0));
    assert!(!set(&["Tideday", " "], 0));
    assert!(!set(&["Tideday"], 1));
}
