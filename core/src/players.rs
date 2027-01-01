//! Showing something of a record to the players.

use crate::model::{Body, Content, Id, Visibility, id_for};
use crate::store::Store;
use crate::structure::new_section;
use crate::view::{Scope, Shown, View, Viewer};
use crate::{Error, Result, turkish};

/// The text of a record that holds what the players learned of it, and its tab.
pub(crate) const KNOWN: &str = "What is known";
const TAB: &str = "Players";

/// Which of the players may see something.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Audience {
    Nobody,
    /// Also those who join later.
    Everyone,
    /// Some players of a campaign, by the records of their characters.
    Only(Vec<Id>),
}

impl Audience {
    /// The same players are the same audience, in whatever order they were chosen.
    fn sorted(self) -> Audience {
        match self {
            Audience::Only(mut players) => {
                players.sort();
                players.dedup();
                match players.is_empty() {
                    true => Audience::Nobody,
                    false => Audience::Only(players),
                }
            }
            other => other,
        }
    }
}

/// Where a passage was written, and what stood there before, to undo it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Told {
    pub section: Id,
    /// Nothing if the text is new.
    pub before: Option<String>,
}

impl Store {
    /// Shows parts of a record to players or hides them, all or none.
    pub fn show_parts(&mut self, scope: Scope, parts: &[(Id, Audience)]) -> Result<()> {
        self.atomically(|s| {
            for (id, to) in parts {
                let to = to.clone().sorted();
                let seen = s.view(scope, Viewer::Owner)?.need(id)?.body;
                let mut new = seen.clone();
                let open = match to {
                    Audience::Everyone => Visibility::Open,
                    _ => Visibility::Private,
                };
                if !new.set_visibility(open) {
                    return Err(Error::NotFound(id.clone()));
                }
                if new != seen {
                    s.edit(scope, id, &seen, &new)?;
                }
                s.show_only_to(scope, id, seen.kind(), to)?;
            }
            Ok(())
        })
    }

    /// Remembers who sees what is private otherwise.
    fn show_only_to(&mut self, scope: Scope, item: &str, kind: &str, to: Audience) -> Result<()> {
        let Scope::Campaign(campaign) = scope else {
            return match to {
                Audience::Only(_) => Err(Error::NotAllowed("a world has no players".into())),
                _ => Ok(()),
            };
        };
        let id = id_for("shown_to", campaign, item);
        let before = self.get_any(&id)?.filter(|i| !i.deleted).map(|i| i.body);
        match to {
            Audience::Only(players) => {
                let now = Body::ShownTo {
                    campaign: campaign.into(),
                    item: item.into(),
                    of: kind.into(),
                    players,
                };
                match before == Some(now.clone()) {
                    true => Ok(()),
                    false => self.put(&id, &now),
                }
            }
            _ if before.is_some() => self.delete(&id),
            _ => Ok(()),
        }
    }

    /// Adds a passage to what the players know of a record, or what some of them know.
    /// What a campaign tells its players is its own, and never proposed to the world.
    pub fn tell_players(
        &mut self,
        scope: Scope,
        record: &str,
        passage: &str,
        to: Audience,
    ) -> Result<Told> {
        let passage = passage.trim();
        let to = to.sorted();
        if to == Audience::Nobody {
            return Err(Error::NotAllowed("there is nobody to tell it to".into()));
        }
        self.atomically(|s| {
            let view = s.view(scope, Viewer::Owner)?;
            let title = match &to {
                Audience::Only(players) => known_to(&view, players)?,
                _ => KNOWN.into(),
            };
            let mut parts = vec![];
            for part in view.parts("section", record)? {
                parts.push((view.audience(&part)?, part));
            }
            drop(view);
            // One that the user hid stays hidden with all that is in it.
            let known = parts.into_iter().find(|(sees, p)| {
                let here = match scope {
                    Scope::World(_) => true,
                    Scope::Campaign(_) => p.mark == crate::view::Mark::CampaignOnly,
                };
                here && *sees == to
                    && matches!(&p.body, Body::Section { title, field: None, .. }
                        if title.starts_with(KNOWN))
            });
            let Some((_, known)) = known else {
                let mut section = new_section(record, &title, Content::Text(passage.into()));
                if let Body::Section { tab, .. } = &mut section {
                    *tab = TAB.into();
                }
                let section = s.create(scope, section, true)?;
                s.show_parts(scope, &[(section.clone(), to)])?;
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

/// The title of a text that only some players see. A player who sees it may know who else does.
fn known_to(view: &View, players: &[Id]) -> Result<String> {
    let mut names = vec![];
    for player in players {
        names.extend(view.name(player)?);
    }
    names.sort_by_cached_key(|n| turkish::order(n));
    Ok(format!("{KNOWN} to {}", names.join(", ")))
}

impl View<'_> {
    /// Who sees an item that can be hidden.
    fn audience(&self, shown: &Shown) -> Result<Audience> {
        if shown.body.visibility() == Some(Visibility::Open) {
            return Ok(Audience::Everyone);
        }
        Ok(Audience::Only(self.only_for(&shown.id)?).sorted())
    }
}
