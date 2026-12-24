//! Question 3: what happens to other campaigns when a campaign's difference
//! becomes part of the world?

mod common;
use common::*;
use world_builder_core::campaign::ProposedChange;
use world_builder_core::*;

struct Sample {
    s: Setup,
    world: String,
    king: String,
    fate: String,
    /// Keeps differences; the one that changes things.
    main: String,
    /// Keeps differences and has not touched the king.
    second: String,
    direct: String,
    copy: String,
}

fn sample() -> Sample {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let king = s.pc.add_record(&world, "King Orhun").unwrap();
    let fate = s.pc.add_section(&king, "Fate", "Alive.").unwrap();
    let mut campaign = |name, mode| s.pc.add_campaign(&world, name, mode).unwrap();
    let main = campaign("Main", CampaignMode::KeepDifferences);
    let second = campaign("Second", CampaignMode::KeepDifferences);
    let direct = campaign("Direct", CampaignMode::ChangeWorld);
    let copy = campaign("Copy", CampaignMode::SeparateCopy);
    Sample {
        s,
        world,
        king,
        fate,
        main,
        second,
        direct,
        copy,
    }
}

fn copied_fate(x: &Sample) -> String {
    let copies = x.s.pc.campaign_records(&x.copy).unwrap();
    let king = copies
        .iter()
        .find(|r| matches!(&r.body, Body::Record { copy_of: Some(id), .. } if *id == x.king))
        .unwrap();
    x.s.pc.children("section", &king.id).unwrap()[0].id.clone()
}

#[test]
fn a_difference_stays_in_its_campaign() {
    let mut x = sample();
    x.s.pc.set_campaign_text(&x.main, &x.fate, "Dead.").unwrap();
    assert_eq!(x.s.pc.campaign_text(&x.main, &x.fate).unwrap(), "Dead.");
    assert_eq!(x.s.pc.campaign_text(&x.second, &x.fate).unwrap(), "Alive.");
    assert_eq!(x.s.pc.text(&x.fate).unwrap(), "Alive.");
}

#[test]
fn approval_changes_the_world_and_the_campaigns_that_follow_it() {
    let mut x = sample();
    x.s.pc.set_campaign_text(&x.main, &x.fate, "Dead.").unwrap();
    let proposals = x.s.pc.proposals(&x.main).unwrap();
    assert_eq!(proposals.len(), 1);
    let p = &proposals[0];
    assert_eq!(
        p.change,
        ProposedChange::Text {
            before: "Alive.".into(),
            after: "Dead.".into()
        }
    );
    assert!(!p.world_changed_since);
    // The user is told which other campaigns this reaches.
    let mut told = p.also_changes.clone();
    told.sort();
    let mut expected = vec![x.second.clone(), x.direct.clone()];
    expected.sort();
    assert_eq!(told, expected);

    x.s.pc.approve(&proposals, &[]).unwrap();
    assert_eq!(x.s.pc.text(&x.fate).unwrap(), "Dead.");
    for campaign in [&x.main, &x.second, &x.direct] {
        assert_eq!(x.s.pc.campaign_text(campaign, &x.fate).unwrap(), "Dead.");
    }
    assert_eq!(x.s.pc.text(&copied_fate(&x)).unwrap(), "Alive.");
    assert!(x.s.pc.proposals(&x.main).unwrap().is_empty());
}

#[test]
fn a_running_campaign_can_keep_the_old_text() {
    let mut x = sample();
    x.s.pc.set_campaign_text(&x.main, &x.fate, "Dead.").unwrap();
    let proposals = x.s.pc.proposals(&x.main).unwrap();
    x.s.pc
        .approve(&proposals, std::slice::from_ref(&x.second))
        .unwrap();
    assert_eq!(x.s.pc.text(&x.fate).unwrap(), "Dead.");
    assert_eq!(x.s.pc.campaign_text(&x.second, &x.fate).unwrap(), "Alive.");
}

#[test]
fn a_campaign_with_its_own_text_keeps_it_and_is_warned() {
    let mut x = sample();
    x.s.pc.set_campaign_text(&x.main, &x.fate, "Dead.").unwrap();
    x.s.pc
        .set_campaign_text(&x.second, &x.fate, "Missing.")
        .unwrap();
    let proposals = x.s.pc.proposals(&x.main).unwrap();
    assert!(!proposals[0].also_changes.contains(&x.second));
    x.s.pc.approve(&proposals, &[]).unwrap();
    assert_eq!(
        x.s.pc.campaign_text(&x.second, &x.fate).unwrap(),
        "Missing."
    );
    // Approving this one now would overwrite the new world text.
    let later = x.s.pc.proposals(&x.second).unwrap();
    assert!(later[0].world_changed_since);
}

#[test]
fn approval_applies_only_what_was_shown() {
    let mut x = sample();
    x.s.pc.set_campaign_text(&x.main, &x.fate, "Dead.").unwrap();
    let shown = x.s.pc.proposals(&x.main).unwrap();
    x.s.pc.set_text(&x.fate, "Alive but ill.").unwrap();
    assert!(x.s.pc.approve(&shown, &[]).is_err());
    assert_eq!(x.s.pc.text(&x.fate).unwrap(), "Alive but ill.");
}

#[test]
fn several_changes_are_approved_together_or_not_at_all() {
    let mut x = sample();
    x.s.pc.set_campaign_text(&x.main, &x.fate, "Dead.").unwrap();
    let ship =
        x.s.pc
            .add_campaign_record(&x.main, "The Grey Heron")
            .unwrap();
    let shown = x.s.pc.proposals(&x.main).unwrap();
    assert_eq!(shown.len(), 2);
    x.s.pc.delete(&ship).unwrap();
    assert!(x.s.pc.approve(&shown, &[]).is_err());
    assert_eq!(x.s.pc.text(&x.fate).unwrap(), "Alive.");
    x.s.pc.restore_from_trash(&ship).unwrap();
    x.s.pc.approve(&shown, &[]).unwrap();
    assert_eq!(x.s.pc.text(&x.fate).unwrap(), "Dead.");
    assert!(matches!(
        x.s.pc.get(&ship).unwrap().body,
        Body::Record { canon: true, .. }
    ));
}

#[test]
fn a_new_campaign_record_is_shown_in_the_world_as_not_yet_canon() {
    let mut x = sample();
    let ship =
        x.s.pc
            .add_campaign_record(&x.main, "The Grey Heron")
            .unwrap();
    let in_world = x.s.pc.world_records(&x.world).unwrap();
    let shown = in_world.iter().find(|r| r.id == ship).unwrap();
    assert!(
        matches!(&shown.body, Body::Record { canon: false, campaign: Some(c), .. } if *c == x.main)
    );
    let sees = |campaign: &str| {
        x.s.pc
            .campaign_records(campaign)
            .unwrap()
            .iter()
            .any(|r| r.id == ship)
    };
    assert!(sees(&x.main));
    assert!(!sees(&x.second) && !sees(&x.copy));
}

#[test]
fn a_direct_campaign_changes_the_world_at_once() {
    let mut x = sample();
    x.s.pc
        .set_campaign_text(&x.direct, &x.fate, "Crowned again.")
        .unwrap();
    assert_eq!(x.s.pc.text(&x.fate).unwrap(), "Crowned again.");
    assert_eq!(
        x.s.pc.campaign_text(&x.main, &x.fate).unwrap(),
        "Crowned again."
    );
}

#[test]
fn a_separate_copy_and_the_world_do_not_touch_each_other() {
    let mut x = sample();
    let copied = copied_fate(&x);
    x.s.pc
        .set_campaign_text(&x.copy, &copied, "Exiled.")
        .unwrap();
    assert_eq!(x.s.pc.text(&x.fate).unwrap(), "Alive.");
    x.s.pc.set_text(&x.fate, "Dead.").unwrap();
    assert_eq!(x.s.pc.text(&copied).unwrap(), "Exiled.");
    assert!(x.s.pc.set_campaign_text(&x.copy, &x.fate, "No.").is_err());
    // The copies do not show up in the world a second time.
    assert_eq!(x.s.pc.world_records(&x.world).unwrap().len(), 1);
}

#[test]
fn the_same_campaign_edited_on_both_computers_gives_one_difference() {
    let mut x = sample();
    x.s.sync_both();
    x.s.pass(HOUR);
    x.s.pc.set_campaign_text(&x.main, &x.fate, "Dead.").unwrap();
    x.s.pass(MINUTE);
    x.s.mac
        .set_campaign_text(&x.main, &x.fate, "Dead, buried in the hills.")
        .unwrap();
    done(x.s.pc.sync(&x.s.cloud));
    let q = asked(x.s.mac.sync(&x.s.cloud));
    assert_eq!(q.changed_on_both.len(), 1);
    done(x.s.mac.answer(&x.s.cloud, &q, Choice::Merge));
    x.s.sync_both();
    assert_eq!(x.s.pc.proposals(&x.main).unwrap().len(), 1);
    assert_eq!(
        x.s.pc.campaign_text(&x.main, &x.fate).unwrap(),
        "Dead, buried in the hills."
    );
}

#[test]
fn approving_here_while_the_world_is_edited_there_is_a_conflict() {
    let mut x = sample();
    x.s.pc.set_campaign_text(&x.main, &x.fate, "Dead.").unwrap();
    x.s.sync_both();
    x.s.pass(HOUR);
    let shown = x.s.pc.proposals(&x.main).unwrap();
    x.s.pc.approve(&shown, &[]).unwrap();
    x.s.mac.set_text(&x.fate, "Alive but ill.").unwrap();
    done(x.s.pc.sync(&x.s.cloud));
    let q = asked(x.s.mac.sync(&x.s.cloud));
    assert_eq!(q.changed_on_both, vec![x.fate.clone()]);
}
