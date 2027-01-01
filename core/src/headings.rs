//! Under which heading players find a record.
//!
//! The names of the owner's categories can give something away, so players never get
//! them. Each ready category belongs to one of a few general headings instead, and what
//! is in none of them is under "Others". Where a heading could tell something itself, a
//! record stays out of it until the owner chooses it.

use crate::defaults::template_id;
use crate::model::{Body, Id, id_for};
use crate::store::Store;
use crate::view::{Scope, View, Viewer};
use crate::{Error, Result};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet, HashMap};

/// In the order in which players see them. A record in several categories is under the
/// first of their headings.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Heading {
    PlayerCharacters,
    Characters,
    Places,
    Nations,
    Organizations,
    Peoples,
    Nature,
    History,
    Quests,
    Handouts,
    Knowledge,
    Beliefs,
    Military,
    Others,
}

/// Where players find a record, and whether that is worth a question.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Found {
    /// Where they find it now.
    pub now: Heading,
    /// What the owner chose in this world or campaign.
    pub chosen: Option<Heading>,
    /// Whether its heading could give something away.
    pub asks: bool,
    /// What to offer first when it is shown.
    pub offered: Heading,
}

/// Ready templates that say more of a record than the players may know: that somebody
/// is a god, or that a fight is planned.
const TELLING: [&str; 2] = ["deity", "encounter"];

/// The heading of a ready main category. Those for the work of the owner have none.
fn of_category(key: &str) -> Option<Heading> {
    use Heading::*;
    Some(match key.split('/').next()? {
        "player_characters" | "party_management" => PlayerCharacters,
        "characters_npcs" | "characters" => Characters,
        "campaign_locations" | "world_atlas" | "geography_environment" => Places,
        "nations_politics" => Nations,
        "factions_reputation" | "organizations_factions" => Organizations,
        "species_peoples" | "society_cultures" => Peoples,
        "life_ecology" => Nature,
        "campaign_chronicle" | "chronological_timeline" | "history_chronology" => History,
        "quests_objectives" | "party_investigations" => Quests,
        "handouts_player_knowledge" | "table_house_rules" => Handouts,
        "world_overview" | "economy_technology" => Knowledge,
        "beliefs_mythology" | "cosmology_universe" | "world_systems_phenomena" => Beliefs,
        "military_warfare" => Military,
        _ => return None,
    })
}

impl Heading {
    /// Whether it could say more of a record than the players know.
    fn is_telling(self) -> bool {
        matches!(self, Heading::Beliefs | Heading::Military)
    }
}

impl Store {
    /// Chooses the heading under which players find a record. Without one it follows its
    /// categories again, or in a campaign what was chosen in the world.
    pub fn set_heading(&mut self, scope: Scope, record: &str, to: Option<Heading>) -> Result<()> {
        let campaign = {
            let view = self.view(scope, Viewer::Owner)?;
            if !matches!(view.need(record)?.body, Body::Record { .. }) {
                return Err(Error::NotFound(format!("record {record}")));
            }
            view.campaign().map(String::from)
        };
        let id = heading_id(record, campaign.as_deref());
        match to {
            Some(heading) => self.put(
                &id,
                &Body::Heading {
                    record: record.into(),
                    campaign,
                    heading,
                },
            ),
            None if self.get(&id).is_ok() => self.delete(&id),
            None => Ok(()),
        }
    }
}

pub(crate) fn heading_id(record: &str, campaign: Option<&str>) -> Id {
    id_for("heading", record, campaign.unwrap_or_default())
}

impl View<'_> {
    /// Where players find a record once it is open to them.
    pub fn heading(&self, record: &str) -> Result<Found> {
        self.heading_among(record, &self.of_categories()?)
    }

    /// The heading of every category. One that the user made belongs to the ready one it
    /// is under.
    fn of_categories(&self) -> Result<HashMap<Id, Option<Heading>>> {
        let mut found: HashMap<Id, Option<Heading>> = HashMap::new();
        // Those above come first.
        for row in self.category_rows()? {
            let Body::Category { key, parent, .. } = &row.category.body else {
                continue;
            };
            let heading = match key {
                Some(key) => of_category(key),
                None => parent
                    .as_ref()
                    .and_then(|p| found.get(p).copied().flatten()),
            };
            found.insert(row.category.id, heading);
        }
        Ok(found)
    }

    fn heading_among(
        &self,
        record: &str,
        headings: &HashMap<Id, Option<Heading>>,
    ) -> Result<Found> {
        let Body::Record { template, .. } = self.need(record)?.body else {
            return Err(Error::NotFound(format!("record {record}")));
        };
        let reachable: BTreeSet<&Id> = headings.keys().collect();
        let (mut plain, mut telling, mut unknown) = (None::<Heading>, None::<Heading>, false);
        for category in self.categories_among(record, &reachable)? {
            let Some(heading) = headings[&category] else {
                unknown = true;
                continue;
            };
            let first = match heading.is_telling() {
                true => &mut telling,
                false => &mut plain,
            };
            *first = Some(first.map_or(heading, |f| f.min(heading)));
        }
        let by_template = template.is_some_and(|t| {
            TELLING
                .iter()
                .any(|key| t == template_id(self.world(), key))
        });
        let chosen = self.chosen_heading(record, self.campaign())?;
        // What was chosen in the world counts in its campaigns too.
        let mut before = chosen;
        if before.is_none() {
            before = self.chosen_heading(record, None)?;
        }
        Ok(Found {
            now: before.or(plain).unwrap_or(Heading::Others),
            chosen,
            asks: by_template || telling.is_some() || (unknown && plain.is_none()),
            offered: before.or(plain).or(telling).unwrap_or(Heading::Others),
        })
    }

    fn chosen_heading(&self, record: &str, campaign: Option<&str>) -> Result<Option<Heading>> {
        let item = self.store.get_any(&heading_id(record, campaign))?;
        Ok(item.filter(|i| !i.deleted).and_then(|i| match i.body {
            Body::Heading { heading, .. } => Some(heading),
            _ => None,
        }))
    }

    /// The headings with the records this viewer finds under them. None is empty.
    pub fn headings(&self) -> Result<BTreeMap<Heading, Vec<Id>>> {
        let mut found: BTreeMap<Heading, Vec<Id>> = BTreeMap::new();
        let headings = self.of_categories()?;
        for record in self.records()? {
            let heading = self.heading_among(&record.id, &headings)?.now;
            found.entry(heading).or_default().push(record.id);
        }
        Ok(found)
    }
}
