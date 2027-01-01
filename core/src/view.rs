//! Reading for the screen.
//!
//! Which items belong to a world or a campaign, what a campaign says instead of
//! the world, and what a player may see is decided here and nowhere else
//! (design document, 6.7). Lists, pages, search and maps all ask [`View`].

use crate::campaign::overlay;
use crate::contradictions::is_end;
use crate::index;
use crate::model::{
    Body, CampaignMode, Change, Content, FieldKind, Home, Id, Item, Standing, Truth, Visibility,
    Writing, id_for,
};
use crate::store::Store;
use crate::{Error, Result, turkish};
use std::cell::RefCell;
use std::collections::{BTreeMap, BTreeSet, HashMap};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Viewer<'a> {
    Owner,
    /// The player view. Sees open items, and records that have one.
    Player,
    /// One player, by the record of their character. Sees also what only they may see.
    One(&'a str),
    /// For the owner's list of what has been shown: all that any of the players sees.
    Anyone,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Scope<'a> {
    World(&'a str),
    Campaign(&'a str),
}

/// What a list or page says about the origin of an item.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Mark {
    World,
    /// Part of the world, first written in this campaign.
    From(Id),
    /// "Campaign origin, not yet canon"
    NotYetCanon(Id),
    /// Belongs to the campaign alone.
    CampaignOnly,
    /// The campaign says something else than the world here.
    Differs,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Shown {
    pub id: Id,
    pub body: Body,
    pub mark: Mark,
    pub at: i64,
}

/// A link as seen from one of its two records.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Related {
    pub link: Shown,
    /// The record at the other end.
    pub record: Id,
    pub name: String,
    pub relation: Id,
    /// Whether the link points to the page's record instead of away from it.
    pub inverse: bool,
    /// "lives in", or "home of" from the other side.
    pub label: String,
}

/// A link as a line between two records, seen from neither.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Tie {
    pub link: Shown,
    pub from: Id,
    pub to: Id,
    /// Which ready type it is of, whatever that is called now.
    pub key: Option<String>,
    /// "lives in", as `from` says it.
    pub name: String,
    /// "home of", as `to` says it.
    pub inverse: String,
}

/// A field of the record's template, with its values.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FieldRow {
    pub field: Id,
    pub name: String,
    pub expects: FieldKind,
    pub values: Vec<Shown>,
    pub records: Vec<Related>,
}

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, serde::Serialize)]
pub struct Named {
    pub id: Id,
    pub name: String,
}

/// A place where the party came during a session.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Stop {
    pub id: Id,
    pub place: Named,
}

/// A text that the players of the campaign do not know at first.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Secret {
    pub id: Id,
    pub record: Named,
    /// With the name of its field as its title, if it has none.
    pub section: Shown,
    /// The record of the session in which they learned it.
    pub learned_in: Option<Id>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Page {
    pub record: Shown,
    pub names: Vec<Shown>,
    pub fields: Vec<FieldRow>,
    pub sections: Vec<Shown>,
    /// Links that no field shows already.
    pub links: Vec<Related>,
    /// Records whose text mentions this one.
    pub mentioned_in: Vec<Named>,
    pub categories: Vec<Id>,
    pub maps: Vec<Shown>,
    pub pictures: Vec<Shown>,
    pub event: Option<Shown>,
    pub session: Option<Shown>,
    /// Where the party came in this session, in order.
    pub stops: Vec<Stop>,
    /// What the players learned in this session.
    pub learned: Vec<Secret>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GapKind {
    /// Marked "not decided yet" by the user.
    Undecided,
    /// A section with a title and no content, or a field without a value.
    Empty,
    /// A record that is only a name.
    NothingWritten,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Gap {
    pub record: Named,
    pub kind: GapKind,
    /// The title of the section or the name of the field.
    pub what: String,
    pub item: Option<Id>,
    pub field: Option<Id>,
}

/// A category in the order of the tree. Its subcategories follow it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CategoryRow {
    pub category: Shown,
    pub depth: usize,
}

/// One world or campaign, as one viewer sees it. Made for a single answer: it
/// remembers records it has looked up and does not notice later changes.
pub struct View<'a> {
    pub(crate) store: &'a Store,
    pub(crate) world: Id,
    pub(crate) campaign: Option<(Id, CampaignMode)>,
    viewer: Viewer<'a>,
    records: RefCell<HashMap<Id, Option<Shown>>>,
    categories: RefCell<Option<Vec<CategoryRow>>>,
    /// The world categories of records, which take several steps to find.
    pub(crate) world_categories: RefCell<HashMap<Id, Vec<Id>>>,
    /// Categories with those above them.
    pub(crate) paths: RefCell<HashMap<Id, Vec<Item>>>,
    /// Whether a campaign is there, and not in the trash.
    campaigns: RefCell<HashMap<Id, bool>>,
    /// What only some players of the campaign see.
    shown_to: RefCell<Option<HashMap<Id, Vec<Id>>>>,
}

impl Store {
    /// The scope of the world or campaign with this identity.
    pub fn scope_of<'a>(&self, id: &'a str) -> Result<Scope<'a>> {
        match self.get(id)?.body {
            Body::World { .. } => Ok(Scope::World(id)),
            Body::Campaign { .. } => Ok(Scope::Campaign(id)),
            _ => Err(Error::NotFound(format!("world or campaign {id}"))),
        }
    }

    pub fn view<'a>(&'a self, scope: Scope, viewer: Viewer<'a>) -> Result<View<'a>> {
        let (world, campaign) = match scope {
            Scope::World(id) => match self.get(id)?.body {
                Body::World { .. } => (id.to_string(), None),
                _ => return Err(Error::NotFound(format!("world {id}"))),
            },
            Scope::Campaign(id) => match self.get(id)?.body {
                Body::Campaign { world, mode, .. } => (world, Some((id.to_string(), mode))),
                _ => return Err(Error::NotFound(format!("campaign {id}"))),
            },
        };
        Ok(View {
            store: self,
            world,
            campaign,
            viewer,
            records: RefCell::default(),
            categories: RefCell::default(),
            world_categories: RefCell::default(),
            paths: RefCell::default(),
            campaigns: RefCell::default(),
            shown_to: RefCell::default(),
        })
    }
}

impl View<'_> {
    pub fn viewer(&self) -> Viewer<'_> {
        self.viewer
    }

    pub fn world(&self) -> &str {
        &self.world
    }

    pub fn campaign(&self) -> Option<&str> {
        self.campaign.as_ref().map(|(id, _)| id.as_str())
    }

    // ---- one item ----------------------------------------------------------

    /// The item as this viewer sees it here, or nothing if it is not theirs to
    /// see. Everything the application shows passes through this.
    pub fn item(&self, id: &str) -> Result<Option<Shown>> {
        match self.placed(id)? {
            Some(shown) => self.for_viewer(shown),
            None => Ok(None),
        }
    }

    fn for_viewer(&self, mut shown: Shown) -> Result<Option<Shown>> {
        if self.viewer != Viewer::Owner {
            if !self.open_to_players(&shown)? {
                return Ok(None);
            }
            self.without_secrets(&mut shown)?;
        }
        match &mut shown.body {
            Body::Section {
                content: Content::Text(text),
                ..
            } => *text = index::with_names(text, |id| self.name(id))?,
            Body::Step { name, text, .. } => {
                for text in [name, text] {
                    *text = index::with_names(text, |id| self.name(id))?;
                }
            }
            _ => {}
        }
        Ok(Some(shown))
    }

    pub(crate) fn need(&self, id: &str) -> Result<Shown> {
        self.item(id)?.ok_or(Error::NotFound(id.into()))
    }

    /// The name of a record, if the viewer may see the record.
    pub fn name(&self, record: &str) -> Result<Option<String>> {
        Ok(match self.item(record)?.map(|s| s.body) {
            Some(Body::Record { name, .. }) => Some(name),
            _ => None,
        })
    }

    /// The item with this campaign's changes, if it is part of this world or
    /// campaign. Visibility is not looked at yet.
    pub(crate) fn placed(&self, id: &str) -> Result<Option<Shown>> {
        if let Some(known) = self.records.borrow().get(id) {
            return Ok(known.clone());
        }
        match self.store.get_any(id)? {
            Some(item) => self.place_item(item),
            None => Ok(None),
        }
    }

    /// The same for an item that was just read.
    fn place_item(&self, item: Item) -> Result<Option<Shown>> {
        if let Some(known) = self.records.borrow().get(&item.id) {
            return Ok(known.clone());
        }
        if item.deleted {
            return Ok(None);
        }
        let id = item.id.clone();
        let is_record = matches!(item.body, Body::Record { .. });
        let shown = self.fit_in(item)?;
        if is_record {
            self.records.borrow_mut().insert(id, shown.clone());
        }
        Ok(shown)
    }

    fn fit_in(&self, item: Item) -> Result<Option<Shown>> {
        let own = self.campaign.as_ref().map(|(id, _)| id);
        let here = |id: &Id| Ok::<_, Error>(self.placed(id)?.is_some());
        let mut shown = Shown {
            mark: Mark::World,
            id: item.id,
            body: item.body,
            at: item.at,
        };
        if let Some(home) = shown.body.home() {
            match self.mark(home)? {
                Some(mark) => shown.mark = mark,
                None => return Ok(None),
            }
        }
        if let Some(campaign) = own
            && matches!(shown.mark, Mark::World | Mark::From(_))
            && let Some(difference) =
                self.store
                    .get_any(&id_for("difference", campaign, &shown.id))?
            && !difference.deleted
            && let Body::Difference {
                change,
                world_version,
                ..
            } = difference.body
        {
            let Change::Instead(instead) = change else {
                return Ok(None);
            };
            shown.body = overlay(&shown.body, &world_version, &instead)?;
            shown.mark = Mark::Differs;
            shown.at = shown.at.max(difference.at);
        }
        let part_of_this = match &shown.body {
            Body::World { .. } => shown.id == self.world,
            Body::Calendar { world, .. }
            | Body::Relation { world, .. }
            | Body::Template { world, .. }
            | Body::Record { world, .. }
            | Body::Creature { world, .. }
            | Body::RandomTable { world, .. }
            | Body::Campaign { world, .. } => *world == self.world,
            Body::Category {
                world, campaign, ..
            } => *world == self.world && (campaign.is_none() || campaign.as_ref() == own),
            Body::Field { template, .. } => here(template)?,
            Body::Name { record, .. }
            | Body::Section { record, .. }
            | Body::Event { record, .. }
            | Body::Session { record, .. }
            | Body::Map { record, .. }
            | Body::Picture { record, .. } => here(record)?,
            Body::Stop { session, place, .. } => here(session)? && here(place)?,
            Body::Step { session, .. } | Body::Happening { session, .. } => here(session)?,
            Body::Card { session, step, .. } => {
                here(session)? && step.as_ref().map_or(Ok(true), here)?
            }
            Body::Combat { campaign, .. } => Some(campaign) == own,
            Body::Party { campaign, map, .. } => Some(campaign) == own && here(map)?,
            Body::Today {
                world, campaign, ..
            } => *world == self.world && campaign.as_ref() == own,
            Body::Fighter { combat, .. } => here(combat)?,
            Body::Membership { record, category } => here(record)? && here(category)?,
            Body::Star { record, campaign } => campaign.as_ref() == own && here(record)?,
            Body::Link { from, to, .. } => here(from)? && here(to)?,
            Body::PoliticalMap { map, .. } => here(map)?,
            Body::Pin { map, record, .. } => {
                here(map)? && record.as_ref().map_or(Ok(true), here)?
            }
            Body::Road { map, from, to, .. } => here(map)? && here(from)? && here(to)?,
            Body::Difference { campaign, .. } => Some(campaign) == own,
            Body::Secret {
                campaign, section, ..
            } => Some(campaign) == own && here(section)?,
            Body::ShownTo { campaign, item, .. } => Some(campaign) == own && here(item)?,
            Body::Heading {
                record, campaign, ..
            } => (campaign.is_none() || campaign.as_ref() == own) && here(record)?,
            Body::Note {
                world, campaign, ..
            } => match own {
                Some(own) => campaign.as_ref() == Some(own),
                None => world.as_ref().is_none_or(|w| *w == self.world) && campaign.is_none(),
            },
        };
        Ok(part_of_this.then_some(shown))
    }

    fn mark(&self, home: &Home) -> Result<Option<Mark>> {
        let (from, standing) = match home {
            Home::World => {
                let copy = matches!(self.campaign, Some((_, CampaignMode::SeparateCopy)));
                return Ok((!copy).then_some(Mark::World));
            }
            Home::Campaign { campaign, standing } => (campaign, *standing),
        };
        Ok(match &self.campaign {
            None => match standing {
                Standing::Canon => Some(Mark::From(from.clone())),
                // What a campaign only proposes goes and comes back with it.
                Standing::Proposed => self
                    .is_campaign_there(from)?
                    .then(|| Mark::NotYetCanon(from.clone())),
                Standing::Own => None,
            },
            Some((own, _)) if from == own => Some(match standing {
                Standing::Canon => Mark::From(from.clone()),
                Standing::Proposed => Mark::NotYetCanon(from.clone()),
                Standing::Own => Mark::CampaignOnly,
            }),
            Some((_, mode)) => (standing == Standing::Canon && *mode != CampaignMode::SeparateCopy)
                .then(|| Mark::From(from.clone())),
        })
    }

    fn is_campaign_there(&self, campaign: &str) -> Result<bool> {
        if let Some(known) = self.campaigns.borrow().get(campaign) {
            return Ok(*known);
        }
        let there = self.store.get_any(campaign)?.is_some_and(|c| !c.deleted);
        self.campaigns.borrow_mut().insert(campaign.into(), there);
        Ok(there)
    }

    // ---- players -----------------------------------------------------------

    fn open_to_players(&self, shown: &Shown) -> Result<bool> {
        if shown.body.visibility().is_some() && !self.may_see(shown)? {
            return Ok(false);
        }
        Ok(match &shown.body {
            Body::Record { .. } => self.has_something_open(&shown.id)?,
            Body::Link { from, to, .. } => {
                self.has_something_open(from)? && self.has_something_open(to)?
            }
            Body::Pin { map, .. } | Body::PoliticalMap { map, .. } => self.is_open(map)?,
            Body::Party { map, hidden, .. } => !hidden && self.is_open(map)?,
            // It would tell of a pin that is still a secret.
            Body::Road { map, from, to, .. } => {
                self.is_open(map)? && self.is_open(from)? && self.is_open(to)?
            }
            Body::Session { .. }
            | Body::Stop { .. }
            | Body::Step { .. }
            | Body::Card { .. }
            | Body::Happening { .. }
            | Body::Secret { .. }
            | Body::ShownTo { .. }
            | Body::Heading { .. }
            | Body::Star { .. }
            | Body::Creature { .. }
            | Body::RandomTable { .. }
            | Body::Combat { .. }
            | Body::Fighter { .. }
            | Body::Note { .. }
            | Body::Difference { .. } => false,
            _ => true,
        })
    }

    fn is_open(&self, id: &str) -> Result<bool> {
        match self.placed(id)? {
            Some(shown) => self.may_see(&shown),
            None => Ok(false),
        }
    }

    /// Whether something that can be hidden is not hidden from this viewer.
    fn may_see(&self, shown: &Shown) -> Result<bool> {
        if shown.body.visibility() == Some(Visibility::Open) {
            return Ok(true);
        }
        Ok(match self.viewer {
            Viewer::Player => false,
            Viewer::Owner => shown.body.visibility().is_some(),
            Viewer::One(player) => self.only_for(&shown.id)?.iter().any(|p| p == player),
            Viewer::Anyone => !self.only_for(&shown.id)?.is_empty(),
        })
    }

    /// The players who see something that the others do not.
    pub(crate) fn only_for(&self, item: &str) -> Result<Vec<Id>> {
        if self.shown_to.borrow().is_none() {
            let read = self.read_shown_to()?;
            *self.shown_to.borrow_mut() = Some(read);
        }
        let known = self.shown_to.borrow();
        Ok(known
            .as_ref()
            .and_then(|k| k.get(item))
            .cloned()
            .unwrap_or_default())
    }

    fn read_shown_to(&self) -> Result<HashMap<Id, Vec<Id>>> {
        let Some(campaign) = self.campaign() else {
            return Ok(HashMap::new());
        };
        let all = self.store.children("shown_to", campaign)?.into_iter();
        Ok(all
            .filter_map(|i| match i.body {
                Body::ShownTo { item, players, .. } => Some((item, players)),
                _ => None,
            })
            .collect())
    }

    /// Everything that only some of the players see, with who they are, for the owner.
    /// One who is no player of the campaign any more does not count.
    pub fn shown_to_some(&self) -> Result<BTreeMap<Id, Vec<Id>>> {
        let mut found = BTreeMap::new();
        if self.viewer != Viewer::Owner {
            return Ok(found);
        }
        let here: Vec<Id> = self
            .player_characters()?
            .into_iter()
            .map(|p| p.id)
            .collect();
        for (item, players) in self.read_shown_to()? {
            let hidden = |s: Shown| s.body.visibility() == Some(Visibility::Private);
            if !self.placed(&item)?.is_some_and(hidden) {
                continue;
            }
            let players: Vec<Id> = players.into_iter().filter(|p| here.contains(p)).collect();
            if !players.is_empty() {
                found.insert(item, players);
            }
        }
        Ok(found)
    }

    /// A player learns that a record exists when any part of it is open, or an
    /// open pin on an open map shows it.
    fn has_something_open(&self, record: &str) -> Result<bool> {
        for kind in ["name", "section", "event", "map", "picture"] {
            for part in self.store.children(kind, record)? {
                if self.is_open(&part.id)? {
                    return Ok(true);
                }
            }
        }
        for pin in self.store.pointing_to("pin", record)? {
            if let Body::Pin { map, .. } = &pin.body
                && self.is_open(&pin.id)?
                && self.is_open(map)?
            {
                return Ok(true);
            }
        }
        Ok(false)
    }

    /// Removes the owner's remarks from an item that is open. That something
    /// is false, or not canon yet, would give a secret away.
    fn without_secrets(&self, shown: &mut Shown) -> Result<()> {
        shown.mark = Mark::World;
        match &mut shown.body {
            Body::Section {
                truth,
                believed_by,
                writing,
                home,
                ..
            } => {
                believed_by.clear();
                *writing = Writing::Finished;
                *home = Home::World;
                hide_falsehood(truth);
            }
            Body::Link { truth, home, .. } => {
                *home = Home::World;
                hide_falsehood(truth);
            }
            Body::Event {
                truth,
                home,
                source,
                ..
            } => {
                *home = Home::World;
                // It would tell of a fight, or of what the owner wrote in a session.
                *source = None;
                hide_falsehood(truth);
            }
            Body::Record { home, copy_of, .. } => {
                *home = Home::World;
                *copy_of = None;
            }
            Body::Name { home, .. }
            | Body::Map { home, .. }
            | Body::PoliticalMap { home, .. }
            | Body::Picture { home, .. }
            | Body::Pin { home, .. }
            | Body::Road { home, .. } => *home = Home::World,
            _ => {}
        }
        Ok(())
    }

    // ---- lists ---------------------------------------------------------------

    pub(crate) fn shown(&self, items: Vec<Item>) -> Result<Vec<Shown>> {
        let mut found = vec![];
        for item in items {
            if let Some(shown) = self.place_item(item)? {
                found.extend(self.for_viewer(shown)?);
            }
        }
        Ok(found)
    }

    /// Parts of a record or map, in the order the user gave them.
    pub fn parts(&self, kind: &str, of: &str) -> Result<Vec<Shown>> {
        let mut parts = self.shown(self.store.children(kind, of)?)?;
        parts.sort_by_key(|p| p.body.position());
        Ok(parts)
    }

    /// All records, in alphabetical order.
    pub fn records(&self) -> Result<Vec<Shown>> {
        let mut records = self.shown(self.store.children("record", &self.world)?)?;
        sort_by_name(&mut records);
        Ok(records)
    }

    /// All maps, in the order the user gave those of one record.
    pub fn maps(&self) -> Result<Vec<Shown>> {
        let mut maps = self.shown(self.store.all("map")?)?;
        maps.sort_by_key(|m| m.body.position());
        Ok(maps)
    }

    /// Notes that wait to be filed, newest first. Those of no world are shown
    /// in every world.
    pub fn quick_notes(&self) -> Result<Vec<Shown>> {
        let mut notes = self.shown(self.store.all("note")?)?;
        notes.sort_by_key(|n| -n.at);
        Ok(notes)
    }

    /// The records with a star in the world, or in the campaign if one is open.
    pub fn starred(&self) -> Result<Vec<Id>> {
        let stars = self.shown(self.store.all("star")?)?.into_iter();
        Ok(stars
            .filter_map(|s| match s.body {
                Body::Star { record, .. } => Some(record),
                _ => None,
            })
            .collect())
    }

    /// The file of the first picture of each record that has one, among those that the
    /// viewer may see.
    pub fn first_pictures(&self) -> Result<HashMap<Id, String>> {
        let mut found = HashMap::new();
        for item in self.store.all("picture")? {
            let Body::Picture { record, .. } = item.body else {
                continue;
            };
            if found.contains_key(&record) {
                continue;
            }
            if let Some(first) = self.parts("picture", &record)?.first()
                && let Some(image) = first.body.image()
            {
                found.insert(record, image.to_string());
            }
        }
        Ok(found)
    }

    // ---- categories ------------------------------------------------------------

    /// The world's categories, in a campaign followed by the campaign's own. Players get
    /// none, because a name can be a secret. They have [headings](Self::headings).
    pub fn categories(&self) -> Result<Vec<CategoryRow>> {
        match self.viewer {
            Viewer::Owner => self.category_rows(),
            _ => Ok(vec![]),
        }
    }

    pub(crate) fn category_rows(&self) -> Result<Vec<CategoryRow>> {
        if let Some(known) = &*self.categories.borrow() {
            return Ok(known.clone());
        }
        let rows = self.category_tree()?;
        *self.categories.borrow_mut() = Some(rows.clone());
        Ok(rows)
    }

    fn category_tree(&self) -> Result<Vec<CategoryRow>> {
        let mut children: BTreeMap<Option<Id>, Vec<Shown>> = BTreeMap::new();
        let mut parents: HashMap<Id, Option<Id>> = HashMap::new();
        for category in self.shown(self.store.children("category", &self.world)?)? {
            if let Body::Category { parent, .. } = &category.body {
                parents.insert(category.id.clone(), parent.clone());
            }
        }
        for id in parents.keys() {
            let category = self.need(id)?;
            // Two computers can each put one category under the other. Then
            // the first by identity becomes a main category again.
            let parent = parents[id]
                .clone()
                .filter(|_| !starts_a_circle(id, &parents));
            children.entry(parent).or_default().push(category);
        }
        for list in children.values_mut() {
            list.sort_by_key(|c| {
                let of_campaign = matches!(
                    &c.body,
                    Body::Category {
                        campaign: Some(_),
                        ..
                    }
                );
                (of_campaign, c.body.position(), c.id.clone())
            });
        }
        let mut rows = vec![];
        // What is under a category in the trash is not reached.
        let mut open: Vec<(usize, Shown)> = children
            .remove(&None)
            .unwrap_or_default()
            .into_iter()
            .rev()
            .map(|c| (0, c))
            .collect();
        while let Some((depth, category)) = open.pop() {
            let below = children
                .remove(&Some(category.id.clone()))
                .unwrap_or_default();
            open.extend(below.into_iter().rev().map(|c| (depth + 1, c)));
            rows.push(CategoryRow { category, depth });
        }
        Ok(rows)
    }

    /// Records of a category, also of its subcategories if asked, by name.
    pub fn records_in(&self, category: &str, with_subcategories: bool) -> Result<Vec<Shown>> {
        let of_world = matches!(
            self.placed(category)?.map(|c| c.body),
            Some(Body::Category { campaign: None, .. })
        );
        let categories = self.with_below(category, with_subcategories)?;
        let mut look_in = categories.clone();
        if of_world {
            // Records that a campaign's category brings here.
            for category in &categories {
                for other in self.store.pointing_to("category", category)? {
                    if matches!(&other.body, Body::Category { maps_to: Some(to), .. } if to == category)
                    {
                        look_in.extend(self.with_below(&other.id, true)?);
                    }
                }
            }
        }
        let mut records = BTreeMap::new();
        for category in &look_in {
            for membership in self.store.pointing_to("membership", category)? {
                let Body::Membership { record, .. } = &membership.body else {
                    continue;
                };
                if of_world
                    && !self
                        .world_categories(record)?
                        .iter()
                        .any(|c| categories.contains(c))
                {
                    continue;
                }
                if let Some(shown) = self.item(record)? {
                    records.insert(record.clone(), shown);
                }
            }
        }
        let mut records: Vec<_> = records.into_values().collect();
        sort_by_name(&mut records);
        Ok(records)
    }

    /// A category and, if asked, everything below it, the trash left out.
    fn with_below(&self, category: &str, below: bool) -> Result<BTreeSet<Id>> {
        let mut found = BTreeSet::new();
        let mut open = vec![category.to_string()];
        while let Some(id) = open.pop() {
            if self.store.get_any(&id)?.is_none_or(|c| c.deleted) || !found.insert(id.clone()) {
                continue;
            }
            if below {
                for sub in self.store.pointing_to("category", &id)? {
                    if matches!(&sub.body, Body::Category { parent: Some(p), .. } if *p == id) {
                        open.push(sub.id);
                    }
                }
            }
        }
        Ok(found)
    }

    /// Categories of a record that can be reached from the list.
    pub fn categories_of(&self, record: &str) -> Result<Vec<Id>> {
        let rows = self.category_rows()?;
        let of_record =
            self.categories_among(record, &rows.iter().map(|r| &r.category.id).collect())?;
        Ok(rows
            .into_iter()
            .map(|r| r.category.id)
            .filter(|id| of_record.contains(id))
            .collect())
    }

    pub(crate) fn categories_among(
        &self,
        record: &str,
        reachable: &BTreeSet<&Id>,
    ) -> Result<BTreeSet<Id>> {
        let mut found: BTreeSet<Id> = self.world_categories(record)?.into_iter().collect();
        for membership in self.store.children("membership", record)? {
            if let Body::Membership { category, .. } = membership.body {
                found.insert(category);
            }
        }
        found.retain(|category| reachable.contains(category));
        Ok(found)
    }

    /// Records in no category, or only in deleted ones.
    pub fn without_category(&self) -> Result<Vec<Shown>> {
        let rows = self.category_rows()?;
        let reachable = rows.iter().map(|r| &r.category.id).collect();
        let mut found = vec![];
        for record in self.records()? {
            if self.categories_among(&record.id, &reachable)?.is_empty() {
                found.push(record);
            }
        }
        Ok(found)
    }

    // ---- a page ------------------------------------------------------------------

    pub fn page(&self, record: &str) -> Result<Page> {
        let shown = self.need(record)?;
        let Body::Record { template, .. } = &shown.body else {
            return Err(Error::NotFound(format!("record {record}")));
        };
        let mut fields = match template {
            Some(template) => self.fields(template)?,
            None => vec![],
        };
        let mut links = self.links(record)?;
        let mut sections = vec![];
        for section in self.parts("section", record)? {
            let field = match &section.body {
                Body::Section { field, .. } => field.clone(),
                _ => None,
            };
            match fields.iter_mut().find(|f| Some(&f.field) == field.as_ref()) {
                Some(row) => row.values.push(section),
                // Also the value of a field that the template lost.
                None => sections.push(self.titled(section)?),
            }
        }
        for row in &mut fields {
            row.values.sort_by_key(|v| match &v.body {
                Body::Section { period, .. } => period.from,
                _ => None,
            });
            if let FieldKind::Records { relation, inverse } = &row.expects {
                let (ours, others) = links.into_iter().partition(|l: &Related| {
                    l.relation == *relation && (l.inverse == *inverse || self.is_mutual(relation))
                });
                (row.records, links) = (ours, others);
            }
        }
        if self.viewer != Viewer::Owner {
            fields.retain(|f| !f.values.is_empty() || !f.records.is_empty());
        }
        Ok(Page {
            names: self.parts("name", record)?,
            fields,
            sections,
            links,
            mentioned_in: self.mentioned_in(record)?,
            categories: match self.viewer {
                Viewer::Owner => self.categories_of(record)?,
                _ => vec![],
            },
            maps: self.parts("map", record)?,
            pictures: self.parts("picture", record)?,
            event: self.parts("event", record)?.pop(),
            session: self.parts("session", record)?.pop(),
            stops: self.stops(record)?,
            learned: self.secrets_among(self.store.pointing_to("secret", record)?)?,
            record: shown,
        })
    }

    /// The secrets and clues of the campaign, by the names of their records.
    pub fn secrets(&self) -> Result<Vec<Secret>> {
        match self.campaign() {
            Some(campaign) => self.secrets_among(self.store.children("secret", campaign)?),
            None => Ok(vec![]),
        }
    }

    fn secrets_among(&self, items: Vec<Item>) -> Result<Vec<Secret>> {
        let mut secrets = vec![];
        for shown in self.shown(items)? {
            let Body::Secret {
                section,
                learned_in,
                ..
            } = shown.body
            else {
                continue;
            };
            let section = self.titled(self.need(&section)?)?;
            if let Body::Section { record, .. } = &section.body
                && let Some(name) = self.name(record)?
            {
                secrets.push(Secret {
                    id: shown.id,
                    record: Named {
                        id: record.clone(),
                        name,
                    },
                    section,
                    learned_in,
                });
            }
        }
        secrets.sort_by_cached_key(|s| (turkish::order(&s.record.name), s.section.body.position()));
        Ok(secrets)
    }

    /// Where the party came in a session, in order.
    pub fn stops(&self, session: &str) -> Result<Vec<Stop>> {
        let mut stops = vec![];
        for shown in self.parts("stop", session)? {
            if let Body::Stop { place, .. } = shown.body
                && let Some(name) = self.name(&place)?
            {
                let place = Named { id: place, name };
                stops.push(Stop {
                    id: shown.id,
                    place,
                });
            }
        }
        Ok(stops)
    }

    fn fields(&self, template: &str) -> Result<Vec<FieldRow>> {
        Ok(self
            .parts("field", template)?
            .into_iter()
            .filter_map(|f| match f.body {
                Body::Field { name, expects, .. } => Some(FieldRow {
                    field: f.id,
                    name,
                    expects,
                    values: vec![],
                    records: vec![],
                }),
                _ => None,
            })
            .collect())
    }

    /// Gives a value without a title the name of the field it was written for.
    pub fn titled(&self, mut section: Shown) -> Result<Shown> {
        if let Body::Section {
            field: Some(field),
            title,
            ..
        } = &mut section.body
            && title.is_empty()
            && let Some(Item {
                body: Body::Field { name, .. },
                ..
            }) = self.store.get_any(field)?
        {
            *title = name;
        }
        Ok(section)
    }

    pub(crate) fn is_mutual(&self, relation: &str) -> bool {
        matches!(
            self.store.get_any(relation),
            Ok(Some(Item { body: Body::Relation { name, inverse, .. }, .. })) if name == inverse
        )
    }

    /// Links of a record, from both sides.
    pub fn links(&self, record: &str) -> Result<Vec<Related>> {
        let mut found = vec![];
        for link in self.shown(self.store.pointing_to("link", record)?)? {
            let Body::Link {
                from, to, relation, ..
            } = &link.body
            else {
                continue;
            };
            let inverse = from != record;
            let other = if inverse { from } else { to }.clone();
            if inverse && to != record {
                continue;
            }
            // A deleted type of link still says what it meant.
            let label = match self.store.get_any(relation)?.map(|r| r.body) {
                Some(Body::Relation { name, .. }) if !inverse => name,
                Some(Body::Relation { inverse, .. }) => inverse,
                _ => String::new(),
            };
            let Some(name) = self.name(&other)? else {
                continue;
            };
            found.push(Related {
                relation: relation.clone(),
                link,
                record: other,
                name,
                inverse,
                label,
            });
        }
        found.sort_by_cached_key(|l| (l.label.clone(), turkish::order(&l.name), l.link.id.clone()));
        Ok(found)
    }

    /// Every link between two records that are here.
    pub fn network(&self) -> Result<Vec<Tie>> {
        let mut relations = HashMap::new();
        let mut found = vec![];
        for link in self.shown(self.store.all("link")?)? {
            let Body::Link {
                from, to, relation, ..
            } = &link.body
            else {
                continue;
            };
            // It has a line only if it leads somewhere.
            if from == to {
                continue;
            }
            if !relations.contains_key(relation) {
                // A deleted type of link still says what it meant.
                let words = match self.store.get_any(relation)?.map(|r| r.body) {
                    Some(Body::Relation {
                        key, name, inverse, ..
                    }) => (key, name, inverse),
                    _ => Default::default(),
                };
                relations.insert(relation.clone(), words);
            }
            let (key, name, inverse) = relations[relation].clone();
            found.push(Tie {
                from: from.clone(),
                to: to.clone(),
                key,
                name,
                inverse,
                link,
            });
        }
        Ok(found)
    }

    pub(crate) fn mentioned_in(&self, record: &str) -> Result<Vec<Named>> {
        let mut sections: BTreeSet<Id> = BTreeSet::new();
        for kind in ["section", "difference"] {
            for item in self.store.pointing_to(kind, record)? {
                sections.insert(match item.body {
                    Body::Difference { item, .. } => item,
                    _ => item.id,
                });
            }
        }
        let mut found = BTreeSet::new();
        for id in sections {
            if let Some(section) = self.item(&id)?
                && let Body::Section { record: from, .. } = &section.body
                && from != record
                && index::mentions(&section.body).iter().any(|m| m == record)
                && let Some(name) = self.name(from)?
            {
                found.insert(Named {
                    id: from.clone(),
                    name,
                });
            }
        }
        let mut found: Vec<_> = found.into_iter().collect();
        found.sort_by_cached_key(|n| turkish::order(&n.name));
        Ok(found)
    }

    // ---- gaps ----------------------------------------------------------------------

    /// What is marked "not decided yet" or was left empty. For the owner only.
    pub fn gaps(&self) -> Result<Vec<Gap>> {
        if self.viewer != Viewer::Owner {
            return Ok(vec![]);
        }
        let mut gaps = vec![];
        for record in self.records()? {
            let page = self.page(&record.id)?;
            let named = Named {
                id: record.id.clone(),
                name: name_of(&record).into(),
            };
            let mut add = |kind, what: &str, item: Option<&Id>, field: Option<&Id>| {
                gaps.push(Gap {
                    record: named.clone(),
                    kind,
                    what: what.into(),
                    item: item.cloned(),
                    field: field.cloned(),
                });
            };
            let state = |s: &Shown| match &s.body {
                Body::Section {
                    writing: Writing::Undecided,
                    ..
                } => Some(GapKind::Undecided),
                Body::Section {
                    content: Content::Text(t) | Content::Number(t),
                    ..
                } if t.trim().is_empty() => Some(GapKind::Empty),
                _ => None,
            };
            for row in &page.fields {
                let missing = row.values.is_empty() && row.records.is_empty();
                // That somebody has not died is no gap.
                if missing && !is_end(&row.name) {
                    add(GapKind::Empty, &row.name, None, Some(&row.field));
                }
                for value in &row.values {
                    if let Some(kind) = state(value) {
                        add(kind, &row.name, Some(&value.id), Some(&row.field));
                    }
                }
            }
            for section in &page.sections {
                if let (Some(kind), Body::Section { title, .. }) = (state(section), &section.body) {
                    add(kind, title, Some(&section.id), None);
                }
            }
            let only_a_name = page.fields.is_empty()
                && page.sections.is_empty()
                && page.links.is_empty()
                && page.maps.is_empty()
                && page.pictures.is_empty()
                && page.event.is_none()
                && page.session.is_none();
            if only_a_name {
                add(GapKind::NothingWritten, "", None, None);
            }
        }
        Ok(gaps)
    }
}

fn hide_falsehood(truth: &mut Truth) {
    if *truth == Truth::False {
        *truth = Truth::Rumor;
    }
}

fn name_of(record: &Shown) -> &str {
    match &record.body {
        Body::Record { name, .. } => name,
        _ => "",
    }
}

fn sort_by_name(records: &mut [Shown]) {
    records.sort_by_cached_key(|r| (turkish::order(name_of(r)), r.id.clone()));
}

/// Whether following the parents leads back here, and this is the category
/// where the circle is cut.
fn starts_a_circle(id: &Id, parents: &HashMap<Id, Option<Id>>) -> bool {
    let mut smallest = id;
    let mut at = id;
    for _ in 0..parents.len() {
        match parents.get(at) {
            Some(Some(up)) if up == id => return smallest == id,
            Some(Some(up)) => at = up,
            _ => return false,
        }
        smallest = smallest.min(at);
    }
    false
}
