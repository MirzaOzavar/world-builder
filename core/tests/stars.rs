//! Records that the user keeps at hand.

mod common;
use common::*;
use world_builder_core::*;

struct Starred {
    s: Setup,
    world: Id,
    campaign: Id,
    town: Id,
    king: Id,
}

fn sample() -> Starred {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let mode = CampaignMode::KeepDifferences;
    let campaign = s.pc.create_campaign(&world, "Main", mode).unwrap();
    let town = s.pc.add_record(&world, "Harbour").unwrap();
    let king = s.pc.add_record(&world, "Orhun").unwrap();
    Starred {
        s,
        world,
        campaign,
        town,
        king,
    }
}

fn stars(store: &Store, scope: Scope) -> Vec<Id> {
    store.view(scope, Viewer::Owner).unwrap().starred().unwrap()
}

#[test]
fn a_world_and_its_campaign_have_stars_of_their_own() {
    let mut x = sample();
    let (world, campaign) = (Scope::World(&x.world), Scope::Campaign(&x.campaign));
    let pc = &mut x.s.pc;
    pc.set_star(world, &x.town, true).unwrap();
    pc.set_star(world, &x.town, true).unwrap();
    pc.set_star(campaign, &x.king, true).unwrap();
    assert_eq!(stars(pc, world), [x.town.clone()]);
    assert_eq!(stars(pc, campaign), [x.king.clone()]);
    // It changes nothing in the world, and players do not hear of it.
    assert!(pc.proposals(&x.campaign).unwrap().is_empty());
    let players = pc.view(world, Viewer::Player).unwrap();
    assert!(players.starred().unwrap().is_empty());

    pc.set_star(world, &x.town, false).unwrap();
    pc.set_star(world, &x.king, false).unwrap();
    assert!(stars(pc, world).is_empty());
    assert_eq!(stars(pc, campaign), [x.king.clone()]);
    pc.set_star(world, &x.town, true).unwrap();
    assert_eq!(stars(pc, world), [x.town.clone()]);
    assert!(pc.set_star(world, &x.campaign, true).is_err());
}

#[test]
fn a_star_goes_and_returns_with_its_record() {
    let mut x = sample();
    let world = Scope::World(&x.world);
    let pc = &mut x.s.pc;
    pc.set_star(world, &x.town, true).unwrap();
    pc.delete(&x.town).unwrap();
    assert!(stars(pc, world).is_empty());
    pc.restore_from_trash(&x.town).unwrap();
    assert_eq!(stars(pc, world), [x.town.clone()]);
}

#[test]
fn the_same_star_from_two_computers_is_one() {
    let mut x = sample();
    let world = Scope::World(&x.world);
    done(x.s.pc.sync(&x.s.cloud));
    done(x.s.mac.sync(&x.s.cloud));
    for computer in [&mut x.s.pc, &mut x.s.mac] {
        computer.set_star(world, &x.town, true).unwrap();
    }
    done(x.s.pc.sync(&x.s.cloud));
    // Both say the same, so there is nothing to choose.
    done(x.s.mac.sync(&x.s.cloud));
    done(x.s.pc.sync(&x.s.cloud));
    for computer in [&x.s.pc, &x.s.mac] {
        assert_eq!(stars(computer, world), [x.town.clone()]);
    }
}

#[test]
fn the_star_of_a_joined_record_is_on_the_one_that_stays() {
    let mut x = sample();
    let (world, campaign) = (Scope::World(&x.world), Scope::Campaign(&x.campaign));
    let pc = &mut x.s.pc;
    pc.set_star(world, &x.town, true).unwrap();
    pc.set_star(world, &x.king, true).unwrap();
    pc.set_star(campaign, &x.king, true).unwrap();
    pc.join(&x.world, &x.town, &x.king).unwrap();
    assert_eq!(stars(pc, world), [x.town.clone()]);
    assert_eq!(stars(pc, campaign), [x.town.clone()]);
}
