//! The random tables that the user wrote. Taking an entry by chance is the window's work.

use crate::model::Body;
use crate::view::{Shown, View};
use crate::{Result, turkish};

impl View<'_> {
    /// The random tables of the world, by name.
    pub fn random_tables(&self) -> Result<Vec<Shown>> {
        let mut found = self.parts("random_table", self.world())?;
        found.sort_by_cached_key(|t| match &t.body {
            Body::RandomTable { name, .. } => turkish::order(name),
            _ => vec![],
        });
        Ok(found)
    }
}
