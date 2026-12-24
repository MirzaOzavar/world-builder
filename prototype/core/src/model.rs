//! The kinds of data the prototype stores.
//!
//! Everything is an [`Item`]. An item is also the unit of merging: two
//! computers conflict only when both changed the same item. A page is therefore
//! split into sections, each of them an item of its own.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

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

/// Who may see a section. New content is private.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Visibility {
    #[default]
    Private,
    Open,
}

/// Whether a section is true in the world.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Truth {
    #[default]
    True,
    Rumor,
    False,
}

/// Whether the writing of a section is finished.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Writing {
    #[default]
    Draft,
    Finished,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Body {
    World {
        name: String,
    },
    Category {
        world: Id,
        name: String,
    },
    Campaign {
        world: Id,
        name: String,
        mode: CampaignMode,
    },
    Record {
        world: Id,
        name: String,
        /// The campaign the record began in, if any.
        campaign: Option<Id>,
        /// False while a campaign record waits for approval into the world.
        canon: bool,
        /// Set on records of a separate-copy campaign.
        copy_of: Option<Id>,
    },
    Section {
        record: Id,
        title: String,
        text: String,
        visibility: Visibility,
        truth: Truth,
        writing: Writing,
    },
    Membership {
        record: Id,
        category: Id,
    },
    Link {
        from: Id,
        to: Id,
        relation: String,
        valid_from: Option<String>,
        valid_to: Option<String>,
    },
    /// What one campaign says instead of a section of the world.
    Difference {
        campaign: Id,
        section: Id,
        text: String,
        /// The world's text when the difference was written, so that a later
        /// change of the world can be noticed before approval.
        world_text: String,
    },
    Map {
        world: Id,
        name: String,
        /// SHA-256 of the image file.
        image: String,
    },
    Pin {
        map: Id,
        record: Option<Id>,
        title: String,
        /// Position relative to the image, 0 to 10000.
        x: u16,
        y: u16,
    },
}

impl Body {
    /// Items this one cannot be shown without.
    pub fn refs(&self) -> Vec<&Id> {
        match self {
            Body::World { .. } => vec![],
            Body::Category { world, .. }
            | Body::Campaign { world, .. }
            | Body::Map { world, .. } => vec![world],
            Body::Record {
                world, campaign, ..
            } => std::iter::once(world).chain(campaign).collect(),
            Body::Section { record, .. } => vec![record],
            Body::Membership { record, category } => vec![record, category],
            Body::Link { from, to, .. } => vec![from, to],
            Body::Difference {
                campaign, section, ..
            } => vec![campaign, section],
            Body::Pin { map, record, .. } => std::iter::once(map).chain(record).collect(),
        }
    }

    pub fn image(&self) -> Option<&str> {
        match self {
            Body::Map { image, .. } => Some(image),
            _ => None,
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
