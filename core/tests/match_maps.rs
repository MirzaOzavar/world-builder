//! Making a map the same in the world and in a campaign.

mod common;
use common::*;
use std::collections::BTreeSet;
use world_builder_core::*;

struct Sample {
    s: Setup,
    world: Id,
    main: Id,
    second: Id,
    map: Id,
    harbor: Id,
    mill: Id,
    way: Id,
}

fn pin(map: &str, record: Option<&str>, title: &str) -> Body {
    Body::Pin {
        map: map.into(),
        record: record.map(Id::from),
        title: title.into(),
        note: String::new(),
        x: 250_000,
        y: 750_000,
        icon: "anchor".into(),
        color: String::new(),
        from_zoom: 0,
        size: 100,
        style: None,
        lettering: None,
        visibility: Visibility::Private,
        home: Home::World,
    }
}

fn road(map: &str, from: &str, to: &str) -> Body {
    Body::Road {
        map: map.into(),
        from: from.into(),
        to: to.into(),
        name: String::new(),
        points: vec![[250_000, 750_000], [400_000, 700_000]],
        automatic: false,
        joints: None,
        style: None,
        visibility: Visibility::Private,
        home: Home::World,
    }
}

/// A map of the world with two pins and a road, and two campaigns that see it.
fn sample() -> Sample {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    let map = s.pc.add_map(&coast, "Coast", b"drawing").unwrap();
    let w = Scope::World(&world);
    let harbor = s.pc.create(w, pin(&map, None, "Harbor"), false).unwrap();
    let mill = s.pc.create(w, pin(&map, None, "Mill"), false).unwrap();
    let way = s.pc.create(w, road(&map, &harbor, &mill), false).unwrap();
    s.pc.set_relief(w, &map, Some(b"hills")).unwrap();
    s.pc.set_coast(w, &map, b"sea").unwrap();
    let keep = CampaignMode::KeepDifferences;
    let main = s.pc.create_campaign(&world, "Main", keep).unwrap();
    let second = s.pc.create_campaign(&world, "Second", keep).unwrap();
    Sample {
        s,
        world,
        main,
        second,
        map,
        harbor,
        mill,
        way,
    }
}

/// What a map shows, without what only says where it comes from.
#[derive(Debug, PartialEq)]
struct Sight {
    files: [Option<String>; 3],
    size: Option<[u32; 2]>,
    pin_size: u32,
    pins: BTreeSet<(String, u32)>,
    roads: BTreeSet<String>,
    political: BTreeSet<String>,
}

impl Sample {
    fn matching(&self, to_world: bool, parts: &[MapPart]) -> Matching {
        Matching {
            map: self.map.clone(),
            to_world,
            parts: parts.iter().copied().collect(),
            mixed: None,
        }
    }
    fn make_same(&mut self, to_world: bool, parts: &[MapPart]) -> Matched {
        let wish = self.matching(to_world, parts);
        self.s.pc.match_map(&self.main, &wish).unwrap()
    }
    fn sight(&self, scope: Scope) -> Sight {
        let view = self.s.pc.view(scope, Viewer::Owner).unwrap();
        let page = view.map(&self.map).unwrap();
        let Body::Map {
            relief,
            coast,
            painted,
            size,
            pin_size,
            ..
        } = page.map.body
        else {
            unreachable!()
        };
        let x = |p: &PinRow| match p.pin.body {
            Body::Pin { x, .. } => x,
            _ => unreachable!(),
        };
        Sight {
            files: [relief, coast, painted],
            size,
            pin_size,
            pins: page.pins.iter().map(|p| (p.label.clone(), x(p))).collect(),
            roads: page.roads.iter().map(|r| r.label.clone()).collect(),
            political: page.political.iter().map(|p| p.id.clone()).collect(),
        }
    }
    fn in_world(&self) -> Sight {
        self.sight(Scope::World(&self.world))
    }
    fn in_main(&self) -> Sight {
        self.sight(Scope::Campaign(&self.main))
    }
    fn change(&mut self, campaign: &str, id: &str, with: impl FnOnce(&mut Body)) {
        let scope = Scope::Campaign(campaign);
        let view = self.s.pc.view(scope, Viewer::Owner).unwrap();
        let seen = view.item(id).unwrap().unwrap().body;
        drop(view);
        let mut new = seen.clone();
        with(&mut new);
        self.s.pc.edit(scope, id, &seen, &new).unwrap();
    }
    fn move_pin(&mut self, campaign: &str, id: &str, to: u32) {
        self.change(campaign, id, |b| {
            if let Body::Pin { x, .. } = b {
                *x = to;
            }
        });
    }
    /// A session of work on the map, in the campaign.
    fn work(&mut self) {
        let main = self.main.clone();
        let (c, map) = (Scope::Campaign(&main), self.map.clone());
        let pc = &mut self.s.pc;
        pc.set_relief(c, &map, Some(b"hills and forests")).unwrap();
        pc.set_coast(c, &map, b"sea and a river").unwrap();
        pc.set_painted(c, &map, Some(b"snow in the north")).unwrap();
        pc.set_map_size(c, &map, [5_000, 4_000]).unwrap();
        pc.set_pin_size(c, &map, 60).unwrap();
        let tower = pc.create(c, pin(&map, None, "Tower"), false).unwrap();
        let harbor = self.harbor.clone();
        pc.create(c, road(&map, &harbor, &tower), false).unwrap();
        pc.remove(c, &self.way).unwrap();
        let political = Body::PoliticalMap {
            map: map.clone(),
            name: "Realms".into(),
            colors: None,
            position: 0,
            visibility: Visibility::Private,
            home: Home::World,
        };
        pc.create(c, political, false).unwrap();
        self.move_pin(&main, &harbor, 300_000);
    }
}

#[test]
fn the_world_takes_over_all_that_a_campaign_changed_on_a_map() {
    let mut x = sample();
    x.work();
    let wanted = x.in_main();
    assert_ne!(x.in_world(), wanted);
    let done = x.make_same(true, &MapPart::ALL);
    assert_eq!(x.in_world(), wanted);
    assert_eq!(x.in_main(), wanted);
    assert!(done.stay.is_empty());
    let pins = done.counts[&MapPart::Pins];
    assert_eq!((pins.changed, pins.accepted), (1, 1));
    assert_eq!(done.counts[&MapPart::Roads].removed, 1);
    // Nothing is left that differs, and nothing to approve.
    assert!(x.s.pc.proposals(&x.main).unwrap().is_empty());
    assert!(x.make_same(true, &MapPart::ALL).counts.is_empty());
    // From now on the campaign follows the world again.
    let w = x.world.clone();
    x.s.pc.set_coast(Scope::World(&w), &x.map, b"dry").unwrap();
    assert_eq!(x.in_main(), x.in_world());
}

#[test]
fn a_campaign_goes_back_to_the_map_of_the_world() {
    let mut x = sample();
    x.work();
    let wanted = x.in_world();
    x.make_same(false, &MapPart::ALL);
    assert_eq!(x.in_world(), wanted, "the world is not touched");
    // What the campaign added is shown in the world too, as not yet a part of it.
    assert_eq!(x.in_main(), wanted);
}

#[test]
fn only_the_chosen_parts_are_taken_over() {
    for part in MapPart::ALL {
        let mut x = sample();
        x.work();
        let (before, from) = (x.in_world(), x.in_main());
        let mut wish = x.matching(true, &[part]);
        let mixed = x.s.pc.save_image(b"half of each").unwrap();
        wish.mixed = Some(mixed.clone());
        x.s.pc.match_map(&x.main, &wish).unwrap();
        let now = x.in_world();
        assert_eq!(x.in_main(), from, "{part:?}: the campaign stays as it is");
        let is = |p: MapPart| p == part;
        let relief = match part {
            MapPart::Heights | MapPart::Forests => Some(mixed),
            _ => before.files[0].clone(),
        };
        assert_eq!(now.files[0], relief);
        assert_eq!(now.files[1] == from.files[1], is(MapPart::Water));
        assert_eq!(now.files[2] == from.files[2], is(MapPart::Looks));
        assert_eq!(now.size == from.size, is(MapPart::Picture));
        assert_eq!(now.pins == from.pins, is(MapPart::Pins));
        assert_eq!(now.pin_size == from.pin_size, is(MapPart::Pins));
        assert_eq!(now.roads == from.roads, is(MapPart::Roads));
    }
}

#[test]
fn heights_and_forests_are_not_taken_apart_without_the_mixed_file() {
    let mut x = sample();
    x.work();
    let wish = x.matching(true, &[MapPart::Forests]);
    assert!(x.s.pc.match_map(&x.main, &wish).is_err());
}

#[test]
fn a_preview_writes_nothing_and_shows_what_will_be() {
    let mut x = sample();
    x.work();
    let (world, main) = (x.in_world(), x.in_main());
    let wish = x.matching(true, &MapPart::ALL);
    let campaign = x.main.clone();
    let shown = x.s.pc.tried(|s| s.match_map(&campaign, &wish)).unwrap();
    assert_eq!((x.in_world(), x.in_main()), (world, main));
    let done = x.make_same(true, &MapPart::ALL);
    assert_eq!(shown.before, done.before);
    assert_eq!(shown.counts, done.counts);
}

#[test]
fn what_leads_to_a_record_of_the_campaign_stays_there() {
    let mut x = sample();
    let main = x.main.clone();
    let c = Scope::Campaign(&main);
    for (name, only_here) in [("Secret camp", true), ("New village", false)] {
        let place = record(&x.world, name);
        let place = x.s.pc.create(c, place, only_here).unwrap();
        let its = x.s.pc.create(c, pin(&x.map, Some(&place), ""), false);
        let way = road(&x.map, &x.mill, &its.unwrap());
        x.s.pc.create(c, way, false).unwrap();
    }
    let (world, own) = (x.in_world(), x.in_main());
    let there = x.make_same(true, &MapPart::ALL);
    assert_eq!(there.stay, ["New village", "Secret camp"]);
    assert_eq!(x.in_world(), world, "the secret camp is not told");
    let back = x.make_same(false, &MapPart::ALL);
    assert_eq!(back.stay, ["New village", "Secret camp"]);
    assert_eq!(x.in_main(), own, "and not lost");
}

#[test]
fn other_campaigns_that_will_see_another_map_are_named() {
    let mut x = sample();
    x.work();
    assert_eq!(
        x.make_same(true, &[MapPart::Water]).others,
        [x.second.clone()]
    );
    // That one has heights of its own.
    let second = x.second.clone();
    x.s.pc
        .set_relief(Scope::Campaign(&second), &x.map, Some(b"a crater"))
        .unwrap();
    let mut wish = x.matching(true, &[MapPart::Heights, MapPart::Forests]);
    assert!(x.s.pc.match_map(&x.main, &wish).unwrap().others.is_empty());
    wish.to_world = false;
    wish.parts = MapPart::ALL.into();
    assert!(x.s.pc.match_map(&x.main, &wish).unwrap().others.is_empty());
}

#[test]
fn players_never_see_more_than_before() {
    let mut x = sample();
    x.s.pc.open_up(&x.map).unwrap();
    x.s.pc.open_up(&x.harbor).unwrap();
    let main = x.main.clone();
    let harbor = x.harbor.clone();
    let seen = |x: &Sample, scope: Scope| {
        let view = x.s.pc.view(scope, Viewer::Player).unwrap();
        view.item(&harbor).unwrap().is_some()
    };
    // The campaign hides the pin and nothing else.
    x.change(&main, &harbor, |b| {
        if let Body::Pin { visibility, .. } = b {
            *visibility = Visibility::Private;
        }
    });
    x.make_same(false, &MapPart::ALL);
    let world = x.world.clone();
    assert!(!seen(&x, Scope::Campaign(&main)));
    x.make_same(true, &MapPart::ALL);
    assert!(seen(&x, Scope::World(&world)));
    assert!(!seen(&x, Scope::Campaign(&main)));
}

#[test]
fn a_map_is_matched_and_taken_back_in_one_step() {
    let mut x = sample();
    x.work();
    let (world, main) = (x.in_world(), x.in_main());
    for to_world in [true, false] {
        let wish = x.matching(to_world, &MapPart::ALL);
        let campaign = x.main.clone();
        let mut steps = Steps::default();
        let (_, written) = x.s.pc.watched(|s| s.match_map(&campaign, &wish)).unwrap();
        steps.record(&x.s.pc, written).unwrap();
        let of = x.world.clone();
        assert!(steps.undo(&mut x.s.pc, &of).unwrap().is_some());
        assert_eq!((&x.in_world(), &x.in_main()), (&world, &main));
    }
}

#[test]
fn a_separate_copy_has_no_map_to_match() {
    let mut x = sample();
    let copy = CampaignMode::SeparateCopy;
    let copy = x.s.pc.create_campaign(&x.world, "Copy", copy).unwrap();
    let wish = x.matching(true, &MapPart::ALL);
    assert!(x.s.pc.match_map(&copy, &wish).is_err());
}

#[test]
fn the_other_computer_gets_the_matched_map() {
    let mut x = sample();
    x.work();
    x.make_same(true, &MapPart::ALL);
    x.s.sync_both();
    x.s.assert_equal();
}
