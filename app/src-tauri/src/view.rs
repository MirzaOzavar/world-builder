//! What the window receives.

use crate::campaigns::{self, CampaignView, SessionView};
use crate::details::Details;
use crate::timeline::{self, EventView};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use world_builder_core::model::id_for;
use world_builder_core::{
    BackupKind, Body, Change, Content, FieldKind, GapKind, Heading, Home, Id, Item, Lettering,
    MapPage, Mark, Match, MatchKind, Month, Moved, Near, Page, PartyPlace, Passage, PinRow,
    PlacePage, Question, Related, Result, RoadRow, Scope, Shown, Side, Standing, Store, Through,
    Tie, Today, View, Viewer, Visibility, Week, WordList, Writing, in_words,
};

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Named {
    pub id: Id,
    pub name: String,
}

impl From<world_builder_core::Named> for Named {
    fn from(n: world_builder_core::Named) -> Named {
        Named {
            id: n.id,
            name: n.name,
        }
    }
}

/// A world with its campaigns.
#[derive(Debug, Serialize)]
pub struct WorldView {
    #[serde(flatten)]
    pub world: Named,
    pub campaigns: Vec<Named>,
    /// The one deleted last comes first.
    pub deleted_campaigns: Vec<Named>,
}

/// What disappears together with a world or campaign, and what does not.
#[derive(Debug, Default, PartialEq, Serialize)]
pub struct GoesWith {
    /// Without those that are sessions.
    pub records: usize,
    pub maps: usize,
    pub campaigns: usize,
    pub sessions: usize,
    pub combats: usize,
    /// Records that began in the campaign and became part of the world.
    pub stay: usize,
}

#[derive(Debug, Serialize)]
pub struct RecordRow {
    pub id: Id,
    pub name: String,
    /// How it stands between a campaign and its world; see
    /// [`campaigns::standing`].
    pub standing: Option<&'static str>,
    pub template: Option<Id>,
    /// What its page says about it, if it is a character.
    pub species: Option<String>,
    /// The file of the first picture on its page.
    pub picture: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct Overview {
    /// The same as long as nothing was written.
    pub revision: String,
    pub name: String,
    /// Set when a campaign is open and not its world.
    pub campaign: Option<CampaignView>,
    pub records: Vec<RecordRow>,
    pub maps: Vec<MapView>,
    /// In the order of the tree; what is below one follows it.
    pub categories: Vec<CategoryView>,
    pub templates: Vec<TemplateRow>,
    pub species: Option<WordListView>,
    pub languages: Option<WordListView>,
    /// Whether this world is from before there was a field for them.
    pub misses_languages: bool,
    pub relations: Vec<RelationView>,
    pub calendar: Vec<Month>,
    pub week: Week,
    /// Which day it is, if the user said so.
    pub today: Option<Today>,
    /// What is on the timeline today or soon.
    pub near: Vec<Near>,
    /// Records with a star.
    pub starred: Vec<Id>,
    /// Quick notes that wait to be filed.
    pub notes: usize,
    #[serde(flatten)]
    pub sent: Sent,
}

/// A field of the characters, and the list to choose from.
#[derive(Debug, Serialize)]
pub struct WordListView {
    pub field: Id,
    pub listed: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct TemplateRow {
    pub id: Id,
    pub name: String,
    /// Which ready template it was, whatever it is called now.
    pub key: Option<String>,
}

/// Whether the other computers have what was written here.
#[derive(Debug, Serialize)]
pub struct Sent {
    pub unsent: usize,
    pub others_have_everything: bool,
}

/// A heading of the player view with the records under it.
#[derive(Debug, Serialize)]
pub struct HeadingView {
    pub key: Heading,
    pub records: Vec<Id>,
}

/// Where players find a page. They hear only where it is now.
#[derive(Debug, Serialize)]
pub struct FoundUnder {
    pub now: Heading,
    /// What was chosen in the world or campaign that is open.
    pub chosen: Option<Heading>,
    /// Whether the heading could give something away.
    pub asks: bool,
    /// What to offer when the page is shown for the first time.
    pub offered: Heading,
}

#[derive(Debug, Serialize)]
pub struct ForPlayers {
    pub records: Vec<RecordRow>,
    pub maps: Vec<MapView>,
    /// Instead of the categories, whose names can be secrets. None is empty.
    pub headings: Vec<HeadingView>,
    pub calendar: Vec<Month>,
    pub week: Week,
    /// Which day it is, if the user said so.
    pub today: Option<Today>,
    /// What is on the timeline today or soon.
    pub near: Vec<Near>,
}

/// A template with its fields, for changing it.
#[derive(Debug, Serialize)]
pub struct TemplateView {
    pub id: Id,
    pub name: String,
    pub fields: Vec<TemplateField>,
    /// How many records have it.
    pub used: usize,
}

#[derive(Debug, Serialize)]
pub struct TemplateField {
    pub id: Id,
    pub name: String,
    pub expects: FieldKind,
}

/// A quick note, not filed yet.
#[derive(Debug, Serialize)]
pub struct NoteView {
    pub id: Id,
    pub text: String,
    pub at: i64,
}

/// A record in which something is missing.
#[derive(Debug, Serialize)]
pub struct GapView {
    pub record: Id,
    pub name: String,
    /// Titles of what is marked "not decided yet".
    pub undecided: Vec<String>,
    /// Titles of what is empty.
    pub empty: Vec<String>,
    pub only_a_name: bool,
}

/// A type of link, and what it is called from the other side.
#[derive(Debug, Serialize)]
pub struct RelationView {
    pub id: Id,
    pub name: String,
    pub inverse: String,
}

#[derive(Debug, Serialize)]
pub struct CategoryView {
    pub id: Id,
    pub name: String,
    pub parent: Option<Id>,
    pub depth: usize,
    /// Which category of a new world it was, whatever it is called now.
    pub key: Option<String>,
    /// Whether it is of the campaign's own workspace.
    pub own: bool,
    /// Those directly in it.
    pub records: Vec<Id>,
}

#[derive(Debug, Serialize)]
pub struct MapView {
    pub id: Id,
    /// The record it belongs to.
    pub record: Id,
    pub name: String,
    pub image: String,
    /// The file with its heights, if the user corrected them.
    pub relief: Option<String>,
    /// The file that says what is land and water, if there is a clean map.
    pub coast: Option<String>,
    /// How wide and high the land on it is, in thousandths of a mile.
    pub size: Option<[u32; 2]>,
    /// How large all of its pins are, in percent.
    pub pin_size: u32,
    /// Its own look in 3D, if it has one.
    pub styles: Option<BTreeMap<String, String>>,
    /// The file that says which parts of it look different, once something is painted.
    pub painted: Option<String>,
    /// What is painted over the clean map.
    pub political: Vec<PoliticalView>,
    pub open: bool,
    pub pins: Vec<PinView>,
    pub roads: Vec<RoadView>,
    /// Where the party of the open campaign is on it.
    pub party: Option<PartyView>,
}

/// The window gives it back as it is to undo a step.
#[derive(Debug, Serialize, Deserialize)]
pub struct PartyView {
    pub x: u32,
    pub y: u32,
    /// When it was put there, in milliseconds since 1970.
    pub moved: i64,
    pub hidden: bool,
    pub open: bool,
}

impl From<PartyPlace> for PartyView {
    fn from(party: PartyPlace) -> PartyView {
        PartyView {
            x: party.at[0],
            y: party.at[1],
            moved: party.moved,
            hidden: party.hidden,
            open: party.visibility == Visibility::Open,
        }
    }
}

impl From<PartyView> for PartyPlace {
    fn from(party: PartyView) -> PartyPlace {
        PartyPlace {
            at: [party.x, party.y],
            moved: party.moved,
            hidden: party.hidden,
            visibility: match party.open {
                true => Visibility::Open,
                false => Visibility::Private,
            },
        }
    }
}

/// A road between two pins of the same map.
#[derive(Debug, Serialize)]
pub struct RoadView {
    pub id: Id,
    /// Its own name, or those of its pins.
    pub label: String,
    pub from: Id,
    pub to: Id,
    /// Measured like the place of a pin.
    pub points: Vec<[u32; 2]>,
    /// Made with a whole network, and not named by the user since.
    pub automatic: bool,
    /// Where the user bent it, if it was shaped by hand.
    pub joints: Option<Vec<[u32; 2]>>,
    /// Its own look in 3D, if it has one.
    pub style: Option<String>,
    pub open: bool,
}

#[derive(Debug, Serialize)]
pub struct PoliticalView {
    pub id: Id,
    pub name: String,
    /// The file that says which color each point has, once something is painted.
    pub colors: Option<String>,
    pub open: bool,
}

#[derive(Debug, Serialize)]
pub struct PinView {
    pub id: Id,
    pub open: bool,
    /// The record it opens.
    pub record: Option<Id>,
    pub label: String,
    /// The template of its record.
    pub template: Option<Id>,
    pub note: String,
    pub icon: String,
    pub color: String,
    /// Zoom, in percent of the fitted map, from which it is shown.
    pub from_zoom: u32,
    /// How large what stands there is, in percent.
    pub size: u32,
    /// How that looks in 3D, if not like the others.
    pub style: Option<String>,
    /// How its name is written over the map, if it is.
    pub lettering: Option<Lettering>,
    pub x: u32,
    pub y: u32,
}

/// The places where words stand that may be replaced.
#[derive(Debug, Serialize)]
pub struct WordsFound {
    pub passages: Vec<PassageView>,
    /// There are more than these.
    pub more: bool,
}

#[derive(Debug, Serialize)]
pub struct PassageView {
    pub item: Id,
    pub number: usize,
    pub seen: String,
    pub kind: &'static str,
    pub is_name: bool,
    pub page: Option<Named>,
    pub title: String,
    pub campaign: Option<Named>,
    pub before: String,
    pub found: String,
    pub after: String,
}

impl From<(Vec<Passage>, bool)> for WordsFound {
    fn from((passages, more): (Vec<Passage>, bool)) -> WordsFound {
        let passages = passages.into_iter().map(|p| PassageView {
            item: p.item,
            number: p.number,
            seen: p.seen,
            kind: p.kind,
            is_name: p.is_name,
            page: p.page.map(Named::from),
            title: p.title,
            campaign: p.campaign.map(Named::from),
            before: p.before,
            found: p.found,
            after: p.after,
        });
        WordsFound {
            passages: passages.collect(),
            more,
        }
    }
}

/// Something in the trash.
#[derive(Debug, Serialize)]
pub struct Deleted {
    pub id: Id,
    pub kind: &'static str,
    pub name: String,
    pub at: i64,
}

#[derive(Debug, Serialize)]
pub struct PageView {
    pub id: Id,
    pub name: String,
    pub standing: Option<&'static str>,
    /// Its places in campaigns, such as "The Salt Road › Characters & NPCs".
    pub roles: Vec<String>,
    /// Whether it may be put in categories of the world from here.
    pub in_world_categories: bool,
    pub session: Option<SessionView>,
    /// Its place on the timeline.
    pub event: Option<EventView>,
    /// Set when it is the page of a place, which has tabs.
    pub place: Option<PlaceView>,
    pub template: Option<Id>,
    pub categories: Vec<Id>,
    pub heading: FoundUnder,
    /// What else it is or was called.
    pub names: Vec<NameView>,
    pub pictures: Vec<PictureView>,
    pub fields: Vec<FieldView>,
    pub sections: Vec<SectionView>,
    /// Links that no field shows.
    pub links: Vec<LinkView>,
    pub linked_from: Vec<Named>,
}

/// What the page of a place has beside its main tab. Sections are named by their
/// identity; those that are nowhere here are on the main tab.
#[derive(Debug, Serialize)]
pub struct PlaceView {
    pub parents: Vec<Named>,
    pub people: Vec<LinkView>,
    pub places: Vec<LinkView>,
    pub events: Vec<timeline::EventRow>,
    pub notes: Vec<Id>,
    pub secrets: Vec<Id>,
    pub maps: Vec<Named>,
}

impl PlaceView {
    fn taken_from(place: PlacePage, in_campaign: bool) -> (Page, Option<PlaceView>) {
        let links = |links: Vec<Related>| links.into_iter().map(LinkView::from).collect();
        let ids = |sections: Vec<Shown>| sections.into_iter().map(|s| s.id).collect();
        let maps = place.page.maps.iter().map(|m| Named {
            id: m.id.clone(),
            name: name_of(&m.body),
        });
        let view = PlaceView {
            maps: maps.collect(),
            parents: place.parents.into_iter().map(Named::from).collect(),
            people: links(place.people),
            places: links(place.places),
            events: timeline::rows(place.events, in_campaign),
            notes: ids(place.campaign_notes),
            secrets: ids(place.secrets),
        };
        (place.page, Some(view))
    }
}

/// What the owner said about a text, link, map or pin.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Marks {
    /// Whether players may see it.
    pub open: bool,
    /// Marked "not decided yet".
    pub undecided: bool,
    /// The campaign says something else than the world here.
    pub differs: bool,
    pub details: Details,
}

/// Another name of a record.
#[derive(Debug, Serialize)]
pub struct NameView {
    pub id: Id,
    #[serde(flatten)]
    pub marks: Marks,
    pub name: String,
}

#[derive(Debug, Serialize)]
pub struct PictureView {
    pub id: Id,
    #[serde(flatten)]
    pub marks: Marks,
    pub image: String,
    pub caption: String,
}

pub fn marks(shown: &Shown) -> Marks {
    let body = &shown.body;
    let undecided = |w: &Writing| *w == Writing::Undecided;
    Marks {
        open: body.visibility() == Some(Visibility::Open),
        undecided: matches!(body, Body::Section { writing, .. } if undecided(writing)),
        differs: shown.mark == Mark::Differs,
        details: Details::of(body),
    }
}

/// A field of the record's template.
#[derive(Debug, Serialize)]
pub struct FieldView {
    pub id: Id,
    pub name: String,
    pub expects: FieldKind,
    pub values: Vec<ValueView>,
    pub links: Vec<LinkView>,
}

#[derive(Debug, Serialize)]
pub struct ValueView {
    pub id: Id,
    #[serde(flatten)]
    pub marks: Marks,
    pub content: Content,
}

#[derive(Debug, Serialize)]
pub struct LinkView {
    pub id: Id,
    #[serde(flatten)]
    pub marks: Marks,
    pub label: String,
    pub record: Id,
    pub name: String,
}

impl From<Related> for LinkView {
    fn from(r: Related) -> LinkView {
        LinkView {
            marks: marks(&r.link),
            id: r.link.id,
            label: r.label,
            record: r.record,
            name: r.name,
        }
    }
}

/// A link as a line of the network.
#[derive(Debug, Serialize)]
pub struct TieView {
    pub id: Id,
    pub from: Id,
    pub to: Id,
    pub key: Option<String>,
    pub name: String,
    pub inverse: String,
    pub details: Details,
}

impl From<Tie> for TieView {
    fn from(t: Tie) -> TieView {
        TieView {
            details: Details::of(&t.link.body),
            id: t.link.id,
            from: t.from,
            to: t.to,
            key: t.key,
            name: t.name,
            inverse: t.inverse,
        }
    }
}

/// An earlier text of a section or field.
#[derive(Debug, Serialize)]
pub struct Version {
    pub section: Id,
    pub title: String,
    pub content: Content,
    pub at: i64,
    pub here: bool,
}

#[derive(Debug, Serialize)]
pub struct BackupView {
    pub name: String,
    pub kind: &'static str,
    pub at: i64,
}

#[derive(Debug, Serialize)]
pub struct SectionView {
    pub id: Id,
    #[serde(flatten)]
    pub marks: Marks,
    /// The tab the user chose for it, if any.
    pub tab: String,
    pub title: String,
    pub content: Content,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct SideView {
    pub device_name: String,
    pub last_update: i64,
    pub changed_items: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct QuestionView {
    pub this: SideView,
    pub other: SideView,
    /// Names of what was changed differently on both.
    pub changed_on_both: Vec<String>,
}

pub fn worlds(store: &Store) -> Result<Vec<WorldView>> {
    let mut found = vec![];
    let mut deleted = store.trash()?;
    deleted.retain(|i| matches!(i.body, Body::Campaign { .. }));
    for world in store.all("world")? {
        let campaigns = store.children("campaign", &world.id)?;
        let deleted = deleted
            .iter()
            .filter(|c| matches!(&c.body, Body::Campaign { world: of, .. } if *of == world.id));
        found.push(WorldView {
            campaigns: campaigns.into_iter().map(named).collect(),
            deleted_campaigns: deleted.cloned().map(named).collect(),
            world: named(world),
        });
    }
    Ok(found)
}

pub fn goes_with(store: &Store, place: &str) -> Result<GoesWith> {
    let view = store.view(store.scope_of(place)?, Viewer::Owner)?;
    let mut found = GoesWith::default();
    let Some(own) = view.campaign() else {
        found.records = view.records()?.len();
        found.maps = view.maps()?.len();
        found.campaigns = store.children("campaign", place)?.len();
        return Ok(found);
    };
    for session in store.all("session")? {
        found.sessions += usize::from(view.item(&session.id)?.is_some());
    }
    found.combats = store.children("combat", own)?.len();
    let goes = |mark: &Mark| matches!(mark, Mark::CampaignOnly | Mark::NotYetCanon(_));
    let records = view.records()?;
    found.stay = records
        .iter()
        .filter(|r| matches!(&r.mark, Mark::From(from) if from == own))
        .count();
    let records = records.iter().filter(|r| goes(&r.mark)).count();
    found.records = records.saturating_sub(found.sessions);
    found.maps = view.maps()?.iter().filter(|m| goes(&m.mark)).count();
    Ok(found)
}

/// The one deleted last comes first.
pub fn deleted_worlds(store: &Store) -> Result<Vec<Named>> {
    let mut deleted = store.trash()?;
    deleted.retain(|i| matches!(i.body, Body::World { .. }));
    Ok(deleted.into_iter().map(named).collect())
}

/// What was deleted in a world or campaign, and from the records and maps it
/// has. A campaign's list also has what it took out of its world. What was
/// deleted last comes first.
pub fn trash(store: &Store, place: &str) -> Result<Vec<Deleted>> {
    let view = store.view(store.scope_of(place)?, Viewer::Owner)?;
    let of_world = store.view(Scope::World(view.world()), Viewer::Owner)?;
    let mut found = vec![];
    if let Some(campaign) = view.campaign() {
        for (id, body, at) in campaigns::taken_out(store, campaign, &of_world)? {
            // With its record it is out anyway.
            let whole = body.refs().into_iter().find(|(_, kind)| *kind == "record");
            let of = match whole {
                Some((record, _)) if !matches!(body, Body::Record { .. }) => {
                    match view.name(record)? {
                        Some(name) => name,
                        None => continue,
                    }
                }
                _ => String::new(),
            };
            let parts = [of, name_of(&body)];
            found.push(Deleted {
                name: parts
                    .into_iter()
                    .filter(|p| !p.is_empty())
                    .collect::<Vec<_>>()
                    .join(", "),
                kind: body.kind(),
                at,
                id,
            });
        }
    }
    for item in store.trash()? {
        let whole;
        let from = match (&item.body, item.body.home()) {
            (_, Some(Home::Campaign { campaign, .. })) => Some(campaign),
            (Body::Category { campaign, .. } | Body::Note { campaign, .. }, _) => campaign.as_ref(),
            (Body::Combat { campaign, .. }, _) => Some(campaign),
            (
                Body::Step { session, .. }
                | Body::Card { session, .. }
                | Body::Happening { session, .. },
                _,
            ) => {
                whole = store.get_any(session)?.map(|r| r.body);
                match whole.as_ref().and_then(Body::home) {
                    Some(Home::Campaign { campaign, .. }) => Some(campaign),
                    _ => None,
                }
            }
            (Body::Fighter { combat, .. }, _) => {
                whole = store.get_any(combat)?.map(|c| c.body);
                match &whole {
                    Some(Body::Combat { campaign, .. }) => Some(campaign),
                    _ => None,
                }
            }
            _ => None,
        };
        // The world also lists records that campaigns brought into it.
        let hidden = match view.campaign() {
            Some(own) => from.is_none_or(|c| c != own),
            None => match (from, item.body.home()) {
                (None, _) => false,
                // Without its campaign it would not be seen in the world.
                (Some(from), Some(Home::Campaign { standing, .. })) => {
                    *standing != Standing::Canon && store.get(from).is_err()
                }
                _ => true,
            },
        };
        if hidden {
            continue;
        }
        if let Some(name) = name_in_trash(store, &view, &item.body)? {
            found.push(Deleted {
                kind: item.body.kind(),
                name,
                at: item.at,
                id: item.id,
            });
        }
    }
    found.sort_by_key(|d| -d.at);
    Ok(found)
}

/// What was taken back or done again.
#[derive(Debug, Serialize)]
pub struct MovedView {
    id: Id,
    kind: &'static str,
    name: String,
    deleted: bool,
    came_back: bool,
    others: usize,
    done: bool,
    some_stays: bool,
}

pub fn moved(store: &Store, place: &str, moved: Moved) -> Result<MovedView> {
    let Moved { id, body, .. } = moved;
    // What a campaign says instead is about the same thing.
    let (about_id, about) = match &body {
        Body::Difference {
            item,
            world_version,
            ..
        } => (item.clone(), &**world_version),
        body => (id, body),
    };
    let view = store.view(store.scope_of(place)?, Viewer::Owner)?;
    let name = match name_in_trash(store, &view, about)? {
        Some(name) => name,
        None => name_by_owner(store, about)?,
    };
    Ok(MovedView {
        done: moved.done,
        id: about_id,
        kind: about.kind(),
        name,
        deleted: moved.deleted,
        came_back: moved.came_back,
        others: moved.others,
        some_stays: moved.some_stays,
    })
}

/// The name of what the trash does not list: its own, or those of what it joins.
fn name_by_owner(store: &Store, body: &Body) -> Result<String> {
    let own = name_of(body);
    if !own.is_empty() {
        return Ok(own);
    }
    let mut names = vec![];
    for (id, kind) in body.refs() {
        if !matches!(kind, "record" | "category" | "section" | "map") {
            continue;
        }
        if let Some(item) = store.get_any(id)? {
            names.push(name_of(&item.body));
        }
    }
    names.retain(|n| !n.is_empty());
    Ok(names.join(" – "))
}

fn name_in_trash(store: &Store, view: &View, body: &Body) -> Result<Option<String>> {
    let world = view.world();
    Ok(Some(match body {
        Body::Record {
            world: of, name, ..
        }
        | Body::Category {
            world: of, name, ..
        }
        | Body::Template {
            world: of, name, ..
        }
        | Body::Creature {
            world: of, name, ..
        }
        | Body::RandomTable {
            world: of, name, ..
        }
        | Body::Relation {
            world: of, name, ..
        }
        | Body::Campaign {
            world: of, name, ..
        } if of == world => name.clone(),
        Body::Field { template, name, .. } => match store.get_any(template)?.map(|t| t.body) {
            Some(Body::Template {
                world: of,
                name: template,
                ..
            }) if of == world => format!("{template}, {name}"),
            _ => return Ok(None),
        },
        Body::Note {
            world: of, text, ..
        } if of.as_deref().is_none_or(|w| w == world) => text.chars().take(80).collect(),
        Body::Event { record, .. } => match view.name(record)? {
            Some(record) => record,
            None => return Ok(None),
        },
        Body::Section { record, title, .. } => match view.name(record)? {
            Some(record) if title.is_empty() => record,
            Some(record) => format!("{record}, {title}"),
            None => return Ok(None),
        },
        Body::Name { record, .. } | Body::Picture { record, .. } => match view.name(record)? {
            Some(record) => format!("{record}, {}", name_of(body)),
            None => return Ok(None),
        },
        // Only its own campaign has it.
        Body::Combat { campaign, name, .. } if view.campaign() == Some(campaign) => name.clone(),
        Body::Fighter { combat, name, .. } => match view.item(combat)? {
            Some(combat) => [name_of(&combat.body), name.clone()]
                .into_iter()
                .filter(|part| !part.is_empty())
                .collect::<Vec<_>>()
                .join(", "),
            None => return Ok(None),
        },
        Body::Step { session, .. }
        | Body::Card { session, .. }
        | Body::Happening { session, .. } => match view.name(session)? {
            Some(session) => format!("{session}, {}", name_of(body)),
            None => return Ok(None),
        },
        Body::PoliticalMap { map, name, .. } => match view.item(map)? {
            Some(map) => format!("{}, {name}", name_of(&map.body)),
            None => return Ok(None),
        },
        Body::Pin {
            map, record, title, ..
        } => {
            if view.item(map)?.is_none() {
                return Ok(None);
            }
            let name = match record {
                Some(record) => view.name(record)?,
                None => None,
            };
            name.unwrap_or_else(|| title.clone())
        }
        Body::Road { map, .. } => match view.item(map)? {
            Some(_) => road_name(view, body, |pin| Ok(store.get_any(pin)?.map(|p| p.body)))?,
            None => return Ok(None),
        },
        _ => return Ok(None),
    }))
}

/// The name of a road. `pin` finds its pins, which may be in the trash.
pub fn road_name(
    view: &View,
    road: &Body,
    pin: impl Fn(&Id) -> Result<Option<Body>>,
) -> Result<String> {
    let Body::Road { name, from, to, .. } = road else {
        return Ok(String::new());
    };
    if !name.is_empty() {
        return Ok(name.clone());
    }
    let end = |id: &Id| -> Result<String> {
        Ok(match pin(id)? {
            Some(Body::Pin { record, title, .. }) => {
                let name = record.map(|r| view.name(&r)).transpose()?.flatten();
                name.unwrap_or(title)
            }
            _ => String::new(),
        })
    };
    Ok(format!("{} – {}", end(from)?, end(to)?))
}

fn named(item: Item) -> Named {
    Named {
        name: name_of(&item.body),
        id: item.id,
    }
}

pub fn sent(store: &Store) -> Result<Sent> {
    let status = store.sync_status()?;
    Ok(Sent {
        unsent: status.unsent,
        others_have_everything: status.others_have_everything,
    })
}

fn road_view(row: RoadRow) -> Option<RoadView> {
    let open = marks(&row.road).open;
    let Body::Road {
        from,
        to,
        points,
        automatic,
        joints,
        style,
        name,
        ..
    } = row.road.body
    else {
        return None;
    };
    Some(RoadView {
        open,
        from,
        to,
        points,
        automatic: automatic && name.is_empty(),
        joints,
        style,
        label: row.label,
        id: row.road.id,
    })
}

fn political_view(shown: Shown) -> PoliticalView {
    PoliticalView {
        name: name_of(&shown.body),
        open: marks(&shown).open,
        colors: match shown.body {
            Body::PoliticalMap { colors, .. } => colors,
            _ => None,
        },
        id: shown.id,
    }
}

pub fn map_view(page: MapPage) -> MapView {
    let mut shown = MapView {
        id: page.map.id.clone(),
        record: String::new(),
        name: name_of(&page.map.body),
        image: page.map.body.image().unwrap_or_default().into(),
        relief: None,
        coast: None,
        size: None,
        pin_size: 100,
        styles: None,
        painted: None,
        political: page.political.into_iter().map(political_view).collect(),
        open: marks(&page.map).open,
        pins: page.pins.into_iter().filter_map(pin_view).collect(),
        roads: page.roads.into_iter().filter_map(road_view).collect(),
        party: page.party.map(PartyView::from),
    };
    if let Body::Map {
        record,
        relief,
        coast,
        size,
        pin_size,
        styles,
        painted,
        ..
    } = page.map.body
    {
        shown = MapView {
            record,
            relief,
            coast,
            size,
            pin_size,
            styles,
            painted,
            ..shown
        };
    }
    shown
}

fn records_and_maps(view: &View, store: &Store) -> Result<(Vec<RecordRow>, Vec<MapView>)> {
    let differing = campaigns::differing(view, store)?;
    let mut pictures = view.first_pictures()?;
    // It could tell players something that is still a secret, as the template could.
    let mut species = match view.viewer() {
        Viewer::Owner => view.species()?,
        _ => HashMap::new(),
    };
    let mut records = vec![];
    let mut maps = vec![];
    let mut maps_of: HashMap<Id, Vec<Shown>> = HashMap::new();
    for map in view.maps()? {
        if let Body::Map { record, .. } = &map.body {
            maps_of.entry(record.clone()).or_default().push(map);
        }
    }
    for record in view.records()? {
        for map in maps_of.remove(&record.id).unwrap_or_default() {
            maps.push(map_view(view.map(&map.id)?));
        }
        // For players everything is simply there.
        let mark = match differing.contains(&record.id) && record.mark == Mark::World {
            true => &Mark::Differs,
            false => &record.mark,
        };
        let standing = campaigns::standing(mark, view.campaign().is_some());
        records.push(RecordRow {
            standing: standing.filter(|_| view.viewer() == Viewer::Owner),
            name: name_of(&record.body),
            template: match &record.body {
                // It could tell players something that is still a secret.
                Body::Record { template, .. } if view.viewer() == Viewer::Owner => template.clone(),
                _ => None,
            },
            species: species.remove(&record.id),
            picture: pictures.remove(&record.id),
            id: record.id,
        });
    }
    Ok((records, maps))
}

/// The tree of categories that the viewer may see, with the records in each.
fn categories(view: &View) -> Result<Vec<CategoryView>> {
    let mut categories: Vec<CategoryView> = vec![];
    // Those above the one at hand, from the main category down.
    let mut above: Vec<Id> = vec![];
    for row in view.categories()? {
        let id = row.category.id;
        above.truncate(row.depth);
        let records = view.records_in(&id, false)?;
        categories.push(CategoryView {
            name: name_of(&row.category.body),
            parent: above.last().cloned(),
            depth: row.depth,
            key: match &row.category.body {
                Body::Category { key, .. } => key.clone(),
                _ => None,
            },
            own: matches!(
                row.category.body,
                Body::Category {
                    campaign: Some(_),
                    ..
                }
            ),
            records: records.into_iter().map(|r| r.id).collect(),
            id: id.clone(),
        });
        above.push(id);
    }
    Ok(categories)
}

/// What players may see of a world or campaign, or one of them.
pub fn for_players(store: &Store, scope: Scope, viewer: Viewer) -> Result<ForPlayers> {
    let view = store.view(scope, viewer)?;
    let (records, maps) = records_and_maps(&view, store)?;
    Ok(ForPlayers {
        records,
        maps,
        headings: view
            .headings()?
            .into_iter()
            .map(|(key, records)| HeadingView { key, records })
            .collect(),
        calendar: store.calendar(view.world())?,
        week: store.week(view.world())?,
        today: view.today()?,
        near: view.near_today()?,
    })
}

pub fn overview(store: &Store, place: &str, revision: String) -> Result<Overview> {
    let view = store.view(store.scope_of(place)?, Viewer::Owner)?;
    let world = view.world();
    let (records, maps) = records_and_maps(&view, store)?;
    let relations = view.parts("relation", world)?.into_iter();
    let templates = view.parts("template", world)?.into_iter();
    let word_list = |which| -> Result<Option<WordListView>> {
        let list = view.word_list(which)?;
        Ok(list.map(|(field, listed)| WordListView { field, listed }))
    };
    Ok(Overview {
        revision,
        name: name_of(&store.get(place)?.body),
        campaign: campaigns::campaign(&view, store)?,
        records,
        maps,
        categories: categories(&view)?,
        templates: templates
            .map(|t| TemplateRow {
                name: name_of(&t.body),
                key: match t.body {
                    Body::Template { key, .. } => key,
                    _ => None,
                },
                id: t.id,
            })
            .collect(),
        relations: relations
            .filter_map(|r| match r.body {
                Body::Relation { name, inverse, .. } => Some(RelationView {
                    id: r.id,
                    name,
                    inverse,
                }),
                _ => None,
            })
            .collect(),
        species: word_list(WordList::Species)?,
        languages: word_list(WordList::Languages)?,
        misses_languages: store.misses_languages(world)?,
        calendar: store.calendar(world)?,
        week: store.week(world)?,
        today: view.today()?,
        near: view.near_today()?,
        starred: view.starred()?,
        notes: view.quick_notes()?.len(),
        sent: sent(store)?,
    })
}

fn pin_view(row: PinRow) -> Option<PinView> {
    let open = marks(&row.pin).open;
    let Body::Pin {
        x,
        y,
        record,
        note,
        icon,
        color,
        from_zoom,
        size,
        style,
        lettering,
        ..
    } = row.pin.body
    else {
        return None;
    };
    Some(PinView {
        open,
        record,
        id: row.pin.id,
        label: row.label,
        template: row.template,
        note,
        icon,
        color,
        from_zoom,
        size,
        style,
        lettering,
        x,
        y,
    })
}

pub fn page(store: &Store, view: &View, record: &str) -> Result<PageView> {
    let (page, place) = match view.as_place(view.page(record)?)? {
        Ok(place) => PlaceView::taken_from(place, view.campaign().is_some()),
        Err(page) => (page, None),
    };
    let sections = page.sections.into_iter().filter_map(|s| {
        let marks = marks(&s);
        match s.body {
            Body::Section {
                tab,
                title,
                content,
                ..
            } => Some(SectionView {
                id: s.id,
                marks,
                tab,
                title,
                content,
            }),
            _ => None,
        }
    });
    let names = page.names.into_iter().filter_map(|n| {
        let marks = marks(&n);
        match n.body {
            Body::Name { name, .. } => Some(NameView {
                id: n.id,
                marks,
                name,
            }),
            _ => None,
        }
    });
    let pictures = page.pictures.into_iter().filter_map(|p| {
        let marks = marks(&p);
        match p.body {
            Body::Picture { image, caption, .. } => Some(PictureView {
                id: p.id,
                marks,
                image,
                caption,
            }),
            _ => None,
        }
    });
    let fields = page.fields.into_iter().map(|f| FieldView {
        id: f.field,
        name: f.name,
        expects: f.expects,
        values: f.values.into_iter().filter_map(value).collect(),
        links: f.records.into_iter().map(LinkView::from).collect(),
    });
    let template = match &page.record.body {
        Body::Record { template, .. } => template.clone(),
        _ => None,
    };
    let owner = view.viewer() == Viewer::Owner;
    let roles = view.campaign_labels(record)?.into_iter().map(|label| {
        let path = [label.campaign_name].into_iter().chain(label.categories);
        path.collect::<Vec<_>>().join(" › ")
    });
    let heading = view.heading(record)?;
    let standing = campaigns::standing(&page.record.mark, view.campaign().is_some());
    let session = page.session.and_then(|s| campaigns::session(s.id, s.body));
    Ok(PageView {
        standing: standing.filter(|_| owner),
        // In the campaign its categories say it.
        roles: if view.campaign().is_none() {
            roles.collect()
        } else {
            vec![]
        },
        in_world_categories: campaigns::may_arrange_world(view, store, &page.record.body)?,
        session,
        place,
        event: page.event.and_then(timeline::event),
        // It could tell players something that is still a secret.
        template: template.filter(|_| owner),
        categories: page.categories,
        heading: FoundUnder {
            now: heading.now,
            chosen: heading.chosen.filter(|_| owner),
            asks: heading.asks && owner,
            offered: if owner { heading.offered } else { heading.now },
        },
        names: names.collect(),
        pictures: pictures.collect(),
        fields: fields.collect(),
        links: page.links.into_iter().map(LinkView::from).collect(),
        id: record.into(),
        name: name_of(&page.record.body),
        sections: sections.collect(),
        linked_from: page.mentioned_in.into_iter().map(Named::from).collect(),
    })
}

fn value(section: Shown) -> Option<ValueView> {
    let marks = marks(&section);
    match section.body {
        Body::Section { content, .. } => Some(ValueView {
            id: section.id,
            marks,
            content,
        }),
        _ => None,
    }
}

/// Saves this close together are one piece of work.
const ONE_SITTING: i64 = 10 * 60 * 1000;

/// Earlier texts of a page from the last 30 days, newest first. Of what was
/// written in one sitting, only the end is listed, and what was there before
/// the user went back to an earlier text.
pub fn versions(store: &Store, view: &View, record: &str) -> Result<Vec<Version>> {
    let page = view.page(record)?;
    let mut parts: Vec<(Id, String)> = vec![];
    for field in page.fields {
        let values = field.values.into_iter();
        parts.extend(values.map(|v| (v.id, field.name.clone())));
    }
    for section in page.sections {
        parts.push((section.id, name_of(&section.body)));
    }
    let mut found = vec![];
    for (id, title) in parts {
        for history in histories(store, view, &id)? {
            for (n, pair) in history.windows(2).enumerate() {
                let [newer, version] = pair else { continue };
                let (Body::Section { content, .. }, Body::Section { content: after, .. }) =
                    (&version.body, &newer.body)
                else {
                    continue;
                };
                let went_back = history[n + 2..]
                    .iter()
                    .any(|v| matches!(&v.body, Body::Section { content, .. } if content == after));
                let together = newer.device == version.device
                    && newer.at - version.at < ONE_SITTING
                    && !went_back;
                let empty = matches!(content, Content::Text(t) if t.trim().is_empty());
                if !together && !empty && content != after {
                    found.push(Version {
                        section: id.clone(),
                        title: title.clone(),
                        content: content.clone(),
                        at: version.at,
                        here: version.device == store.device_id(),
                    });
                }
            }
        }
    }
    found.sort_by_key(|v| -v.at);
    Ok(found)
}

/// What an item said, newest first and each beginning with what it says now: in
/// a campaign its own words, then those of the world.
fn histories(store: &Store, view: &View, id: &str) -> Result<Vec<Vec<Item>>> {
    let world = store.history(id)?;
    let Some(campaign) = view.campaign() else {
        return Ok(vec![world]);
    };
    let difference = store.history(&id_for("difference", campaign, id))?;
    let differs = difference.first().is_some_and(|d| !d.deleted);
    let mut own: Vec<Item> = difference
        .into_iter()
        .filter_map(|version| match version.body {
            Body::Difference {
                change: Change::Instead(body),
                ..
            } if !version.deleted => Some(Item {
                body: *body,
                id: id.into(),
                ..version
            }),
            _ => None,
        })
        .collect();
    if differs {
        own.extend(world);
        return Ok(vec![own]);
    }
    if let Some(now) = world.first().filter(|_| !own.is_empty()) {
        // Another sitting, however close: following the world drops a text.
        let device = String::new();
        own.insert(
            0,
            Item {
                device,
                ..now.clone()
            },
        );
        return Ok(vec![world, own]);
    }
    Ok(vec![world])
}

pub fn templates(view: &View) -> Result<Vec<TemplateView>> {
    let mut used: HashMap<Id, usize> = HashMap::new();
    for record in view.records()? {
        if let Body::Record {
            template: Some(template),
            ..
        } = record.body
        {
            *used.entry(template).or_default() += 1;
        }
    }
    let mut found = vec![];
    for template in view.parts("template", view.world())? {
        let fields = view.parts("field", &template.id)?.into_iter();
        found.push(TemplateView {
            name: name_of(&template.body),
            fields: fields
                .filter_map(|f| match f.body {
                    Body::Field { name, expects, .. } => Some(TemplateField {
                        id: f.id,
                        name,
                        expects,
                    }),
                    _ => None,
                })
                .collect(),
            used: used.get(&template.id).copied().unwrap_or(0),
            id: template.id,
        });
    }
    Ok(found)
}

pub fn notes(view: &View) -> Result<Vec<NoteView>> {
    let notes = view.quick_notes()?.into_iter();
    Ok(notes
        .filter_map(|n| match n.body {
            Body::Note { text, .. } => Some(NoteView {
                id: n.id,
                text,
                at: n.at,
            }),
            _ => None,
        })
        .collect())
}

/// Records with something the owner did not decide first, then the others.
pub fn gaps(view: &View) -> Result<Vec<GapView>> {
    let mut found: Vec<GapView> = vec![];
    for gap in view.gaps()? {
        if found.last().is_none_or(|f| f.record != gap.record.id) {
            found.push(GapView {
                record: gap.record.id,
                name: gap.record.name,
                undecided: vec![],
                empty: vec![],
                only_a_name: false,
            });
        }
        let Some(row) = found.last_mut() else {
            continue;
        };
        match gap.kind {
            GapKind::Undecided => row.undecided.push(gap.what),
            GapKind::Empty => row.empty.push(gap.what),
            GapKind::NothingWritten => row.only_a_name = true,
        }
    }
    found.sort_by_key(|g| g.undecided.is_empty());
    Ok(found)
}

pub fn backups(store: &Store) -> Result<Vec<BackupView>> {
    let all = store.all_backups()?.into_iter();
    Ok(all
        .map(|b| BackupView {
            name: b.name,
            kind: match b.kind {
                BackupKind::Full => "full",
                BackupKind::ThisComputer => "this_computer",
                BackupKind::OtherComputer => "other_computer",
                BackupKind::BeforeReturn => "before_return",
            },
            at: b.at,
        })
        .collect())
}

pub fn question_view(store: &Store, question: &Question) -> Result<QuestionView> {
    let mut names = vec![];
    for id in &question.changed_on_both {
        let Some(item) = store.get_any(id)? else {
            continue;
        };
        // A part of a page is only understood together with its record.
        let own = name_of(&item.body);
        let whole = match item.body.refs().first() {
            Some((id, "record" | "map" | "combat")) => store.get_any(id)?.map(|i| name_of(&i.body)),
            _ => None,
        };
        let parts = [whole.unwrap_or_default(), own];
        let parts: Vec<String> = parts.into_iter().filter(|p| !p.is_empty()).collect();
        names.push(parts.join(", "));
    }
    let side = |s: &Side| SideView {
        device_name: s.device_name.clone(),
        last_update: s.last_update,
        changed_items: s.changed_items,
    };
    Ok(QuestionView {
        this: side(&question.this),
        other: side(&question.other),
        changed_on_both: names,
    })
}

pub fn name_of(body: &Body) -> String {
    match body {
        Body::World { name }
        | Body::Campaign { name, .. }
        | Body::Record { name, .. }
        | Body::Map { name, .. }
        | Body::PoliticalMap { name, .. }
        | Body::Road { name, .. }
        | Body::Name { name, .. }
        | Body::Category { name, .. }
        | Body::Template { name, .. }
        | Body::Creature { name, .. }
        | Body::RandomTable { name, .. }
        | Body::Combat { name, .. }
        | Body::Fighter { name, .. }
        | Body::Card { name, .. } => name.clone(),
        Body::Step { name, .. } => in_words(name),
        Body::Happening { text, .. } => text.chars().take(80).collect(),
        Body::Section { title, .. } | Body::Pin { title, .. } => title.clone(),
        Body::Picture { caption, .. } => caption.clone(),
        _ => String::new(),
    }
}
/// Something that the search found.
#[derive(Debug, Serialize)]
pub struct Found {
    kind: &'static str,
    id: Id,
    name: String,
    item: Option<Id>,
    title: String,
    text: String,
    words: Vec<String>,
    through: Vec<FoundBy>,
    missing: Vec<String>,
    campaign: Option<Named>,
}

#[derive(Debug, Serialize)]
struct FoundBy {
    by: &'static str,
    name: String,
}

impl From<Match> for Found {
    fn from(m: Match) -> Found {
        let by = |through| {
            let (by, name) = match through {
                Through::Category(name) => ("category", name),
                Through::Linked(name) => ("linked", name),
                Through::Says(words) => ("says", words),
            };
            FoundBy { by, name }
        };
        Found {
            kind: match m.kind {
                MatchKind::Record => "record",
                MatchKind::Combat => "combat",
                MatchKind::Creature => "creature",
                MatchKind::RandomTable => "random_table",
                MatchKind::Category => "category",
                MatchKind::Campaign => "campaign",
                MatchKind::Note => "note",
                MatchKind::Step => "step",
            },
            id: m.id,
            name: m.name,
            item: m.item,
            title: m.title,
            text: m.text,
            words: m.words,
            through: m.through.into_iter().map(by).collect(),
            missing: m.missing,
            campaign: m.campaign.map(Named::from),
        }
    }
}
