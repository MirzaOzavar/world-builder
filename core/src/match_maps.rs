//! Making a map the same in the world and in one of its campaigns, in either direction.
//!
//! What a campaign changes on a map of the world stays in the campaign, and how a map is
//! shaped is never proposed for approval. Here the user takes all of it over at once, or
//! only some parts. What belongs to the campaign alone stays there in both directions.

use crate::campaign::{ARRANGEMENT, changed_fields, departure, is_whole, overlay, visibility_of};
use crate::model::{Body, CampaignMode, Change, Home, Id, Standing, id_for};
use crate::store::Store;
use crate::view::{Mark, Scope, Shown, View, Viewer};
use crate::{Error, MapPage, Result};
use std::collections::{BTreeMap, BTreeSet};

/// What can be taken over by itself.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum MapPart {
    /// The drawing, and how wide the land on it is.
    Picture,
    /// Mountains and plains. They are in one file with the forests.
    Heights,
    Forests,
    /// What is land, sea and fresh water.
    Water,
    Roads,
    Pins,
    Political,
    /// How it looks in 3D.
    Looks,
}

impl MapPart {
    pub const ALL: [MapPart; 8] = [
        MapPart::Picture,
        MapPart::Heights,
        MapPart::Forests,
        MapPart::Water,
        MapPart::Roads,
        MapPart::Pins,
        MapPart::Political,
        MapPart::Looks,
    ];
}

/// What the user wants to be the same.
#[derive(Debug, Clone)]
pub struct Matching {
    pub map: Id,
    /// The world becomes like the campaign, or else the campaign like the world.
    pub to_world: bool,
    pub parts: BTreeSet<MapPart>,
    /// The file with the heights of one map and the forests of the other, for when only
    /// one of the two is taken over. The window mixes them.
    pub mixed: Option<String>,
}

/// How many pins, roads or political maps another look at the map shows.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Counts {
    pub added: usize,
    pub changed: usize,
    pub removed: usize,
    /// Those that the campaign only proposed, and that now are a part of the world.
    pub accepted: usize,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Matched {
    /// The map that is changed, as it was and as it is now.
    pub before: MapPage,
    pub after: MapPage,
    pub counts: BTreeMap<MapPart, Counts>,
    /// Pins that stay only in the campaign, because their record is not a part of the
    /// world.
    pub stay: Vec<String>,
    /// Other campaigns that see another map now.
    pub others: Vec<Id>,
}

/// What is to be done with one item.
enum Step {
    Accept,
    Change { world: Body, after: Body },
    Remove,
    Campaign { world: Body, after: Body },
    BringBack,
}

const KINDS: [(MapPart, &str); 3] = [
    (MapPart::Political, "political_map"),
    // A road needs its pins.
    (MapPart::Pins, "pin"),
    (MapPart::Roads, "road"),
];

impl Store {
    /// Makes a map the same in a campaign and in its world, as far as the user wants it.
    /// With [`Store::tried`] it only tells what that would do.
    pub fn match_map(&mut self, campaign: &str, wish: &Matching) -> Result<Matched> {
        self.atomically(|s| {
            let (world, mode) = s.mode(campaign)?;
            if mode == CampaignMode::SeparateCopy {
                return Err(Error::NotAllowed(
                    "this campaign has maps of its own, which are not those of the world".into(),
                ));
            }
            let target = match wish.to_world {
                true => Scope::World(&world),
                false => Scope::Campaign(campaign),
            };
            let before = s.view(target, Viewer::Owner)?.map(&wish.map)?;
            let others_before = s.seen_by_others(&world, campaign, &wish.map)?;
            let steps = s.step_for_map(campaign, &world, wish)?;
            s.take_step(campaign, &wish.map, steps)?;
            for (part, kind) in KINDS {
                if !wish.parts.contains(&part) {
                    continue;
                }
                for (item, step) in s.steps_for(campaign, &world, wish, kind)? {
                    s.take_step(campaign, &item, Some(step))?;
                }
            }
            let after = s.view(target, Viewer::Owner)?.map(&wish.map)?;
            let others_after = s.seen_by_others(&world, campaign, &wish.map)?;
            Ok(Matched {
                counts: counts(&before, &after)?,
                stay: match wish.parts.contains(&MapPart::Pins) {
                    true => s.stay(campaign, &world, &wish.map)?,
                    false => vec![],
                },
                others: others_before
                    .into_iter()
                    .filter(|(id, page)| others_after.get(id) != Some(page))
                    .map(|(id, _)| id)
                    .collect(),
                before,
                after,
            })
        })
    }

    /// The map as the other campaigns of the world have it.
    fn seen_by_others(
        &self,
        world: &str,
        campaign: &str,
        map: &str,
    ) -> Result<BTreeMap<Id, Vec<(Id, Body)>>> {
        let mut found = BTreeMap::new();
        for other in self.children("campaign", world)? {
            if other.id == campaign {
                continue;
            }
            let view = self.view(Scope::Campaign(&other.id), Viewer::Owner)?;
            if view.item(map)?.is_none() {
                continue;
            }
            let page = view.map(map)?;
            let all = [page.map].into_iter().chain(page.political);
            let all = all.chain(page.pins.into_iter().map(|p| p.pin));
            let all = all.chain(page.roads.into_iter().map(|r| r.road));
            found.insert(other.id, all.map(|x| (x.id, x.body)).collect());
        }
        Ok(found)
    }

    /// What is on the map itself and not one by one: its shape, its water, its look.
    fn step_for_map(&self, campaign: &str, world: &str, wish: &Matching) -> Result<Option<Step>> {
        let world = self.view(Scope::World(world), Viewer::Owner)?;
        let world = world.need_placed(&wish.map)?;
        if is_only_in_campaign(&world.body) {
            return Err(Error::NotAllowed(
                "this map is not a part of the world yet".into(),
            ));
        }
        let own = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
        let own = own.need_placed(&wish.map)?;
        let (from, to) = match wish.to_world {
            true => (&own.body, &world.body),
            false => (&world.body, &own.body),
        };
        let after = with_parts(to, from, wish)?;
        if after == *to {
            return Ok(None);
        }
        let world = world.body;
        Ok(Some(match wish.to_world {
            true => Step::Change { world, after },
            false => Step::Campaign { world, after },
        }))
    }

    /// The same for what lies on the map.
    fn steps_for(
        &self,
        campaign: &str,
        world: &str,
        wish: &Matching,
        kind: &str,
    ) -> Result<Vec<(Id, Step)>> {
        let in_world = self.view(Scope::World(world), Viewer::Owner)?;
        let own = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
        let mut steps = vec![];
        for item in self.children(kind, &wish.map)? {
            let here = own.placed(&item.id)?;
            if is_only_in_campaign(&item.body) {
                // The world shows what is proposed already. Nothing has to be taken away.
                if wish.to_world
                    && here.is_some()
                    && is_proposed_by(&item.body, campaign)
                    && can_be_in_world(&in_world, &item.body)?
                {
                    steps.push((item.id, Step::Accept));
                }
                continue;
            }
            let Some(there) = in_world.placed(&item.id)? else {
                continue;
            };
            let world = there.body;
            let Some(here) = here else {
                // If only its record or a pin was taken out, it is not about the map.
                if self.took_out(campaign, &item.id)? {
                    steps.push((
                        item.id,
                        match wish.to_world {
                            true => Step::Remove,
                            false => Step::BringBack,
                        },
                    ));
                }
                continue;
            };
            let here = here.body;
            if !can_be_in_world(&in_world, &here)? {
                continue;
            }
            let (from, to) = match wish.to_world {
                true => (&here, &world),
                false => (&world, &here),
            };
            let after = like(to, from)?;
            if after == *to {
                continue;
            }
            steps.push((
                item.id,
                match wish.to_world {
                    true => Step::Change { world, after },
                    false => Step::Campaign { world, after },
                },
            ));
        }
        Ok(steps)
    }

    fn take_step(&mut self, campaign: &str, item: &str, step: Option<Step>) -> Result<()> {
        let difference = id_for("difference", campaign, item);
        match step {
            None => Ok(()),
            Some(Step::Accept) => self.approve_new(item, &[], &[]),
            Some(Step::Change { world, after }) => {
                self.change_world(item, &world, &after, &[&campaign.to_string()])
            }
            Some(Step::Remove) => {
                self.delete(item)?;
                self.delete(&difference)
            }
            Some(Step::Campaign { world, after }) => {
                let earlier = self.departure_of(campaign, item)?;
                let now = departure(earlier.as_ref(), &world, &after)?;
                self.save_departure(campaign, item, now, false)
            }
            Some(Step::BringBack) => self.delete(&difference),
        }
    }

    /// Whether the campaign took this very item out.
    fn took_out(&self, campaign: &str, item: &str) -> Result<bool> {
        let difference = self.get_any(&id_for("difference", campaign, item))?;
        Ok(difference.is_some_and(|d| {
            !d.deleted
                && matches!(
                    d.body,
                    Body::Difference {
                        change: Change::Removed,
                        ..
                    }
                )
        }))
    }

    /// Names of the pins that only the campaign has after all.
    fn stay(&self, campaign: &str, world: &str, map: &str) -> Result<Vec<String>> {
        let in_world = self.view(Scope::World(world), Viewer::Owner)?;
        let mut names = vec![];
        for row in self
            .view(Scope::Campaign(campaign), Viewer::Owner)?
            .map(map)?
            .pins
        {
            let own = is_only_in_campaign(&self.get(&row.pin.id)?.body);
            if own || !can_be_in_world(&in_world, &row.pin.body)? {
                names.push(row.label);
            }
        }
        names.sort();
        Ok(names)
    }
}

fn is_only_in_campaign(body: &Body) -> bool {
    matches!(body.home(), Some(Home::Campaign { standing, .. }) if *standing != Standing::Canon)
}

fn is_proposed_by(body: &Body, by: &str) -> bool {
    matches!(body.home(), Some(Home::Campaign { campaign, standing: Standing::Proposed })
        if campaign == by)
}

/// Whether everything that an item leads to is a part of the world.
fn can_be_in_world(world: &View, body: &Body) -> Result<bool> {
    for (id, kind) in body.refs() {
        if !is_whole(kind) {
            continue;
        }
        match world.placed(id)? {
            Some(whole) if !is_only_in_campaign(&whole.body) => {}
            _ => return Ok(false),
        }
    }
    Ok(true)
}

/// `to` with everything that `from` says. Its place in a list stays. Players never see more
/// than before: if other content came, the more private of the two is taken.
fn like(to: &Body, from: &Body) -> Result<Body> {
    let mut now = overlay(to, to, from)?;
    if let (Some(now), Some(before)) = (now.position_mut(), to.position()) {
        *now = before;
    }
    let content = changed_fields(to, &now)?
        .iter()
        .any(|f| !ARRANGEMENT.contains(&f.as_str()));
    if let (Some(now), Some(before)) = (visibility_of(&mut now), to.visibility()) {
        *now = match content {
            true => (*now).min(before),
            false => before,
        };
    }
    Ok(now)
}

/// The same for the chosen parts of the map itself.
fn with_parts(to: &Body, from: &Body, wish: &Matching) -> Result<Body> {
    let mut now = to.clone();
    let (
        Body::Map {
            image,
            size,
            relief,
            coast,
            pin_size,
            styles,
            painted,
            ..
        },
        Body::Map {
            image: its_image,
            size: its_size,
            relief: its_relief,
            coast: its_coast,
            pin_size: its_pin_size,
            styles: its_styles,
            painted: its_painted,
            ..
        },
    ) = (&mut now, from)
    else {
        return Err(Error::NotFound(format!("map {}", wish.map)));
    };
    for part in &wish.parts {
        match part {
            MapPart::Picture => {
                image.clone_from(its_image);
                *size = *its_size;
            }
            MapPart::Heights | MapPart::Forests => {
                let other = match part {
                    MapPart::Heights => MapPart::Forests,
                    _ => MapPart::Heights,
                };
                if wish.parts.contains(&other) {
                    relief.clone_from(its_relief);
                } else if wish.mixed.is_some() {
                    relief.clone_from(&wish.mixed);
                } else if relief != its_relief {
                    return Err(Error::NotAllowed(
                        "heights and forests of two maps have to be mixed first".into(),
                    ));
                }
            }
            MapPart::Water => coast.clone_from(its_coast),
            MapPart::Pins => *pin_size = *its_pin_size,
            MapPart::Looks => {
                styles.clone_from(its_styles);
                painted.clone_from(its_painted);
            }
            MapPart::Roads | MapPart::Political => {}
        }
    }
    // Another drawing can show what players should not see.
    like(to, &now)
}

fn counts(before: &MapPage, after: &MapPage) -> Result<BTreeMap<MapPart, Counts>> {
    let pins = |page: &MapPage| page.pins.iter().map(|p| p.pin.clone()).collect();
    let roads = |page: &MapPage| page.roads.iter().map(|r| r.road.clone()).collect();
    let all: [(MapPart, Vec<Shown>, Vec<Shown>); 3] = [
        (MapPart::Pins, pins(before), pins(after)),
        (MapPart::Roads, roads(before), roads(after)),
        (
            MapPart::Political,
            before.political.clone(),
            after.political.clone(),
        ),
    ];
    let mut found = BTreeMap::new();
    for (part, before, after) in all {
        let mut counts = Counts::default();
        let mut known: BTreeMap<Id, Shown> =
            before.into_iter().map(|x| (x.id.clone(), x)).collect();
        for now in after {
            let Some(then) = known.remove(&now.id) else {
                counts.added += 1;
                continue;
            };
            if !changed_fields(&then.body, &now.body)?.is_empty() {
                counts.changed += 1;
            } else if matches!(
                (&then.mark, &now.mark),
                (Mark::NotYetCanon(_), Mark::From(_))
            ) {
                counts.accepted += 1;
            }
        }
        counts.removed = known.len();
        if counts != Counts::default() {
            found.insert(part, counts);
        }
    }
    Ok(found)
}
