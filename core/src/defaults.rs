//! What a new world starts with: the sixteen categories of the design document
//! (section 3), types of links, ready templates and a plain calendar. All of it
//! can be changed or deleted by the user. No lore is included.
//!
//! Identities of defaults are made from their key and are the same on every
//! computer, so a later version can add defaults without making doubles.

use crate::Result;
use crate::model::{Body, FieldKind, Id, Month, Week, id_for};
use crate::store::Store;
use crate::structure::STEP;

#[rustfmt::skip]
pub(crate) const CATEGORIES: [(&str, &[&str]); 16] = [
    ("World Overview", &["Introduction", "World at a Glance", "Fundamental World Rules", "World Status", "Glossary"]),
    ("World Atlas", &["World Maps", "Regional Maps", "Local Maps", "Settlements & Locations", "Points of Interest", "Map Layers", "Routes & Connections"]),
    ("Cosmology & Universe", &["Origin of the Universe", "Structure of the Universe", "Celestial Bodies & Systems", "Dimensions & Realms", "Interdimensional Travel", "Cosmic Phenomena"]),
    ("Geography & Environment", &["Continents & Regions", "Oceans & Water Bodies", "Terrain & Landforms", "Climate & Weather", "Biomes & Ecosystems", "Natural Resources", "Natural Wonders & Anomalies"]),
    ("Nations & Politics", &["Nations & Sovereignties", "Governments & Leadership", "Political Boundaries", "Diplomacy & Alliances", "International Conflicts", "Territorial Claims", "Laws & Justice Systems"]),
    ("History & Chronology", &["Historical Ages & Eras", "World Timeline", "Calendars & Timekeeping", "Ancient Civilizations", "Rise & Fall of Nations", "Major Wars & Catastrophes", "Historical Figures", "Historical Mysteries"]),
    ("Species & Peoples", &["Species & Lineages", "Origins & Evolution", "Population Distribution", "Ethnic & Cultural Groups", "Migration & Diasporas", "Interspecies Relations", "Languages & Naming Traditions"]),
    ("Characters", &["Character Directory", "Biographies", "Character Relationships", "Families & Genealogies", "Titles & Occupations", "Affiliations", "Character History"]),
    ("Society & Cultures", &["Social Structures", "Family & Community", "Customs & Traditions", "Festivals & Holidays", "Food & Cuisine", "Art, Music & Literature", "Education & Scholarship", "Architecture & Fashion", "Social Issues & Taboos"]),
    ("Beliefs & Mythology", &["Religions & Belief Systems", "Deities & Divine Entities", "Religious Institutions", "Practices & Rituals", "Sacred Sites & Relics", "Religious Orders & Sects", "Myths & Legends", "Philosophies & Ideologies", "Supernatural Events"]),
    ("World Systems & Phenomena", &["Natural Laws", "Extraordinary Abilities & Powers", "Origins & Sources of Power", "Schools & Traditions", "Rules & Limitations", "Special Materials & Artifacts", "Research & Institutions", "Restricted Practices", "Unexplained Phenomena"]),
    ("Economy & Technology", &["Currencies & Monetary Systems", "Trade Routes & Commerce", "Agriculture & Industry", "Guilds & Corporations", "Transportation & Communication", "Science & Research", "Technology & Engineering", "Energy & Infrastructure", "Economic Inequality & Resources"]),
    ("Military & Warfare", &["Military Organizations", "Ranks & Command Structures", "Military Doctrines", "Weapons & Equipment", "Defensive Structures", "Land, Naval, Aerial & Space Warfare", "Military Technology", "Historical Military Campaigns"]),
    ("Organizations & Factions", &["Political Organizations", "Guilds & Trade Associations", "Scientific & Academic Institutions", "Religious Organizations", "Criminal Organizations", "Secret Societies", "Independent Groups", "Faction Relationships"]),
    ("Life & Ecology", &["Fauna", "Flora", "Habitats", "Extinct Species", "Intelligent Life", "Legendary & Extraordinary Creatures", "Ecological Threats"]),
    ("Worldbuilder's Archive", &["Hidden Truths & World Secrets", "Unresolved Lore Questions", "Ideas & Concepts", "Worldbuilding Research", "Retcons & Continuity Notes", "Development Log", "Unused Concepts"]),
];

/// The name of the field of a character. Its key is made from it.
pub(crate) const LANGUAGES: &str = "Known Languages";

/// The workspace of a campaign (section 4): name, the world category that shows
/// its records, subcategories. They fit any game and ruleset. A campaign that is
/// there already keeps what it has.
#[rustfmt::skip]
pub(crate) const CAMPAIGN_CATEGORIES: [(&str, Option<&str>, &[&str]); 14] = [
    ("Storyline & DM Dashboard", None, &["Session Overview", "Session Details", "Encounter Tracker", "Ongoing Events", "Temporary Notes"]),
    ("Party Management", None, &["Headquarters", "Properties & Settlements", "Personnel & Assignments", "Questboard", "Treasure & Resources"]),
    ("Player Characters", Some("characters"), &["Backgrounds", "Personal Goals", "Character Arcs"]),
    ("Campaign Chronicle", None, &["Acts", "Chapters", "Sessions", "Story Recaps"]),
    ("Quests & Objectives", None, &["Main Quests", "Side Quests", "Potential Quests"]),
    ("Characters & NPCs", Some("characters"), &["Main Characters", "Side Characters", "Antagonists", "Independent Characters"]),
    ("Campaign Locations", Some("world_atlas"), &["Nations", "Regions", "Settlements", "Buildings", "Points of Interest", "Other Locations"]),
    ("Factions & Reputation", Some("organizations_factions"), &["Allies", "Rivals & Enemies", "Reputation & Favors"]),
    ("Chronological Timeline", None, &[]),
    ("Party Investigations", None, &["Ongoing Investigations", "Clues", "Discoveries", "Unresolved Mysteries"]),
    ("Handouts & Player Knowledge", None, &["Handouts", "Known Facts", "Rumors Heard"]),
    ("DM Workshop", None, &["Ideas & Concepts", "Homebrew Mechanics", "Encounters", "Dungeons", "Puzzles"]),
    ("Table & House Rules", None, &["Players", "House Rules", "Schedule"]),
    ("Campaign Archive", None, &["Detailed Lore", "Antagonists' Plans", "Secrets", "Artifacts"]),
];

/// Key, name, and the name seen from the other side.
#[rustfmt::skip]
/// Names that the user changes for a world of its own.
const WEEKDAYS: [&str; 7] = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
];

const RELATIONS: [(&str, &str, &str); 22] = [
    ("located_in", "located in", "contains"),
    ("lives_in", "lives in", "home of"),
    ("born_in", "born in", "birthplace of"),
    ("member_of", "member of", "has member"),
    ("part_of", "part of", "consists of"),
    ("leads", "leads", "led by"),
    ("governs", "governs", "governed by"),
    ("owns", "owns", "owned by"),
    ("serves", "serves", "served by"),
    ("worships", "worships", "worshipped by"),
    ("created", "created", "created by"),
    ("parent_of", "parent of", "child of"),
    ("teacher_of", "teacher of", "student of"),
    ("sibling_of", "sibling of", "sibling of"),
    ("married_to", "married to", "married to"),
    ("friend_of", "friend of", "friend of"),
    ("rival_of", "rival of", "rival of"),
    ("allied_with", "allied with", "allied with"),
    ("enemy_of", "enemy of", "enemy of"),
    ("took_part_in", "took part in", "participant"),
    ("happened_in", "happened in", "scene of"),
    ("related_to", "related to", "related to"),
];

enum Kind {
    Text,
    Number,
    Date,
    Choice(&'static [&'static str]),
    /// Records at the far end of a link that starts here.
    To(&'static str),
    /// Records whose link of this type points here.
    From(&'static str),
}
use Kind::{Choice, From, Number, Text, To};

/// The name of a field and what it expects.
type Fields = &'static [(&'static str, Kind)];

#[rustfmt::skip]
const TEMPLATES: [(&str, &str, Fields); 5] = [
    ("character", "Character", &[
        ("Species", Text), ("Status", Choice(&["Alive", "Dead", "Missing"])), ("Born", Kind::Date), ("Died", Kind::Date), ("Title or occupation", Text), (LANGUAGES, Choice(&[])),
        ("Appearance", Text), ("Personality", Text), ("Goals", Text), ("Home", To("lives_in")), ("Member of", To("member_of")),
    ]),
    ("settlement", "Settlement", &[
        ("Type", Text), ("Population", Number), ("Founded", Kind::Date), ("Destroyed", Kind::Date), ("Region", To("located_in")), ("Ruler", From("governs")),
        ("Trade and resources", Text), ("Defenses", Text), ("Residents", From("lives_in")),
    ]),
    ("organization", "Organization", &[
        ("Type", Text), ("Purpose", Text), ("Leader", From("leads")), ("Headquarters", To("located_in")),
        ("Founded", Kind::Date), ("Dissolved", Kind::Date), ("Symbol", Text), ("Members", From("member_of")),
    ]),
    ("deity", "Deity", &[
        ("Domains", Text), ("Symbol", Text), ("Realm", To("lives_in")), ("Teachings", Text), ("Holy days", Text),
        ("Worshippers", From("worships")),
    ]),
    ("encounter", "Encounter", &[
        ("Place", To("happened_in")), ("Goal", Text), ("Participants", From("took_part_in")), ("Difficulty", Text),
        ("Rewards", Text), ("Outcome", Text),
    ]),
];

/// The ready templates with the keys and names of their dates.
pub(crate) fn date_fields()
-> impl Iterator<Item = (&'static str, impl Iterator<Item = (String, &'static str)>)> {
    TEMPLATES.iter().map(|(template, _, fields)| {
        let dates = fields.iter().filter(|(_, kind)| matches!(kind, Kind::Date));
        (*template, dates.map(|(name, _)| (key_of(name), *name)))
    })
}

/// `Settlements & Locations` becomes `settlements_locations`.
pub(crate) fn key_of(name: &str) -> String {
    let words: Vec<_> = name
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(str::to_lowercase)
        .collect();
    words.join("_")
}

impl Store {
    /// Makes a world with the default workspace.
    pub fn create_world(&mut self, name: &str) -> Result<Id> {
        self.atomically(|s| {
            let world = s.add(Body::World { name: name.into() })?;
            s.put(
                &id_for("calendar", &world, ""),
                &Body::Calendar {
                    world: world.clone(),
                    months: (1..=12)
                        .map(|n| Month {
                            name: format!("Month {n}"),
                            days: 30,
                        })
                        .collect(),
                    week: Week {
                        days: WEEKDAYS.map(String::from).into(),
                        first: 0,
                    },
                },
            )?;
            for (i, (name, below)) in CATEGORIES.iter().enumerate() {
                let parent = s.add_default_category(&world, None, None, name, i, None)?;
                for (i, name) in below.iter().enumerate() {
                    s.add_default_category(&world, None, Some(&parent), name, i, None)?;
                }
            }
            for (key, name, inverse) in RELATIONS {
                s.put(
                    &relation_id(&world, key),
                    &Body::Relation {
                        world: world.clone(),
                        name: name.into(),
                        inverse: inverse.into(),
                        key: Some(key.into()),
                    },
                )?;
            }
            for (i, (key, name, fields)) in TEMPLATES.iter().enumerate() {
                let template = template_id(&world, key);
                s.put(
                    &template,
                    &Body::Template {
                        world: world.clone(),
                        name: (*name).into(),
                        key: Some((*key).into()),
                        position: i as i64 * STEP,
                    },
                )?;
                for (i, (name, kind)) in fields.iter().enumerate() {
                    let key = key_of(name);
                    s.put(
                        &id_for("field", &template, &key),
                        &Body::Field {
                            template: template.clone(),
                            name: (*name).into(),
                            key: Some(key),
                            expects: kind.expects(&world),
                            position: i as i64 * STEP,
                        },
                    )?;
                }
            }
            Ok(world)
        })
    }

    pub(crate) fn add_default_category(
        &mut self,
        world: &str,
        campaign: Option<&str>,
        parent: Option<&str>,
        name: &str,
        index: usize,
        maps_to: Option<Id>,
    ) -> Result<Id> {
        let mut key = key_of(name);
        if let Some(parent) = parent
            && let Body::Category { key: Some(up), .. } = self.get(parent)?.body
        {
            key = format!("{up}/{key}");
        }
        let id = category_id(campaign.unwrap_or(world), &key);
        self.put(
            &id,
            &Body::Category {
                world: world.into(),
                campaign: campaign.map(String::from),
                parent: parent.map(String::from),
                name: name.into(),
                key: Some(key),
                position: index as i64 * STEP,
                hidden: false,
                maps_to,
            },
        )?;
        Ok(id)
    }
}

/// The identity of a default category, such as `characters/biographies`, in a
/// world or campaign.
pub fn category_id(of: &str, key: &str) -> Id {
    id_for("category", of, key)
}

/// The identity of a default type of link, such as `lives_in`.
pub fn relation_id(world: &str, key: &str) -> Id {
    id_for("relation", world, key)
}

/// The identity of a ready template, such as `character`.
pub fn template_id(world: &str, key: &str) -> Id {
    id_for("template", world, key)
}

impl Kind {
    fn expects(&self, world: &str) -> FieldKind {
        let records = |key: &str, inverse| FieldKind::Records {
            relation: relation_id(world, key),
            inverse,
        };
        match self {
            Text => FieldKind::Text,
            Number => FieldKind::Number,
            Kind::Date => FieldKind::Date,
            Choice(options) => FieldKind::Choice {
                options: options.iter().map(|o| (*o).into()).collect(),
            },
            To(key) => records(key, false),
            From(key) => records(key, true),
        }
    }
}
