//! Prototype of the World Builder data core.
//!
//! It exists to answer the open questions in section 7.4 of the design
//! document. It is not the application, and its file formats are not final.

pub mod backup;
pub mod campaign;
pub mod model;
pub mod search;
pub mod store;
pub mod sync;
pub mod transport;
pub mod turkish;

pub use campaign::Proposal;
pub use model::{Body, CampaignMode, Id, Item, Truth, Visibility, Writing};
pub use search::{Hit, Scope, Viewer};
pub use store::{Clock, Store, SystemClock};
pub use sync::{Choice, Outcome, Question, Side, SyncStatus};
pub use transport::{FolderTransport, Transport};

/// Version of the stored and synchronized data. A computer that meets a higher
/// number stops writing until the application is updated.
pub const DATA_VERSION: u32 = 1;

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
    #[error("a synchronized file is damaged: {0}")]
    Damaged(String),
    #[error("this data needs application data version {needed}; this is version {DATA_VERSION}")]
    UpdateRequired { needed: u32 },
    #[error("not found: {0}")]
    NotFound(String),
    #[error("not allowed: {0}")]
    NotAllowed(String),
}

pub type Result<T> = std::result::Result<T, Error>;
