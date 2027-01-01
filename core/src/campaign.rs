//! Campaigns: how each mode writes, what a campaign says instead of the world,
//! and the one approval step that lets its changes into the world (design
//! document, 5 and 6.7).

use crate::defaults::{CAMPAIGN_CATEGORIES, category_id};
use crate::headings::heading_id;
use crate::model::{
    Body, CampaignMode, Change, Content, Home, Id, Item, Progress, Standing, Visibility, id_for,
    new_id,
};
use crate::players::Audience;
use crate::store::Store;
use crate::view::{Named, Scope, Shown, View, Viewer};
use crate::{Error, Result, index};
use serde_json::{Map, Value};
use std::collections::{BTreeMap, HashMap};

// ---- comparing versions of an item ----------------------------------------------

type Fields = Map<String, Value>;

/// What says where an item belongs. A campaign cannot change these.
const FIXED: [&str; 4] = ["kind", "home", "created", "copy_of"];
/// Changing only these is arrangement. It is not something to approve.
pub(crate) const ARRANGEMENT: [&str; 11] = [
    "visibility",
    "position",
    "tab",
    "relief",
    "coast",
    "size",
    "pin_size",
    "styles",
    "painted",
    "style",
    "lettering",
];

fn fields(body: &Body) -> Result<Fields> {
    match serde_json::to_value(body)? {
        Value::Object(fields) => Ok(fields),
        _ => unreachable!("a body is always written as an object"),
    }
}

fn body(fields: Fields) -> Result<Body> {
    Ok(serde_json::from_value(Value::Object(fields))?)
}

/// The parts of an item in which `version` departs from `base`.
pub(crate) fn changed_fields(base: &Body, version: &Body) -> Result<Vec<String>> {
    let (base, version) = (fields(base)?, fields(version)?);
    Ok(version
        .into_iter()
        .filter(|(key, value)| !FIXED.contains(&key.as_str()) && base.get(key) != Some(value))
        .map(|(key, _)| key)
        .collect())
}

/// `onto` with everything in which `version` departs from `base`. This gives
/// the campaign's version of an item: what the campaign did not touch follows
/// the world, also when the world changes later.
pub(crate) fn overlay(onto: &Body, base: &Body, version: &Body) -> Result<Body> {
    let mut result = fields(onto)?;
    let own = fields(version)?;
    for key in changed_fields(base, version)? {
        result.insert(key.clone(), own[&key].clone());
    }
    body(result)
}

/// The campaign's version and the world version it departs from.
pub(crate) struct Departure {
    base: Body,
    instead: Body,
}

/// What must be stored so that the campaign shows `target` while the world has
/// `world`. Nothing, if they are the same. An older departure keeps its base,
/// which tells later that the world has moved on since.
pub(crate) fn departure(
    earlier: Option<&Departure>,
    world: &Body,
    target: &Body,
) -> Result<Option<Departure>> {
    let changed = changed_fields(world, target)?;
    if changed.is_empty() {
        return Ok(None);
    }
    let (mut base, mut instead) = (fields(world)?, fields(world)?);
    let target = fields(target)?;
    let earlier = match earlier {
        Some(d) => Some((changed_fields(&d.base, &d.instead)?, fields(&d.base)?)),
        None => None,
    };
    for key in changed {
        if let Some((claimed, old)) = &earlier
            && claimed.contains(&key)
            && old[&key] != target[&key]
        {
            base.insert(key.clone(), old[&key].clone());
        }
        instead.insert(key.clone(), target[&key].clone());
    }
    Ok(Some(Departure {
        base: body(base)?,
        instead: body(instead)?,
    }))
}

// ---- approval ----------------------------------------------------------------------

/// What the user sees before approving one campaign change for the world.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Proposal {
    /// The campaign's item, or its difference.
    pub item: Id,
    /// The record it is about.
    pub about: Named,
    pub change: Proposed,
    /// The world was edited after the campaign wrote this, so approving would
    /// replace something the campaign never saw.
    pub world_changed_since: bool,
    /// Campaigns whose view of the world changes with this approval.
    pub also_changes: Vec<Id>,
}

// Few of these exist at a time, so their size does not matter.
#[allow(clippy::large_enum_variant)]
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Proposed {
    /// Something the campaign added, with the parts that belong to it.
    New { body: Body, parts: Vec<Id> },
    /// `after` is never more open to players than `before`.
    Edit { before: Body, after: Body },
    /// The campaign removed it. Approving moves it to the trash.
    Remove { body: Body },
}

/// A role in a campaign, such as "The Salt Road: Side Characters".
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CampaignLabel {
    pub campaign: Id,
    pub campaign_name: String,
    /// Names of the campaign's category and those above it, the main one first.
    pub categories: Vec<String>,
}

/// A session's own page, beside the characters, places and encounters in it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SessionPage {
    pub session: crate::view::Page,
    pub beside: Vec<crate::view::Page>,
}

fn home_of(body: &mut Body) -> Option<&mut Home> {
    match body {
        Body::Record { home, .. }
        | Body::Name { home, .. }
        | Body::Section { home, .. }
        | Body::Link { home, .. }
        | Body::Event { home, .. }
        | Body::Map { home, .. }
        | Body::PoliticalMap { home, .. }
        | Body::Picture { home, .. }
        | Body::Pin { home, .. }
        | Body::Road { home, .. } => Some(home),
        _ => None,
    }
}

pub(crate) fn visibility_of(body: &mut Body) -> Option<&mut Visibility> {
    match body {
        Body::Name { visibility, .. }
        | Body::Section { visibility, .. }
        | Body::Link { visibility, .. }
        | Body::Event { visibility, .. }
        | Body::Map { visibility, .. }
        | Body::PoliticalMap { visibility, .. }
        | Body::Picture { visibility, .. }
        | Body::Pin { visibility, .. }
        | Body::Road { visibility, .. } => Some(visibility),
        _ => None,
    }
}

/// The kinds of items that others are a part of, or lead to.
pub(crate) fn is_whole(kind: &str) -> bool {
    matches!(kind, "record" | "map" | "pin")
}

const PARTS: [&str; 5] = ["name", "section", "event", "map", "picture"];

impl Store {
    // ---- making a campaign ------------------------------------------------------

    /// Makes a campaign with its default workspace. The mode is a required
    /// choice and stays as it is.
    pub fn create_campaign(&mut self, world: &str, name: &str, mode: CampaignMode) -> Result<Id> {
        self.atomically(|s| {
            let campaign = s.add(Body::Campaign {
                world: world.into(),
                name: name.into(),
                mode,
            })?;
            for (i, (name, maps_to, below)) in CAMPAIGN_CATEGORIES.iter().enumerate() {
                let maps_to = maps_to
                    .map(|key| category_id(world, key))
                    .filter(|id| s.get(id).is_ok());
                let parent =
                    s.add_default_category(world, Some(&campaign), None, name, i, maps_to)?;
                for (i, name) in below.iter().enumerate() {
                    s.add_default_category(world, Some(&campaign), Some(&parent), name, i, None)?;
                }
            }
            if mode == CampaignMode::SeparateCopy {
                s.copy_world(world, &campaign)?;
            }
            Ok(campaign)
        })
    }

    /// Copies what is part of the world now. What other campaigns only propose
    /// is left out.
    fn copy_world(&mut self, world: &str, campaign: &str) -> Result<()> {
        let part_of_world = |body: &Body| {
            !matches!(
                body.home(),
                Some(Home::Campaign {
                    standing: Standing::Proposed | Standing::Own,
                    ..
                })
            )
        };
        let mut originals: Vec<Item> = vec![];
        let mut copies: HashMap<Id, Id> = HashMap::new();
        {
            let view = self.view(Scope::World(world), Viewer::Owner)?;
            for kind in [
                "record",
                "map",
                "political_map",
                "name",
                "section",
                "event",
                "picture",
                "link",
                "pin",
                "road",
            ] {
                for item in self.all(kind)? {
                    if part_of_world(&item.body) && view.placed(&item.id)?.is_some() {
                        copies.insert(item.id.clone(), new_id());
                        originals.push(item);
                    }
                }
            }
            // A part of the world on a record that is not: it has no place in
            // the copy either, nor has what leads to it. Those come after it.
            originals.retain(|item| {
                let refs = item.body.refs();
                let missing = refs
                    .iter()
                    .any(|(id, kind)| is_whole(kind) && !copies.contains_key(*id));
                let kept = matches!(item.body, Body::Record { .. }) || !missing;
                if !kept {
                    copies.remove(&item.id);
                }
                kept
            });
        }
        let copied = |id: &mut Id| *id = copies[id].clone();
        for item in originals {
            let mut body = item.body;
            match &mut body {
                Body::Record { copy_of, .. } => *copy_of = Some(item.id.clone()),
                Body::Section {
                    record, content, ..
                } => {
                    copied(record);
                    if let Content::Text(text) = content {
                        *text = index::with_targets(text, |id| copies.get(id).cloned());
                    }
                }
                Body::Name { record, .. }
                | Body::Event { record, .. }
                | Body::Map { record, .. }
                | Body::Picture { record, .. } => copied(record),
                Body::Link { from, to, .. } => {
                    copied(from);
                    copied(to);
                }
                Body::PoliticalMap { map, .. } => copied(map),
                Body::Pin { map, record, .. } => {
                    copied(map);
                    record.iter_mut().for_each(copied);
                }
                Body::Road { map, from, to, .. } => {
                    [map, from, to].into_iter().for_each(copied);
                }
                _ => {}
            }
            if let Some(home) = home_of(&mut body) {
                *home = Home::Campaign {
                    campaign: campaign.into(),
                    standing: Standing::Own,
                };
            }
            let copy = copies[&item.id].clone();
            self.put(&copy, &body)?;
            if matches!(body, Body::Record { .. }) {
                let heading = self.get_any(&heading_id(&item.id, None))?;
                if let Some(Body::Heading { heading, .. }) =
                    heading.filter(|h| !h.deleted).map(|h| h.body)
                {
                    let campaign = Some(campaign);
                    self.put(
                        &heading_id(&copy, campaign),
                        &Body::Heading {
                            record: copy.clone(),
                            campaign: campaign.map(String::from),
                            heading,
                        },
                    )?;
                }
                for membership in self.children("membership", &item.id)? {
                    let Body::Membership { category, .. } = &membership.body else {
                        continue;
                    };
                    // Its place in another campaign's workspace is not copied.
                    if matches!(
                        self.get_any(category)?.map(|c| c.body),
                        Some(Body::Category { campaign: None, .. })
                    ) {
                        self.set_category(&copy, category, true)?;
                    }
                }
            }
        }
        Ok(())
    }

    /// Makes a session with the next number, in the campaign's list of them.
    pub fn create_session(&mut self, campaign: &str, name: &str) -> Result<Id> {
        self.atomically(|s| {
            let (world, _) = s.mode(campaign)?;
            let mut last = 0;
            let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
            for session in s.all("session")? {
                if let Some(Body::Session { number, .. }) =
                    view.placed(&session.id)?.map(|x| x.body)
                {
                    last = last.max(number);
                }
            }
            let record = s.create(
                Scope::Campaign(campaign),
                Body::Record {
                    world,
                    name: name.into(),
                    template: None,
                    home: Home::World,
                    copy_of: None,
                    created: 0,
                },
                true,
            )?;
            s.put(
                &id_for("session", &record, ""),
                &Body::Session {
                    record: record.clone(),
                    number: last + 1,
                    played_on: None,
                    progress: Progress::Planned,
                },
            )?;
            let sessions = category_id(campaign, "campaign_chronicle/sessions");
            if s.get(&sessions).is_ok() {
                s.set_category(&record, &sessions, true)?;
            }
            Ok(record)
        })
    }

    /// Adds a place to the end of the party's way in a session. Both must be in
    /// the campaign.
    pub fn add_stop(&mut self, campaign: &str, session: &str, place: &str) -> Result<Id> {
        self.atomically(|s| {
            {
                let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
                view.need(session)?;
                view.need(place)?;
            }
            let mut body = Body::Stop {
                session: session.into(),
                place: place.into(),
                position: 0,
            };
            let end = s.next_position(&body)?;
            body.position_mut().into_iter().for_each(|p| *p = end);
            s.add(body)
        })
    }

    /// Marks a text as something the players of a campaign do not know, or that
    /// all or some of them learned, in a session or not. They see what they know and nothing else.
    pub fn set_secret(
        &mut self,
        campaign: &str,
        section: &str,
        known_to: Audience,
        learned_in: Option<&str>,
    ) -> Result<()> {
        let learned_in = learned_in.filter(|_| known_to != Audience::Nobody);
        self.atomically(|s| {
            {
                let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
                for item in [Some(section), learned_in].into_iter().flatten() {
                    view.need(item)?;
                }
            }
            s.put(
                &id_for("secret", campaign, section),
                &Body::Secret {
                    campaign: campaign.into(),
                    section: section.into(),
                    learned_in: learned_in.map(String::from),
                },
            )?;
            s.show_parts(Scope::Campaign(campaign), &[(section.into(), known_to)])
        })
    }

    /// The text is no longer a secret or clue of the campaign.
    pub fn forget_secret(&mut self, campaign: &str, section: &str) -> Result<()> {
        self.delete(&id_for("secret", campaign, section))
    }

    pub(crate) fn mode(&self, campaign: &str) -> Result<(Id, CampaignMode)> {
        match self.get(campaign)?.body {
            Body::Campaign { world, mode, .. } => Ok((world, mode)),
            _ => Err(Error::NotFound(format!("campaign {campaign}"))),
        }
    }

    // ---- writing in a world or campaign --------------------------------------------

    /// Adds a record or a part of one, from inside a world or campaign. Where
    /// it belongs follows from the campaign's mode, not from `body`.
    /// `only_here` keeps it in the campaign: it is never proposed to the world.
    pub fn create(&mut self, scope: Scope, body: Body, only_here: bool) -> Result<Id> {
        let id = new_id();
        self.create_as(&id, scope, body, only_here)?;
        Ok(id)
    }

    /// Like [`Store::create`], with an identity that is known before.
    pub(crate) fn create_as(
        &mut self,
        id: &str,
        scope: Scope,
        mut body: Body,
        only_here: bool,
    ) -> Result<()> {
        self.atomically(|s| {
            let (world, home) = s.home_for_new(scope, &body, only_here)?;
            s.check_calendar(&world, None, &body)?;
            match home_of(&mut body) {
                Some(place) => *place = home,
                None => {
                    return Err(Error::NotAllowed(format!(
                        "a {} belongs to no campaign",
                        body.kind()
                    )));
                }
            }
            if let Body::Record { created, .. } = &mut body {
                *created = s.corrected_now()?;
            }
            if body.position().is_some() {
                let end = s.next_position(&body)?;
                body.position_mut().into_iter().for_each(|p| *p = end);
            }
            s.put(id, &body)
        })
    }

    fn home_for_new(&self, scope: Scope, body: &Body, only_here: bool) -> Result<(Id, Home)> {
        let view = self.view(scope, Viewer::Owner)?;
        let mut home = match &view.campaign {
            None => Home::World,
            Some((campaign, mode)) => Home::Campaign {
                campaign: campaign.clone(),
                standing: match mode {
                    _ if only_here => Standing::Own,
                    CampaignMode::KeepDifferences => Standing::Proposed,
                    CampaignMode::ChangeWorld => Standing::Canon,
                    CampaignMode::SeparateCopy => Standing::Own,
                },
            },
        };
        if let Body::Record { world, .. } = body
            && *world != view.world
        {
            return Err(Error::NotAllowed("this is another world".into()));
        }
        // A part is never closer to the world than what it is a part of.
        for (id, kind) in body.refs() {
            if !is_whole(kind) {
                continue;
            }
            let whole = view.placed(id)?.ok_or(Error::NotFound(id.clone()))?;
            let Some(Home::Campaign { campaign, standing }) = whole.body.home() else {
                continue;
            };
            match &mut home {
                _ if *standing == Standing::Canon => {}
                Home::World => {
                    home = Home::Campaign {
                        campaign: campaign.clone(),
                        standing: *standing,
                    };
                }
                Home::Campaign {
                    campaign: own,
                    standing: mine,
                } => {
                    if own != campaign {
                        return Err(Error::NotAllowed(
                            "these belong to two campaigns; approve one for the world first".into(),
                        ));
                    }
                    if *mine != Standing::Own {
                        *mine = *standing;
                    }
                }
            }
        }
        Ok((view.world, home))
    }

    /// Changes an item from inside a world or campaign, the way the campaign's
    /// mode requires. `seen` is the item as the screen showed it, `new` as the
    /// user left it. Only what differs between the two is written, so an editor
    /// that was opened a while ago does not undo anything else.
    pub fn edit(&mut self, scope: Scope, id: &str, seen: &Body, new: &Body) -> Result<()> {
        self.edit_with(scope, id, (seen, new), false)
    }

    /// Like [`Store::edit`], for the editor's automatic saves.
    pub fn edit_while_typing(
        &mut self,
        scope: Scope,
        id: &str,
        seen: &Body,
        new: &Body,
    ) -> Result<()> {
        self.edit_with(scope, id, (seen, new), true)
    }

    fn edit_with(
        &mut self,
        scope: Scope,
        id: &str,
        (seen, new): (&Body, &Body),
        typing: bool,
    ) -> Result<()> {
        self.atomically(|s| {
            let (now, target, campaign) = {
                let view = s.view(scope, Viewer::Owner)?;
                let now = view.need_placed(id)?;
                if now.body.kind() != new.kind() || seen.kind() != new.kind() {
                    return Err(Error::NotAllowed(
                        "an item cannot become another kind of item".into(),
                    ));
                }
                let target = overlay(&now.body, seen, new)?;
                s.check_calendar(&view.world, Some(&now.body), &target)?;
                (now, target, view.keeps_difference(id)?)
            };
            let Some(campaign) = campaign else {
                return if typing {
                    s.put_while_typing(id, &target)
                } else {
                    s.put(id, &target)
                };
            };
            let world = s.get(id)?.body;
            let earlier = s.departure_of(&campaign, id)?;
            let mut target = target;
            let content_changed = changed_fields(&now.body, &target)?
                .iter()
                .any(|f| !ARRANGEMENT.contains(&f.as_str()));
            let visibility_changed = now.body.visibility() != target.visibility();
            if earlier.is_none() && content_changed && !visibility_changed {
                // The campaign's own words are new content: private at first.
                visibility_of(&mut target)
                    .into_iter()
                    .for_each(|v| *v = Visibility::Private);
            }
            let departure = departure(earlier.as_ref(), &world, &target)?;
            s.save_departure(&campaign, id, departure, typing)
        })
    }

    /// Takes an item out of a world or campaign. In a campaign that keeps
    /// differences the world still has it.
    pub fn remove(&mut self, scope: Scope, id: &str) -> Result<()> {
        self.atomically(|s| {
            let campaign = {
                let view = s.view(scope, Viewer::Owner)?;
                view.need_placed(id)?;
                view.keeps_difference(id)?
            };
            let Some(campaign) = campaign else {
                return s.delete(id);
            };
            let world_version = Box::new(s.get(id)?.body);
            s.put(
                &id_for("difference", &campaign, id),
                &Body::Difference {
                    campaign,
                    item: id.into(),
                    change: Change::Removed,
                    world_version,
                },
            )
        })
    }

    /// Undoes [`Store::remove`]. What the campaign said about the item before
    /// comes back too.
    pub fn bring_back(&mut self, scope: Scope, id: &str) -> Result<()> {
        let Scope::Campaign(campaign) = scope else {
            return self.restore_from_trash(id);
        };
        if self.get_any(id)?.is_none_or(|i| i.deleted) {
            return self.restore_from_trash(id);
        }
        let difference = id_for("difference", campaign, id);
        let versions = self.history(&difference)?;
        match versions.get(1).filter(|v| !v.deleted) {
            Some(before) => self.go_back_to(before),
            None => self.delete(&difference),
        }
    }

    /// Forgets what the campaign says about an item, so that it follows the
    /// world again.
    pub fn follow_world(&mut self, campaign: &str, item: &str) -> Result<()> {
        self.delete(&id_for("difference", campaign, item))
    }

    pub(crate) fn departure_of(&self, campaign: &str, item: &str) -> Result<Option<Departure>> {
        Ok(match self.get(&id_for("difference", campaign, item)) {
            Ok(Item {
                body:
                    Body::Difference {
                        change: Change::Instead(instead),
                        world_version,
                        ..
                    },
                ..
            }) => Some(Departure {
                base: *world_version,
                instead: *instead,
            }),
            Ok(_) | Err(Error::NotFound(_)) => None,
            Err(e) => return Err(e),
        })
    }

    /// A word was corrected in an item of the world, which was `old` before. What a
    /// campaign says instead was written with that in sight and still is: nobody has to
    /// look at it again.
    pub(crate) fn follow_correction(
        &mut self,
        difference: &Item,
        old: &Body,
        new: &Body,
        joined: &mut crate::Joined,
    ) -> Result<()> {
        let Body::Difference {
            campaign,
            item,
            change: Change::Instead(instead),
            world_version,
        } = &difference.body
        else {
            return Ok(());
        };
        let (old, new) = (fields(old)?, fields(new)?);
        let (mut base, mut own) = (fields(world_version)?, fields(instead)?);
        for (key, corrected) in new {
            if base.get(&key) != old.get(&key) || old.get(&key) == Some(&corrected) {
                continue;
            }
            // What the campaign left as it was follows the world.
            if own.get(&key) == base.get(&key) {
                own.insert(key.clone(), corrected.clone());
            }
            base.insert(key, corrected);
        }
        let (base, own) = (body(base)?, body(own)?);
        let same = changed_fields(&base, &own)?.is_empty();
        let now = Body::Difference {
            campaign: campaign.clone(),
            item: item.clone(),
            change: Change::Instead(Box::new(own)),
            world_version: Box::new(base),
        };
        if same || now != difference.body {
            self.join_change(joined, &difference.id, &now, same)?;
        }
        Ok(())
    }

    pub(crate) fn save_departure(
        &mut self,
        campaign: &str,
        item: &str,
        departure: Option<Departure>,
        typing: bool,
    ) -> Result<()> {
        let id = id_for("difference", campaign, item);
        let Some(departure) = departure else {
            return if self.get(&id).is_ok() {
                self.delete(&id)
            } else {
                Ok(())
            };
        };
        let body = Body::Difference {
            campaign: campaign.into(),
            item: item.into(),
            change: Change::Instead(Box::new(departure.instead)),
            world_version: Box::new(departure.base),
        };
        if typing {
            self.put_while_typing(&id, &body)
        } else {
            self.put(&id, &body)
        }
    }

    // ---- approval ------------------------------------------------------------------

    /// Everything in a campaign that could become part of the world.
    pub fn proposals(&self, campaign: &str) -> Result<Vec<Proposal>> {
        let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
        let mut found = vec![];
        for kind in [
            "record",
            "name",
            "section",
            "event",
            "map",
            "political_map",
            "picture",
            "pin",
            "road",
            "link",
        ] {
            for item in self.pointing_to(kind, campaign)? {
                found.extend(self.proposal(&view, &item)?);
            }
        }
        for item in self.children("difference", campaign)? {
            found.extend(self.proposal(&view, &item)?);
        }
        Ok(found)
    }

    /// One item of a campaign as a proposal, if it is something to approve.
    fn proposal(&self, view: &View, item: &Item) -> Result<Option<Proposal>> {
        let Some((own, _)) = &view.campaign else {
            return Ok(None);
        };
        let world_view = self.view(Scope::World(&view.world), Viewer::Owner)?;
        let proposed = |body: &Body| {
            matches!(body.home(), Some(Home::Campaign { campaign, standing: Standing::Proposed })
                if campaign == own)
        };
        let mut world_changed_since = false;
        let (subject, change) = match &item.body {
            Body::Difference {
                item: target,
                change,
                world_version,
                ..
            } => {
                let Some(world) = world_view.placed(target)? else {
                    return Ok(None); // It is in the trash.
                };
                let before = world.body;
                match change {
                    Change::Removed => {
                        // Its record or map is removed too: that says it all.
                        for (whole, kind) in before.refs() {
                            if is_whole(kind) && view.placed(whole)?.is_none() {
                                return Ok(None);
                            }
                        }
                        world_changed_since = before != **world_version;
                        (before.clone(), Proposed::Remove { body: before })
                    }
                    Change::Instead(instead) => {
                        if view.placed(target)?.is_none() {
                            return Ok(None);
                        }
                        let after = for_the_world(&before, world_version, instead)?;
                        if changed_fields(&before, &after)?
                            .iter()
                            .all(|f| ARRANGEMENT.contains(&f.as_str()))
                        {
                            return Ok(None);
                        }
                        let (then, now) = (fields(world_version)?, fields(&before)?);
                        world_changed_since = changed_fields(world_version, instead)?
                            .iter()
                            .any(|f| !ARRANGEMENT.contains(&f.as_str()) && then[f] != now[f]);
                        (before.clone(), Proposed::Edit { before, after })
                    }
                }
            }
            body if proposed(body) => {
                if view.placed(&item.id)?.is_none() {
                    return Ok(None);
                }
                // Parts of something that is itself proposed go with it.
                if !matches!(body, Body::Link { .. }) {
                    for (whole, kind) in body.refs() {
                        if is_whole(kind)
                            && self.get(whole).is_ok_and(|w| proposed(&w.body))
                            && !is_elsewhere(body, whole)
                        {
                            return Ok(None);
                        }
                    }
                }
                let parts = self.proposed_parts(item, &proposed)?;
                let body = body.clone();
                (body.clone(), Proposed::New { body, parts })
            }
            _ => return Ok(None),
        };
        let about = match &subject {
            Body::Record { name, .. } => Named {
                id: match &item.body {
                    Body::Difference { item, .. } => item.clone(),
                    _ => item.id.clone(),
                },
                name: name.clone(),
            },
            other => {
                let mut record = other.refs()[0].0.clone();
                if let Some(Body::Map { record: r, .. }) = view.placed(&record)?.map(|m| m.body) {
                    record = r;
                }
                Named {
                    name: view.name(&record)?.unwrap_or_default(),
                    id: record,
                }
            }
        };
        let mut also_changes = vec![];
        for other in self.children("campaign", &view.world)? {
            let Body::Campaign { mode, .. } = &other.body else {
                continue;
            };
            if other.id == *own || *mode == CampaignMode::SeparateCopy {
                continue;
            }
            if self.would_change(&other.id, item, &change)? {
                also_changes.push(other.id);
            }
        }
        Ok(Some(Proposal {
            item: item.id.clone(),
            about,
            change,
            world_changed_since,
            also_changes,
        }))
    }

    fn proposed_parts(&self, whole: &Item, proposed: &dyn Fn(&Body) -> bool) -> Result<Vec<Id>> {
        let mut parts = vec![];
        let kinds: &[&str] = match whole.body {
            Body::Record { .. } => &PARTS,
            Body::Map { .. } => &["political_map", "pin", "road"],
            _ => &[],
        };
        for kind in kinds {
            for part in self.children(kind, &whole.id)? {
                if proposed(&part.body) {
                    parts.extend(self.proposed_parts(&part, proposed)?);
                    parts.push(part.id);
                }
            }
        }
        Ok(parts)
    }

    /// Whether a campaign would see something else after this approval.
    fn would_change(&self, campaign: &str, item: &Item, change: &Proposed) -> Result<bool> {
        let (
            Body::Difference { item: target, .. },
            Proposed::Edit { .. } | Proposed::Remove { .. },
        ) = (&item.body, change)
        else {
            return Ok(true); // Something new in the world.
        };
        let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
        let Some(now) = view.placed(target)? else {
            return Ok(false);
        };
        let Proposed::Edit { after, .. } = change else {
            return Ok(true);
        };
        let then = match self.departure_of(campaign, target)? {
            Some(d) => overlay(after, &d.base, &d.instead)?,
            None => after.clone(),
        };
        Ok(then != now.body)
    }

    /// Applies proposals the user approved, all or none. Each must still be as
    /// it was shown. `keep_as_is` lists campaigns that go on without the
    /// change.
    pub fn approve(
        &mut self,
        campaign: &str,
        approved: &[Proposal],
        keep_as_is: &[Id],
    ) -> Result<()> {
        self.atomically(|s| {
            for shown in approved {
                let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
                if s.proposal(&view, &s.get(&shown.item)?)?.as_ref() != Some(shown) {
                    return Err(Error::NotAllowed(
                        "this changed after it was shown; look at it again".into(),
                    ));
                }
            }
            let mut in_order: Vec<_> = approved.iter().collect();
            // A link or part may need a record that is approved with it.
            in_order.sort_by_key(|p| match &p.change {
                Proposed::New { body, .. } => match body {
                    Body::Record { .. } => 0,
                    Body::Map { .. } => 1,
                    Body::Pin { .. } => 2,
                    _ => 3,
                },
                Proposed::Edit { .. } => 4,
                Proposed::Remove { .. } => 5,
            });
            for proposal in in_order {
                let keep: Vec<&Id> = keep_as_is
                    .iter()
                    .filter(|c| proposal.also_changes.contains(c))
                    .collect();
                match &proposal.change {
                    Proposed::New { parts, .. } => s.approve_new(&proposal.item, parts, &keep)?,
                    Proposed::Edit { before, after } => {
                        s.approve_edit(campaign, &proposal.item, before, after, &keep)?;
                    }
                    Proposed::Remove { body } => {
                        s.approve_removal(&proposal.item, body, &keep)?;
                    }
                }
            }
            Ok(())
        })
    }

    pub(crate) fn approve_new(&mut self, id: &str, parts: &[Id], keep: &[&Id]) -> Result<()> {
        let body = self.get(id)?.body;
        for (whole, kind) in body.refs() {
            if is_whole(kind)
                && let Some(Home::Campaign { standing, .. }) = self.get(whole)?.body.home()
                && *standing != Standing::Canon
            {
                return Err(Error::NotAllowed(
                    "this leads to a record that is not part of the world yet; approve that too"
                        .into(),
                ));
            }
        }
        if let Body::Record { world, .. } = &body {
            // From now on its place in the world does not depend on where the
            // campaign has it.
            let placed = self
                .view(Scope::World(world), Viewer::Owner)?
                .world_categories(id)?;
            for category in placed {
                self.set_category(id, &category, true)?;
            }
        }
        for item in parts.iter().map(String::as_str).chain([id]) {
            let mut body = self.get(item)?.body;
            if let Some(Home::Campaign { standing, .. }) = home_of(&mut body) {
                *standing = Standing::Canon;
            }
            self.put(item, &body)?;
        }
        let world_version = self.get(id)?.body;
        for campaign in keep {
            self.put(
                &id_for("difference", campaign, id),
                &Body::Difference {
                    campaign: (*campaign).clone(),
                    item: id.into(),
                    change: Change::Removed,
                    world_version: Box::new(world_version.clone()),
                },
            )?;
        }
        Ok(())
    }

    fn approve_edit(
        &mut self,
        campaign: &str,
        difference: &str,
        before: &Body,
        after: &Body,
        keep: &[&Id],
    ) -> Result<()> {
        let Body::Difference { item, .. } = self.get(difference)?.body else {
            return Err(Error::NotFound(difference.into()));
        };
        let campaign = campaign.to_string();
        let goes_on: Vec<_> = keep.iter().copied().chain([&campaign]).collect();
        self.change_world(&item, before, after, &goes_on)
    }

    /// Changes an item of the world. `goes_on` with it as they see it now: the campaign
    /// that it came from, as far as it still differs (it may show the item to its
    /// players), and others that the user wants to keep as they are.
    pub(crate) fn change_world(
        &mut self,
        item: &str,
        before: &Body,
        after: &Body,
        goes_on: &[&Id],
    ) -> Result<()> {
        for one in goes_on {
            let earlier = self.departure_of(one, item)?;
            let sees = match &earlier {
                Some(d) => overlay(before, &d.base, &d.instead)?,
                None => before.clone(),
            };
            let new = departure(earlier.as_ref(), after, &sees)?;
            self.save_departure(one, item, new, false)?;
        }
        self.put(item, after)
    }

    fn approve_removal(&mut self, difference: &str, body: &Body, keep: &[&Id]) -> Result<()> {
        let Body::Difference { item, .. } = self.get(difference)?.body else {
            return Err(Error::NotFound(difference.into()));
        };
        for campaign in keep {
            if matches!(body, Body::Record { .. } | Body::Map { .. }) {
                return Err(Error::NotAllowed(
                    "a campaign that goes on with it needs it in the world".into(),
                ));
            }
            let mut own = match self.departure_of(campaign, &item)? {
                Some(d) => overlay(body, &d.base, &d.instead)?,
                None => body.clone(),
            };
            if let Some(home) = home_of(&mut own) {
                *home = Home::Campaign {
                    campaign: (*campaign).clone(),
                    standing: Standing::Own,
                };
            }
            self.add(own)?;
        }
        self.delete(&item)?;
        self.delete(difference)
    }
}

/// A pin on a map of the world that leads to a proposed record is a proposal
/// of its own, not a part of the record. So is a road there to a proposed pin.
fn is_elsewhere(body: &Body, whole: &str) -> bool {
    matches!(body, Body::Pin { map, .. } | Body::Road { map, .. } if map != whole)
}

/// The world's version after approval. Approving content never opens anything
/// to players: where the two differ, the more private one is taken. How the
/// campaign arranges its pages stays in the campaign.
fn for_the_world(world: &Body, base: &Body, instead: &Body) -> Result<Body> {
    let mut result = fields(world)?;
    let own = fields(instead)?;
    for key in changed_fields(base, instead)? {
        if !ARRANGEMENT.contains(&key.as_str()) {
            result.insert(key.clone(), own[&key].clone());
        }
    }
    let mut result = body(result)?;
    let campaign = overlay(world, base, instead)?.visibility();
    if let (Some(mine), Some(theirs)) = (visibility_of(&mut result), campaign) {
        *mine = (*mine).min(theirs);
    }
    Ok(result)
}

impl View<'_> {
    pub(crate) fn need_placed(&self, id: &str) -> Result<Shown> {
        self.placed(id)?.ok_or(Error::NotFound(id.into()))
    }

    /// The campaign, if its changes to this item are kept as a difference
    /// instead of being written to the item.
    fn keeps_difference(&self, id: &str) -> Result<Option<Id>> {
        let Some((campaign, CampaignMode::KeepDifferences)) = &self.campaign else {
            return Ok(None);
        };
        Ok(match self.store.get(id)?.body.home() {
            Some(
                Home::World
                | Home::Campaign {
                    standing: Standing::Canon,
                    ..
                },
            ) => Some(campaign.clone()),
            Some(_) => None,
            None => match self.store.get(id)?.body {
                // The campaign's own workspace.
                Body::Category {
                    campaign: Some(_), ..
                }
                | Body::Session { .. }
                | Body::Stop { .. }
                | Body::Step { .. }
                | Body::Card { .. }
                | Body::Happening { .. }
                | Body::Secret { .. }
                | Body::ShownTo { .. }
                | Body::Heading { .. }
                | Body::Party { .. }
                | Body::Today { .. }
                | Body::Star { .. }
                | Body::Combat { .. }
                | Body::Fighter { .. }
                | Body::Note { .. } => None,
                _ => {
                    return Err(Error::NotAllowed(
                        "the structure of the world is changed in the world".into(),
                    ));
                }
            },
        })
    }

    /// The roles of a record in campaigns: in the world those of all campaigns,
    /// in a campaign its own. Players see none.
    pub fn campaign_labels(&self, record: &str) -> Result<Vec<CampaignLabel>> {
        let mut found = vec![];
        if self.viewer() != Viewer::Owner || self.item(record)?.is_none() {
            return Ok(found);
        }
        for membership in self.store.children("membership", record)? {
            let Body::Membership { category, .. } = membership.body else {
                continue;
            };
            let path = self.path(&category)?;
            let Some(Body::Category {
                campaign: Some(campaign),
                ..
            }) = path.first().map(|c| &c.body)
            else {
                continue;
            };
            if self
                .campaign
                .as_ref()
                .is_some_and(|(own, _)| own != campaign)
            {
                continue;
            }
            let Ok(Item {
                body: Body::Campaign { name, .. },
                ..
            }) = self.store.get(campaign)
            else {
                continue;
            };
            found.push(CampaignLabel {
                campaign: campaign.clone(),
                campaign_name: name,
                categories: path
                    .iter()
                    .rev()
                    .filter_map(|c| match &c.body {
                        Body::Category { name, .. } => Some(name.clone()),
                        _ => None,
                    })
                    .collect(),
            });
        }
        found.sort_by(|a, b| {
            (&a.campaign_name, &a.categories).cmp(&(&b.campaign_name, &b.categories))
        });
        Ok(found)
    }

    /// A category and those above it, upwards. Empty if one is in the trash.
    pub(crate) fn path(&self, category: &str) -> Result<Vec<Item>> {
        if let Some(known) = self.paths.borrow().get(category) {
            return Ok(known.clone());
        }
        let path = self.find_path(category)?;
        let mut known = self.paths.borrow_mut();
        known.insert(category.into(), path.clone());
        Ok(path)
    }

    fn find_path(&self, category: &str) -> Result<Vec<Item>> {
        let mut path: Vec<Item> = vec![];
        let mut next = Some(category.to_string());
        while let Some(id) = next {
            let Some(item) = self.store.get_any(&id)?.filter(|c| !c.deleted) else {
                return Ok(vec![]);
            };
            next = match &item.body {
                Body::Category { parent, .. } => parent.clone(),
                _ => None,
            }
            .filter(|up| path.iter().all(|c| c.id != *up) && item.id != *up);
            path.push(item);
        }
        Ok(path)
    }

    /// The world's categories a record is listed in. A record that began in a
    /// campaign is listed where the campaign's category leads, until somebody
    /// chooses a category of the world for it.
    pub(crate) fn world_categories(&self, record: &str) -> Result<Vec<Id>> {
        if let Some(known) = self.world_categories.borrow().get(record) {
            return Ok(known.clone());
        }
        let found = self.find_world_categories(record)?;
        let mut known = self.world_categories.borrow_mut();
        known.insert(record.into(), found.clone());
        Ok(found)
    }

    fn find_world_categories(&self, record: &str) -> Result<Vec<Id>> {
        let from = match self.placed(record)?.map(|r| r.body) {
            Some(Body::Record {
                home: Home::Campaign { campaign, .. },
                ..
            }) => Some(campaign),
            _ => None,
        };
        let (mut chosen, mut derived) = (vec![], BTreeMap::new());
        for membership in self.store.children("membership", record)? {
            let Body::Membership { category, .. } = membership.body else {
                continue;
            };
            let path = self.path(&category)?;
            match path.first().map(|c| &c.body) {
                Some(Body::Category { campaign: None, .. }) => chosen.push(category),
                Some(Body::Category { campaign, .. }) if *campaign == from => {
                    let target = path.iter().find_map(|c| match &c.body {
                        Body::Category { maps_to, .. } => maps_to.clone(),
                        _ => None,
                    });
                    if let Some(target) = target
                        && !self.path(&target)?.is_empty()
                    {
                        derived.insert(target, ());
                    }
                }
                _ => {}
            }
        }
        Ok(if chosen.is_empty() {
            derived.into_keys().collect()
        } else {
            chosen
        })
    }

    /// A session with everything it is linked to.
    pub fn session_page(&self, record: &str) -> Result<SessionPage> {
        let session = self.page(record)?;
        if session.session.is_none() {
            return Err(Error::NotFound(format!("session {record}")));
        }
        let mut beside: Vec<crate::view::Page> = vec![];
        for link in self.links(record)? {
            if beside.iter().all(|p| p.record.id != link.record) {
                beside.push(self.page(&link.record)?);
            }
        }
        Ok(SessionPage { session, beside })
    }
}
