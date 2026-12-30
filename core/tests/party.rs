//! Where the party is on each map. All content is invented.

mod common;
use common::*;
use world_builder_core::*;

struct Table {
    s: Setup,
    world: Id,
    campaign: Id,
    maps: [Id; 2],
}

fn table() -> Table {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let campaign =
        s.pc.create_campaign(&world, "The Salt Road", CampaignMode::KeepDifferences)
            .unwrap();
    let image = s.pc.save_image(b"a drawing").unwrap();
    let maps = ["Coast", "Harbour"].map(|name| {
        let record = s.pc.add(Body::Record {
            world: world.clone(),
            name: name.into(),
            template: None,
            home: Home::World,
            copy_of: None,
            created: 0,
        });
        s.pc.add(Body::Map {
            record: record.unwrap(),
            name: name.into(),
            image: image.clone(),
            relief: None,
            coast: None,
            size: None,
            pin_size: 100,
            styles: None,
            painted: None,
            position: 0,
            visibility: Visibility::Open,
            home: Home::World,
        })
        .unwrap()
    });
    Table {
        s,
        world,
        campaign,
        maps,
    }
}

fn party(store: &Store, scope: Scope, viewer: Viewer, map: &str) -> Option<PartyPlace> {
    let view = store.view(scope, viewer).unwrap();
    view.map(map).unwrap().party
}

impl Table {
    fn on(&self, map: usize, viewer: Viewer) -> Option<PartyPlace> {
        let scope = Scope::Campaign(&self.campaign);
        party(&self.s.pc, scope, viewer, &self.maps[map])
    }

    fn go(&mut self, map: usize, to: [u32; 2]) -> Option<PartyPlace> {
        let pc = &mut self.s.pc;
        pc.move_party(&self.campaign, &self.maps[map], to).unwrap()
    }

    fn set(&mut self, map: usize, to: Option<PartyPlace>) {
        let pc = &mut self.s.pc;
        pc.set_party(&self.campaign, &self.maps[map], to).unwrap()
    }
}

#[test]
fn the_party_has_a_place_of_its_own_on_each_map() {
    let mut t = table();
    assert_eq!(t.on(0, Viewer::Owner), None);
    assert_eq!(t.go(0, [100, 200]), None);
    let first = t.on(0, Viewer::Owner).unwrap();
    assert_eq!((first.at, first.hidden), ([100, 200], false));
    assert_eq!(first.moved, t.s.pc_clock.now());
    assert_eq!(t.on(1, Viewer::Owner), None);

    t.s.pc_clock.pass(5000);
    t.go(1, [7, 8]);
    assert_eq!(t.go(0, [300, 400]), Some(first));
    let second = t.on(0, Viewer::Owner).unwrap();
    assert_eq!(second.moved, first.moved + 5000);
    assert_eq!(t.on(1, Viewer::Owner).unwrap().at, [7, 8]);

    // Undoing brings back the time too, and also that there was none.
    t.set(0, Some(first));
    assert_eq!(t.on(0, Viewer::Owner), Some(first));
    t.set(0, None);
    t.set(0, None);
    assert_eq!(t.on(0, Viewer::Owner), None);
    t.go(0, [1, 2]);
    assert_eq!(t.on(0, Viewer::Owner).unwrap().at, [1, 2]);

    let campaign = t.campaign.clone();
    let outside = [1_000_001, 0];
    assert!(t.s.pc.move_party(&campaign, &t.maps[0], outside).is_err());
    assert!(t.s.pc.move_party(&campaign, &t.world, [0, 0]).is_err());
}

#[test]
fn each_campaign_has_its_own_party_and_the_world_has_none() {
    let mut t = table();
    let other =
        t.s.pc
            .create_campaign(&t.world, "Low Tide", CampaignMode::ChangeWorld)
            .unwrap();
    t.go(0, [100, 200]);
    let seen = |scope| party(&t.s.pc, scope, Viewer::Owner, &t.maps[0]);
    assert_eq!(seen(Scope::Campaign(&other)), None);
    assert_eq!(seen(Scope::World(&t.world)), None);
    assert!(t.s.pc.proposals(&t.campaign).unwrap().is_empty());
}

#[test]
fn players_see_the_party_unless_it_is_hidden() {
    let mut t = table();
    t.go(0, [100, 200]);
    let there = t.on(0, Viewer::Player).unwrap();
    assert_eq!(there.at, [100, 200]);
    // Hidden from everybody, and then only from players.
    t.set(
        0,
        Some(PartyPlace {
            hidden: true,
            ..there
        }),
    );
    assert_eq!(t.on(0, Viewer::Player), None);
    assert!(t.on(0, Viewer::Owner).unwrap().hidden);
    let secret = PartyPlace {
        visibility: Visibility::Private,
        ..there
    };
    t.set(0, Some(secret));
    assert_eq!(t.on(0, Viewer::Player), None);
    // It stays so when the party moves on.
    t.go(0, [500, 600]);
    assert_eq!(t.on(0, Viewer::Player), None);
    assert_eq!(
        t.on(0, Viewer::Owner).unwrap().visibility,
        Visibility::Private
    );
}

#[test]
fn both_computers_have_one_party_on_a_map() {
    let mut t = table();
    done(t.s.pc.sync(&t.s.cloud));
    done(t.s.mac.sync(&t.s.cloud));
    let (campaign, map) = (t.campaign.clone(), t.maps[0].clone());
    t.go(0, [100, 200]);
    done(t.s.pc.sync(&t.s.cloud));
    done(t.s.mac.sync(&t.s.cloud));
    let on_mac = |s: &Store| party(s, Scope::Campaign(&campaign), Viewer::Owner, &map);
    assert_eq!(on_mac(&t.s.mac).unwrap().at, [100, 200]);
    t.s.mac.move_party(&campaign, &map, [300, 400]).unwrap();
    done(t.s.mac.sync(&t.s.cloud));
    done(t.s.pc.sync(&t.s.cloud));
    assert_eq!(t.on(0, Viewer::Owner), on_mac(&t.s.mac));
    assert_eq!(t.s.pc.all("party").unwrap().len(), 1);
}
