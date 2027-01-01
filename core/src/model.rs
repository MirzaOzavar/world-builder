//! The kinds of data the application stores (design document, 7.1).
//!
//! Everything is an [`Item`]. An item is also the unit of merging: two
//! computers conflict only when both changed the same item. A page is therefore
//! split into sections, names, links and pictures, each an item of its own.
//!
//! These types are the saved format. Any change to them needs a new
//! [`DATA_VERSION`](crate::DATA_VERSION), a step in `upgrade.rs` and a test
//! that opens the older samples in `tests/formats`.

use crate::headings::Heading;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;

pub type Id = String;

/// How a campaign interacts with its world. There is no default on purpose:
/// the user must choose when creating the campaign.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CampaignMode {
    KeepDifferences,
    ChangeWorld,
    SeparateCopy,
}

/// The name of a pin in large letters over the map, as countries and seas have them on
/// printed maps. The window draws it, and keeps every number within what it can show.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Lettering {
    /// How high the letters are, in ten-thousandths of the longer side of the map.
    pub size: u32,
    /// From -100 to 100: a half circle with its ends up, a straight line, and a half
    /// circle with its middle up.
    pub curve: i32,
    /// How far it is turned clockwise, in degrees.
    pub turn: i32,
    /// What is added between two letters, in percent of their height.
    pub spacing: u32,
    /// The kind of letters, such as "land" or "water". The window knows the names, and
    /// shows what it does not know like land.
    pub kind: String,
    /// How far its middle is from the place of the pin, measured like that.
    pub dx: i32,
    pub dy: i32,
    /// It stands there instead of the pin, which is not shown.
    pub alone: bool,
}

/// Who may see something. New content is private.
#[derive(
    Debug, Clone, Copy, Default, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize,
)]
#[serde(rename_all = "snake_case")]
pub enum Visibility {
    #[default]
    Private,
    Open,
}

/// Whether something is true in the world.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Truth {
    #[default]
    True,
    Rumor,
    False,
}

/// How far the writing of a section is. "Undecided" is the user's own mark and
/// not the same as empty.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Writing {
    Undecided,
    #[default]
    Draft,
    Finished,
}

/// Where something was written, and whether it belongs to the world.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "in", rename_all = "snake_case")]
pub enum Home {
    #[default]
    World,
    Campaign {
        campaign: Id,
        standing: Standing,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Standing {
    /// Part of the world. The campaign is remembered as its source.
    Canon,
    /// Shown in the world as "campaign origin, not yet canon".
    Proposed,
    /// Belongs to the campaign alone, such as session notes, or anything in a
    /// campaign that is a separate copy.
    Own,
}

/// A point in the world's calendar, as exact as it is known.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct Date {
    pub year: i64,
    /// Counted from 1.
    pub month: Option<u16>,
    pub day: Option<u16>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Certainty {
    Exact,
    Estimated,
    #[default]
    Unknown,
}

/// When something happened: a range, how certain it is, and an order number
/// for events the dates alone cannot put in order.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct When {
    pub from: Option<Date>,
    pub to: Option<Date>,
    pub certainty: Certainty,
    pub order: i64,
    /// The user's own words, such as "early 256".
    pub words: String,
    /// The time on another plane, where it passes differently.
    pub elsewhere: String,
}

/// While something is valid. Both ends open means always.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Period {
    pub from: Option<Date>,
    pub to: Option<Date>,
    pub note: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Month {
    pub name: String,
    pub days: u16,
}

/// The days of the week, which go on over months and years. Without names there are none.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Week {
    pub days: Vec<String>,
    /// Which of them the first day of the year 1 is, counted from 0.
    pub first: u16,
}

/// The part of a day, as far as a story needs it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Hour {
    Morning,
    Day,
    Evening,
    Night,
}

/// Whether something was only planned or really took place.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Progress {
    #[default]
    Planned,
    Happened,
    Cancelled,
}

/// What wrote an event down, if it was not the user. What it came from may be gone by now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "by", rename_all = "snake_case")]
pub enum Source {
    /// The party came to a place.
    Party,
    /// The user planned it, and its day came.
    Day,
    /// A fight was over.
    Combat { combat: Id },
    /// A line of what happened in a session, which the user took over.
    Line { happening: Id },
}

/// How somebody takes part in a fight.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Part {
    Player,
    Enemy,
    /// The place itself, which only has a turn.
    Lair,
}

/// What somebody or something in the plan of a session is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CardKind {
    Person,
    Place,
    Item,
    Encounter,
    Clue,
    Other,
}

/// A state of a fighter, such as "Prone".
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Condition {
    pub name: String,
    /// The round in which it began. Zero is before the first turn.
    pub round: i64,
    /// Only for one that has levels.
    pub level: Option<u8>,
}

/// What a section holds.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", content = "value", rename_all = "snake_case")]
pub enum Content {
    /// Markdown. A link to a record is `[Name](record:identity)` and shows its name, or
    /// `[the king](record:identity#written)` and keeps its words.
    Text(String),
    /// Kept as written, so that nothing is rounded.
    Number(String),
    YesNo(bool),
    Date(When),
}

impl Default for Content {
    fn default() -> Self {
        Content::Text(String::new())
    }
}

/// What a template's field expects.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum FieldKind {
    Text,
    Number,
    YesNo,
    Date,
    Choice {
        options: Vec<String>,
    },
    /// Filled from the record's links of one relation. With `inverse`, from the
    /// links that point to it: the leader of a guild is who leads it.
    Records {
        relation: Id,
        inverse: bool,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Change {
    /// The campaign's version of the item.
    Instead(Box<Body>),
    /// The item does not exist in the campaign.
    Removed,
}

// The variants differ in size, but bodies are read one at a time and written
// out as text, so boxing the large ones would only make them harder to use.
#[allow(clippy::large_enum_variant)]
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Body {
    World {
        name: String,
    },
    Calendar {
        world: Id,
        months: Vec<Month>,
        week: Week,
    },
    Category {
        world: Id,
        /// Set on categories of a campaign's workspace.
        campaign: Option<Id>,
        parent: Option<Id>,
        name: String,
        /// Which default category it is, so that it can be translated.
        key: Option<String>,
        position: i64,
        hidden: bool,
        /// The world category that shows a campaign category's records.
        maps_to: Option<Id>,
    },
    /// A type of link. The same name in both directions means that direction
    /// does not matter, as in "allied with".
    Relation {
        world: Id,
        name: String,
        inverse: String,
        key: Option<String>,
    },
    Template {
        world: Id,
        name: String,
        key: Option<String>,
        position: i64,
    },
    Field {
        template: Id,
        name: String,
        key: Option<String>,
        expects: FieldKind,
        position: i64,
    },
    Campaign {
        world: Id,
        name: String,
        mode: CampaignMode,
    },
    Record {
        world: Id,
        name: String,
        template: Option<Id>,
        home: Home,
        /// The world's record, on those of a separate-copy campaign.
        copy_of: Option<Id>,
        /// When it was made, in milliseconds since 1970. The history forgets
        /// this after 30 days.
        created: i64,
    },
    /// Another name of a record, such as a title or a former name.
    Name {
        record: Id,
        name: String,
        note: String,
        period: Period,
        visibility: Visibility,
        home: Home,
    },
    Section {
        record: Id,
        /// Set when this is the value of a template's field. A field can have
        /// several values with different periods.
        field: Option<Id>,
        /// The tab or heading it is shown under. Empty for the main part.
        tab: String,
        title: String,
        content: Content,
        period: Period,
        position: i64,
        visibility: Visibility,
        truth: Truth,
        /// Who believes it, if it is not simply known.
        believed_by: String,
        writing: Writing,
        home: Home,
    },
    Link {
        from: Id,
        to: Id,
        relation: Id,
        note: String,
        period: Period,
        visibility: Visibility,
        truth: Truth,
        home: Home,
    },
    /// Makes a record an event. Its participants are links.
    Event {
        record: Id,
        when: When,
        progress: Progress,
        source: Option<Source>,
        truth: Truth,
        visibility: Visibility,
        home: Home,
    },
    /// Makes a campaign's record a game session.
    Session {
        record: Id,
        number: i64,
        /// The real date, as year-month-day.
        played_on: Option<String>,
        progress: Progress,
    },
    /// A place where the party came during a session. The same place can come again.
    Stop {
        /// The session's record.
        session: Id,
        /// The record of the place. Its pins say where it is on a map.
        place: Id,
        position: i64,
    },
    /// A part of the plan of a session.
    Step {
        /// The session's record.
        session: Id,
        /// Plain text, but for links to records, written as in the text of a section.
        name: String,
        /// What the owner prepared for it.
        text: String,
        /// How far it stands under the steps before it, 0 to [`DEEPEST_STEP`].
        level: u8,
        progress: Progress,
        position: i64,
    },
    /// Somebody or something that the party may meet in a session. It is either
    /// something that is there already, or only this card, and then no record knows it.
    Card {
        /// The session's record.
        session: Id,
        /// The step it is prepared for. Without one it is for the whole session.
        step: Option<Id>,
        what: CardKind,
        /// Its own name, or the one its record or fight had when it was added.
        name: String,
        about: String,
        record: Option<Id>,
        combat: Option<Id>,
        position: i64,
    },
    /// One line about what happened while a session was played.
    Happening {
        /// The session's record.
        session: Id,
        /// The step that was open then. It may be gone by now.
        step: Option<Id>,
        text: String,
        /// When it was written, in milliseconds since 1970.
        written: i64,
        /// The user does not want it on the timeline, and is not asked again.
        left_out: bool,
    },
    /// A secret or clue: a text that the players of a campaign do not know at first.
    Secret {
        campaign: Id,
        section: Id,
        /// The record of the session in which they learned it.
        learned_in: Option<Id>,
    },
    /// Something that only some players of a campaign may see. It is private itself: what
    /// is open is open to all of them, also to those who join later.
    ShownTo {
        campaign: Id,
        item: Id,
        /// What kind of item that is.
        of: String,
        /// The records of their characters.
        players: Vec<Id>,
    },
    /// The heading under which players find a record, if the user chose it. One of the
    /// world counts in its campaigns too, unless they have their own.
    Heading {
        record: Id,
        campaign: Option<Id>,
        heading: Heading,
    },
    /// A fight of a campaign, prepared or being played.
    Combat {
        campaign: Id,
        name: String,
        position: i64,
        /// Zero until the first turn.
        round: i64,
        /// The fighter whose turn it is. It may have been taken out since.
        turn: Option<Id>,
    },
    /// A creature the user wrote down, to be used in the fights of every campaign.
    Creature {
        world: Id,
        name: String,
        /// Its size and kind, in one line.
        about: String,
        armor: Option<i64>,
        hp: Option<i64>,
        /// What it adds to its initiative.
        initiative: Option<i64>,
        /// How dangerous it is, such as "1/4".
        challenge: String,
        /// Everything else, a line for each ability or action.
        text: String,
    },
    /// A list of the user's own from which one entry is taken by chance, such as names,
    /// rumors or loot. Every campaign of the world can use it.
    RandomTable {
        world: Id,
        name: String,
        /// What its entries are, such as "people" or "loot". Another version may know
        /// more of them than this one.
        gives: String,
        /// Whose names they are, if they are names of people.
        people: String,
        /// One on each line.
        entries: String,
    },
    /// Somebody who takes part in a fight. Its position is its place in the order.
    Fighter {
        combat: Id,
        part: Part,
        /// The character it was added from.
        record: Option<Id>,
        /// What kind of creature it is: one the user wrote, which may be gone by now,
        /// or one of the ready ones that come with the application.
        creature: Option<Id>,
        /// Empty until the user wrote one.
        name: String,
        /// The same for enemies that were added together, which are of one kind.
        group: Option<Id>,
        /// Its number among them, from 1.
        number: Option<u32>,
        initiative: Option<i64>,
        armor: Option<i64>,
        hp: Option<i64>,
        max_hp: Option<i64>,
        temp_hp: i64,
        conditions: Vec<Condition>,
        position: i64,
    },
    Membership {
        record: Id,
        category: Id,
    },
    /// A record that the user keeps at hand, in the world or in one of its campaigns.
    Star {
        record: Id,
        /// Empty for the world's own list.
        campaign: Option<Id>,
    },
    Map {
        /// What the map shows: a city, or a page made for the map itself.
        record: Id,
        name: String,
        /// SHA-256 of the image file.
        image: String,
        /// The heights the user corrected, in a file that is kept like an image.
        /// Without one the window estimates them from the image.
        relief: Option<String>,
        /// What is land, sea and fresh water, in a file that is kept like an
        /// image. The window draws a clean map from it, once the user asked for one.
        coast: Option<String>,
        /// How wide and high the land on it is, in thousandths of a mile, once the
        /// user said so.
        size: Option<[u32; 2]>,
        /// How large all of its pins are, in percent of the usual size. The size of a
        /// single pin is a part of this.
        pin_size: u32,
        /// How each part of it looks in 3D, such as "forest": "autumn", if it has a look
        /// of its own. Without one it looks like all maps on the computer that shows it.
        /// The window knows the names, and shows what it does not know as usual.
        styles: Option<BTreeMap<String, String>>,
        /// Which parts of it look different from the rest, in a file that is kept like an
        /// image. Nothing before the first stroke.
        painted: Option<String>,
        position: i64,
        visibility: Visibility,
        home: Home,
    },
    /// Colors painted over the clean map of a map, such as realms and regions. A map
    /// can have several, and all of them share its coast and its pins.
    PoliticalMap {
        map: Id,
        name: String,
        /// Which color each point has, in a file that is kept like an image. Nothing
        /// before the first stroke.
        colors: Option<String>,
        position: i64,
        visibility: Visibility,
        home: Home,
    },
    Picture {
        record: Id,
        image: String,
        caption: String,
        position: i64,
        visibility: Visibility,
        home: Home,
    },
    Pin {
        map: Id,
        /// A pin can stand alone, with only a title and a note.
        record: Option<Id>,
        title: String,
        note: String,
        /// Position relative to the image, 0 to [`PIN_RANGE`].
        x: u32,
        y: u32,
        icon: String,
        color: String,
        /// Zoom, in percent of the fitted map, from which the pin is shown.
        from_zoom: u32,
        /// How large what stands there is, in percent of the usual size.
        size: u32,
        /// How what stands there looks in 3D, if not like the other buildings of the map.
        style: Option<String>,
        /// How its name is written over the map, if it is.
        lettering: Option<Lettering>,
        visibility: Visibility,
        home: Home,
    },
    /// Where the party of a campaign is on one map. There is at most one for each map,
    /// and it is no pin: it stands anywhere, and opens nothing.
    Party {
        campaign: Id,
        map: Id,
        /// Measured like the place of a pin.
        x: u32,
        y: u32,
        /// When it was put there, in milliseconds since 1970.
        moved: i64,
        /// The user does not want to see it for now. Then players do not see it either.
        hidden: bool,
        visibility: Visibility,
    },
    /// The date up to which the story of a world or of one campaign has come. There is
    /// at most one for each, and it has a month and a day.
    Today {
        world: Id,
        campaign: Option<Id>,
        date: Date,
        hour: Option<Hour>,
    },
    /// A road between two pins of a map. It follows the land, and is not shown while
    /// one of its pins is gone.
    Road {
        map: Id,
        from: Id,
        to: Id,
        /// Empty while it is called after its pins.
        name: String,
        /// The way it takes, from one pin to the other, measured like the place of a pin.
        points: Vec<[u32; 2]>,
        /// Where the user bent it, from one pin to the other: it goes smoothly through
        /// these places, and straight if there are none. Nothing while its way is the
        /// one that the application found.
        joints: Option<Vec<[u32; 2]>>,
        /// Made together with others by the application, which may replace it with
        /// a better one. False for a road that the user made.
        automatic: bool,
        /// How it looks in 3D, if not like the other roads of the map.
        style: Option<String>,
        visibility: Visibility,
        home: Home,
    },
    /// Where one campaign departs from the world.
    Difference {
        campaign: Id,
        item: Id,
        change: Change,
        /// The world's version when the difference was made. It tells what the
        /// campaign changed, and whether the world has moved on since.
        world_version: Box<Body>,
    },
    /// A quick note that has not been filed yet.
    Note {
        world: Option<Id>,
        campaign: Option<Id>,
        text: String,
    },
}

/// Three levels, such as a part, a scene in it, and an encounter there.
pub const DEEPEST_STEP: u8 = 2;
pub const PIN_RANGE: u32 = 1_000_000;
/// Far more than a road on the largest map needs.
pub const LONGEST_ROAD: usize = 4000;
/// How often a road can be bent by hand.
pub const MOST_JOINTS: usize = 300;

/// The kinds of items that have a [`Visibility`]. Nothing for the others, which is the
/// kind of no item.
fn can_be_hidden(kind: &str) -> &'static str {
    const KINDS: [&str; 9] = [
        "name",
        "section",
        "link",
        "event",
        "map",
        "political_map",
        "picture",
        "pin",
        "road",
    ];
    KINDS.into_iter().find(|k| *k == kind).unwrap_or_default()
}

impl Body {
    pub fn kind(&self) -> &'static str {
        match self {
            Body::World { .. } => "world",
            Body::Calendar { .. } => "calendar",
            Body::Category { .. } => "category",
            Body::Relation { .. } => "relation",
            Body::Template { .. } => "template",
            Body::Field { .. } => "field",
            Body::Campaign { .. } => "campaign",
            Body::Record { .. } => "record",
            Body::Name { .. } => "name",
            Body::Section { .. } => "section",
            Body::Link { .. } => "link",
            Body::Event { .. } => "event",
            Body::Session { .. } => "session",
            Body::Stop { .. } => "stop",
            Body::Step { .. } => "step",
            Body::Card { .. } => "card",
            Body::Happening { .. } => "happening",
            Body::Secret { .. } => "secret",
            Body::ShownTo { .. } => "shown_to",
            Body::Heading { .. } => "heading",
            Body::Creature { .. } => "creature",
            Body::RandomTable { .. } => "random_table",
            Body::Combat { .. } => "combat",
            Body::Fighter { .. } => "fighter",
            Body::Membership { .. } => "membership",
            Body::Star { .. } => "star",
            Body::Map { .. } => "map",
            Body::PoliticalMap { .. } => "political_map",
            Body::Picture { .. } => "picture",
            Body::Pin { .. } => "pin",
            Body::Party { .. } => "party",
            Body::Today { .. } => "today",
            Body::Road { .. } => "road",
            Body::Difference { .. } => "difference",
            Body::Note { .. } => "note",
        }
    }

    /// Items this one mentions, each with the kind it must be. The first is the
    /// one it belongs to.
    pub fn refs(&self) -> Vec<(&Id, &'static str)> {
        let mut refs = vec![];
        match self {
            Body::World { .. } => {}
            Body::Calendar { world, .. }
            | Body::Relation { world, .. }
            | Body::Template { world, .. }
            | Body::Creature { world, .. }
            | Body::RandomTable { world, .. }
            | Body::Campaign { world, .. } => refs.push((world, "world")),
            Body::Category {
                world,
                campaign,
                parent,
                maps_to,
                ..
            } => {
                refs.push((world, "world"));
                refs.extend(campaign.iter().map(|c| (c, "campaign")));
                refs.extend(parent.iter().chain(maps_to).map(|c| (c, "category")));
            }
            Body::Field {
                template, expects, ..
            } => {
                refs.push((template, "template"));
                if let FieldKind::Records { relation, .. } = expects {
                    refs.push((relation, "relation"));
                }
            }
            Body::Record {
                world,
                template,
                copy_of,
                ..
            } => {
                refs.push((world, "world"));
                refs.extend(template.iter().map(|t| (t, "template")));
                refs.extend(copy_of.iter().map(|r| (r, "record")));
            }
            Body::Section { record, field, .. } => {
                refs.push((record, "record"));
                refs.extend(field.iter().map(|f| (f, "field")));
            }
            Body::Name { record, .. }
            | Body::Event { record, .. }
            | Body::Session { record, .. }
            | Body::Map { record, .. }
            | Body::Picture { record, .. } => refs.push((record, "record")),
            Body::Link {
                from, to, relation, ..
            } => {
                refs.extend([(from, "record"), (to, "record"), (relation, "relation")]);
            }
            Body::Stop { session, place, .. } => {
                refs.extend([(session, "record"), (place, "record")]);
            }
            Body::Step { session, .. } => refs.push((session, "record")),
            Body::Card {
                session,
                step,
                record,
                combat,
                ..
            } => {
                refs.push((session, "record"));
                refs.extend(step.iter().map(|s| (s, "step")));
                refs.extend(record.iter().map(|r| (r, "record")));
                refs.extend(combat.iter().map(|c| (c, "combat")));
            }
            Body::Happening { session, step, .. } => {
                refs.push((session, "record"));
                refs.extend(step.iter().map(|s| (s, "step")));
            }
            Body::Secret {
                campaign,
                section,
                learned_in,
            } => {
                refs.extend([(campaign, "campaign"), (section, "section")]);
                refs.extend(learned_in.iter().map(|s| (s, "record")));
            }
            Body::ShownTo {
                campaign,
                item,
                of,
                players,
            } => {
                refs.extend([(campaign, "campaign"), (item, can_be_hidden(of))]);
                refs.extend(players.iter().map(|p| (p, "record")));
            }
            // Whose turn it is may be gone by now, so that is not asked for.
            Body::Combat { campaign, .. } => refs.push((campaign, "campaign")),
            Body::Fighter { combat, record, .. } => {
                refs.push((combat, "combat"));
                refs.extend(record.iter().map(|r| (r, "record")));
            }
            Body::Membership { record, category } => {
                refs.extend([(record, "record"), (category, "category")]);
            }
            Body::Star { record, campaign }
            | Body::Heading {
                record, campaign, ..
            } => {
                refs.push((record, "record"));
                refs.extend(campaign.iter().map(|c| (c, "campaign")));
            }
            Body::PoliticalMap { map, .. } => refs.push((map, "map")),
            Body::Pin { map, record, .. } => {
                refs.push((map, "map"));
                refs.extend(record.iter().map(|r| (r, "record")));
            }
            Body::Party { campaign, map, .. } => {
                refs.extend([(campaign, "campaign"), (map, "map")]);
            }
            Body::Today {
                world, campaign, ..
            } => {
                refs.push((world, "world"));
                refs.extend(campaign.iter().map(|c| (c, "campaign")));
            }
            Body::Road { map, from, to, .. } => {
                refs.extend([(map, "map"), (from, "pin"), (to, "pin")]);
            }
            Body::Difference {
                campaign,
                item,
                change,
                world_version,
            } => {
                refs.extend([(campaign, "campaign"), (item, world_version.kind())]);
                if let Change::Instead(body) = change {
                    refs.extend(body.refs());
                }
            }
            Body::Note {
                world, campaign, ..
            } => {
                refs.extend(world.iter().map(|w| (w, "world")));
                refs.extend(campaign.iter().map(|c| (c, "campaign")));
            }
        }
        if let Some(Home::Campaign { campaign, .. }) = self.home() {
            refs.push((campaign, "campaign"));
        }
        refs
    }

    pub fn home(&self) -> Option<&Home> {
        match self {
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

    pub fn visibility(&self) -> Option<Visibility> {
        match self {
            Body::Name { visibility, .. }
            | Body::Section { visibility, .. }
            | Body::Link { visibility, .. }
            | Body::Event { visibility, .. }
            | Body::Map { visibility, .. }
            | Body::PoliticalMap { visibility, .. }
            | Body::Picture { visibility, .. }
            | Body::Pin { visibility, .. }
            | Body::Party { visibility, .. }
            | Body::Road { visibility, .. } => Some(*visibility),
            _ => None,
        }
    }

    /// Says who may see it, if this is something that can be hidden.
    pub fn set_visibility(&mut self, to: Visibility) -> bool {
        match self {
            Body::Name { visibility, .. }
            | Body::Section { visibility, .. }
            | Body::Link { visibility, .. }
            | Body::Event { visibility, .. }
            | Body::Map { visibility, .. }
            | Body::PoliticalMap { visibility, .. }
            | Body::Picture { visibility, .. }
            | Body::Pin { visibility, .. }
            | Body::Party { visibility, .. }
            | Body::Road { visibility, .. } => *visibility = to,
            _ => return false,
        }
        true
    }

    pub fn position(&self) -> Option<i64> {
        self.clone().position_mut().copied()
    }

    pub(crate) fn position_mut(&mut self) -> Option<&mut i64> {
        match self {
            Body::Category { position, .. }
            | Body::Template { position, .. }
            | Body::Field { position, .. }
            | Body::Section { position, .. }
            | Body::Map { position, .. }
            | Body::PoliticalMap { position, .. }
            | Body::Picture { position, .. }
            | Body::Stop { position, .. }
            | Body::Step { position, .. }
            | Body::Card { position, .. }
            | Body::Combat { position, .. }
            | Body::Fighter { position, .. } => Some(position),
            _ => None,
        }
    }

    pub fn image(&self) -> Option<&str> {
        match self {
            Body::Map { image, .. } | Body::Picture { image, .. } => Some(image),
            _ => None,
        }
    }

    /// Files this body needs: images, the relief, coast and painted looks of a map, and
    /// the colors of a political map, also inside a campaign's version.
    pub fn images(&self) -> Vec<&str> {
        match self {
            Body::Difference {
                change,
                world_version,
                ..
            } => {
                let mut images = world_version.images();
                if let Change::Instead(body) = change {
                    images.extend(body.images());
                }
                images
            }
            Body::Map {
                image,
                relief,
                coast,
                painted,
                ..
            } => {
                let made = relief.iter().chain(coast).chain(painted);
                let made = made.map(String::as_str);
                made.chain([image.as_str()]).collect()
            }
            Body::PoliticalMap { colors, .. } => colors.iter().map(String::as_str).collect(),
            _ => self.image().into_iter().collect(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Item {
    pub id: Id,
    pub body: Body,
    pub deleted: bool,
    /// When it was last changed, in milliseconds since 1970.
    pub at: i64,
    /// The device that changed it.
    pub device: String,
}

pub fn new_id() -> Id {
    uuid::Uuid::new_v4().to_string()
}

/// An identity made from what the item is about. Two computers that create the
/// same thing while offline (say, a difference of one campaign for one section)
/// then produce one item instead of a duplicate.
pub fn id_for(kind: &str, a: &str, b: &str) -> Id {
    format!("{kind}-{}", &sha256(format!("{a}\n{b}").as_bytes())[..32])
}

pub fn sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
