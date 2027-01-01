//! Showing something of a record to the players.

use crate::model::{Body, Content, Id, Visibility};
use crate::store::Store;
use crate::structure::new_section;
use crate::view::{Scope, Viewer};
use crate::{Error, Result};

/// The text of a record that holds what the players learned of it, and its tab.
const KNOWN: &str = "What is known";
const TAB: &str = "Players";

/// Where a passage was written, and what stood there before, to undo it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Told {
    pub section: Id,
    /// Nothing if the text is new.
    pub before: Option<String>,
}

impl Store {
    /// Shows parts of a record to players or hides them, all or none.
    pub fn show_parts(&mut self, scope: Scope, parts: &[(Id, bool)]) -> Result<()> {
        self.atomically(|s| {
            for (id, open) in parts {
                let seen = s.view(scope, Viewer::Owner)?.need(id)?.body;
                let mut new = seen.clone();
                let to = match open {
                    true => Visibility::Open,
                    false => Visibility::Private,
                };
                if !new.set_visibility(to) {
                    return Err(Error::NotFound(id.clone()));
                }
                if new == seen {
                    continue;
                }
                s.edit(scope, id, &seen, &new)?;
            }
            Ok(())
        })
    }

    /// Adds a passage to what the players know of a record. What a campaign tells its
    /// players is its own, and never proposed to the world.
    pub fn tell_players(&mut self, scope: Scope, record: &str, passage: &str) -> Result<Told> {
        let passage = passage.trim();
        self.atomically(|s| {
            let parts = s.view(scope, Viewer::Owner)?.parts("section", record)?;
            // One that the user hid stays hidden with all that is in it.
            let known = parts.into_iter().find(|p| {
                let here = match scope {
                    Scope::World(_) => true,
                    Scope::Campaign(_) => p.mark == crate::view::Mark::CampaignOnly,
                };
                here && p.body.visibility() == Some(Visibility::Open)
                    && matches!(&p.body, Body::Section { title, field: None, .. } if title == KNOWN)
            });
            let Some(known) = known else {
                let mut section = new_section(record, KNOWN, Content::Text(passage.into()));
                if let Body::Section { tab, .. } = &mut section {
                    *tab = TAB.into();
                }
                section.set_visibility(Visibility::Open);
                let section = s.create(scope, section, true)?;
                return Ok(Told {
                    section,
                    before: None,
                });
            };
            let mut new = known.body.clone();
            let Body::Section {
                content: Content::Text(text),
                ..
            } = &mut new
            else {
                return Err(Error::NotFound(known.id));
            };
            let before = text.clone();
            // The same words twice would tell nothing more.
            if !format!("\n\n{}\n\n", before.trim()).contains(&format!("\n\n{passage}\n\n")) {
                *text = format!("{}\n\n{passage}", before.trim_end())
                    .trim_start()
                    .into();
                s.edit(scope, &known.id, &known.body, &new)?;
            }
            Ok(Told {
                section: known.id,
                before: Some(before),
            })
        })
    }
}
