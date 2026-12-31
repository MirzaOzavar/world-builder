//! Starting a record from one that is like it, and doing one thing to many records.

use crate::model::{Body, Content, Home, Id, Standing, Visibility, id_for};
use crate::store::Store;
use crate::view::{Mark, Scope, Shown, Viewer};
use crate::{Error, Result};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

/// Whether a record is in a category, or shall be.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Filed {
    pub record: Id,
    pub category: Id,
    pub member: bool,
}

impl Store {
    /// Makes a record like `record`, as it is seen in this world or campaign: with its
    /// template, categories, fields and texts, and with those of its links that are
    /// named in `links`. The copy is new content, so nothing of it is open to players.
    ///
    /// What makes the original this one thing stays with it: its other names, pins,
    /// maps, its date, and what is said of it elsewhere.
    pub fn copy_record(
        &mut self,
        scope: Scope,
        record: &str,
        name: &str,
        links: &[Id],
        pictures: bool,
    ) -> Result<Id> {
        self.atomically(|s| {
            let (original, parts, categories) = {
                let view = s.view(scope, Viewer::Owner)?;
                let original = view.need(record)?;
                if !matches!(original.body, Body::Record { .. }) {
                    return Err(Error::NotFound(format!("record {record}")));
                }
                if !s.children("session", record)?.is_empty() {
                    return Err(Error::NotAllowed("a session cannot be copied".into()));
                }
                let mut parts = view.parts("section", record)?;
                if pictures {
                    parts.extend(view.parts("picture", record)?);
                }
                for link in links {
                    let link = view.need(link)?;
                    match &link.body {
                        Body::Link { from, to, .. } if from == record || to == record => {
                            parts.push(link);
                        }
                        _ => return Err(Error::NotFound(format!("link {}", link.id))),
                    }
                }
                // What a campaign only proposes does not become part of the world by this.
                let proposed = |shown: &Shown| matches!(shown.mark, Mark::NotYetCanon(_));
                if view.campaign().is_none() && !proposed(&original) {
                    parts.retain(|part| !proposed(part));
                }
                let mut categories = vec![];
                for category in view.categories_of(record)? {
                    // Some follow from a category of a campaign, for the copy as well.
                    if s.is_filed(record, &category)? {
                        categories.push(category);
                    }
                }
                (original, parts, categories)
            };
            let mut body = original.body;
            if let Body::Record {
                name: now, copy_of, ..
            } = &mut body
            {
                *now = name.trim().into();
                *copy_of = None;
            }
            let new = s.create(scope, body.clone(), is_own(&body))?;
            for part in parts {
                let mut body = part.body;
                let only_here = is_own(&body);
                match &mut body {
                    Body::Section {
                        record: of,
                        content,
                        ..
                    } => {
                        *of = new.clone();
                        if let Content::Text(text) = content {
                            let link = |id: &str| format!("](record:{id})");
                            *text = text.replace(&link(record), &link(&new));
                        }
                    }
                    Body::Picture { record: of, .. } => *of = new.clone(),
                    Body::Link { from, to, .. } => {
                        for end in [from, to] {
                            if end == record {
                                *end = new.clone();
                            }
                        }
                    }
                    _ => {}
                }
                body.set_visibility(Visibility::Private);
                s.create(scope, body, only_here)?;
            }
            for category in categories {
                s.set_category(&new, &category, true)?;
            }
            Ok(new)
        })
    }

    fn is_filed(&self, record: &str, category: &str) -> Result<bool> {
        let id = id_for("membership", record, category);
        Ok(self.get_any(&id)?.is_some_and(|m| !m.deleted))
    }

    /// Puts records in categories and takes them out, all or none. The answer is what
    /// was changed, and how it was before.
    pub fn file_records(&mut self, wanted: &[Filed]) -> Result<Vec<Filed>> {
        self.atomically(|s| {
            let mut before = vec![];
            for one in wanted {
                if s.is_filed(&one.record, &one.category)? == one.member {
                    continue;
                }
                s.set_category(&one.record, &one.category, one.member)?;
                before.push(Filed {
                    member: !one.member,
                    ..one.clone()
                });
            }
            Ok(before)
        })
    }

    /// [`Store::remove`] for many, all or none.
    pub fn remove_all(&mut self, scope: Scope, ids: &[Id]) -> Result<()> {
        let ids: BTreeSet<&Id> = ids.iter().collect();
        self.atomically(|s| ids.into_iter().try_for_each(|id| s.remove(scope, id)))
    }

    /// [`Store::bring_back`] for many, all or none.
    pub fn bring_back_all(&mut self, scope: Scope, ids: &[Id]) -> Result<()> {
        let ids: BTreeSet<&Id> = ids.iter().collect();
        self.atomically(|s| ids.into_iter().try_for_each(|id| s.bring_back(scope, id)))
    }
}

/// Whether it belongs to a campaign alone and is never proposed to the world.
fn is_own(body: &Body) -> bool {
    matches!(
        body.home(),
        Some(Home::Campaign {
            standing: Standing::Own,
            ..
        })
    )
}
