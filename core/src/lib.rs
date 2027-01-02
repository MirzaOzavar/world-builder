//! The data core of Eä the World Builder: everything the application stores, its history
//! and backups, and the synchronization between the user's computers.
//!
//! It knows nothing about windows or buttons.

mod atlas;
pub mod backup;
pub mod campaign;
mod chronicle;
mod combat;
mod contradictions;
mod copy;
mod defaults;
mod depends;
mod draft;
pub mod drive;
mod export;
mod headings;
mod index;
mod match_maps;
pub mod model;
mod party;
mod picture_remarks;
mod plan;
mod player_copy;
mod players;
mod recover;
pub mod search;
mod similar;
pub mod store;
mod structure;
pub mod sync;
mod tables;
mod term;
mod things;
mod timeline;
mod today;
mod told;
pub mod transport;
pub mod turkish;
mod undo;
mod upgrade;
pub mod view;
mod word_finds;
mod word_lists;
mod words;

pub use atlas::{MapPage, NewRoad, PinOpens, PinRow, PlacePage, RoadChanges, RoadRow};
pub use backup::{Backup, BackupKind};
pub use campaign::{CampaignLabel, Proposal, Proposed, SessionPage};
pub use chronicle::{Arrival, Passed, WaitingLine};
pub use combat::{Combat, FighterChange, Known};
pub use contradictions::{Clash, Compared, Contradiction, Span};
pub use copy::Filed;
pub use defaults::{category_id, relation_id, template_id};
pub use depends::{Coming, Depends, InPlan, Lost, Quest, Tied, Touched, Untold, Without};
pub use draft::{Draft, DraftLink, DraftRecord};
pub use drive::{Connection, DriveTransport, Request, Response};
pub use headings::{Found, Heading};
pub use index::in_words;
pub use match_maps::{Counts, MapPart, Matched, Matching};
pub use model::{
    Body, CampaignMode, CardKind, Certainty, Change, Condition, Content, Date, FieldKind, Home,
    Hour, Id, Item, Lettering, Month, Part, Period, Progress, Source, Standing, Truth, Visibility,
    Week, When, Writing,
};
pub use party::PartyPlace;
pub use plan::{CardChange, NewCard, Plan, StepChange};
pub use player_copy::{Contents, OpenCopy, PlayerCopy};
pub use players::{Audience, Told};
pub use recover::Recovered;
pub use search::{Hit, Place, Through};
pub use similar::Joined;
pub use store::{Clock, Store, SystemClock};
pub use structure::new_section;
pub use sync::{Choice, Computer, Outcome, Question, Side, SyncStatus};
pub use tables::Folk;
pub use things::{Match, MatchKind};
pub use timeline::EventRow;
pub use today::{Near, Today};
pub use told::{Approved, Fact, Offer, Offers};
pub use transport::{FileKind, FolderTransport, Transport};
pub use undo::{Moved, Steps, Written};
pub use view::{
    Gap, GapKind, Mark, Named, Page, Related, Scope, Secret, Shown, Stop, Tie, View, Viewer,
};
pub use word_finds::{WordFind, WordFinds};
pub use word_lists::{ListWord, WordList, WordListPage};
pub use words::{Chosen, MOST_PASSAGES, Passage, Wanted};

/// Version of the stored and synchronized data. A computer that meets a higher
/// number stops writing until the application is updated.
pub const DATA_VERSION: u32 = 30;

pub const DAY_MS: i64 = 24 * 60 * 60 * 1000;
/// Record history and extra backups are kept this long.
pub const KEEP_MS: i64 = 30 * DAY_MS;

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("database: {0}")]
    Sql(#[from] rusqlite::Error),
    #[error("file: {0}")]
    Io(#[from] std::io::Error),
    #[error("data: {0}")]
    Json(#[from] serde_json::Error),
    #[error("the sync storage could not be reached: {0}")]
    Offline(String),
    #[error("signing in to the sync storage is needed again")]
    SignIn,
    #[error("the sync storage is full")]
    CloudFull,
    #[error("the sync storage refused with {status}: {message}")]
    Refused { status: u16, message: String },
    #[error("a file is damaged: {0}")]
    Damaged(String),
    #[error("this data needs application data version {needed}; this is version {DATA_VERSION}")]
    UpdateRequired { needed: u32 },
    #[error("not found: {0}")]
    NotFound(String),
    #[error("not allowed: {0}")]
    NotAllowed(String),
}

pub type Result<T> = std::result::Result<T, Error>;
