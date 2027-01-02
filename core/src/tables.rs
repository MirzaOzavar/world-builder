//! The random tables that the user wrote, and what the random generator has to know about
//! a world. Taking an entry by chance is the window's work.

use crate::contradictions::DEAD;
use crate::defaults::template_id;
use crate::model::{Body, Content, Id, id_for};
use crate::view::{Shown, View};
use crate::{Result, turkish};
use serde::Serialize;
use std::collections::{BTreeMap, HashMap};

/// So many words in the same order are no accident.
const SAME: usize = 5;

/// The characters of a world, as far as new names and pages have to fit them.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Folk {
    /// What the template says about the species of a record.
    pub species: Vec<(Id, String)>,
    /// Those whose texts say she, or he. Most names do not tell.
    pub women: Vec<Id>,
    pub men: Vec<Id>,
    pub dead: Vec<Id>,
    /// Whether a text of the world has the same words, for each piece that was asked about.
    pub known: Vec<bool>,
}

fn words(text: &str) -> impl Iterator<Item = String> + '_ {
    text.split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(str::to_lowercase)
}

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

    /// `pieces` are texts that the generator could use. Those with few words are not looked for.
    pub fn folk(&self, pieces: &[String]) -> Result<Folk> {
        let character = template_id(self.world(), "character");
        let [species, status] = ["species", "status"].map(|key| id_for("field", &character, key));
        let mut wanted = HashMap::<Vec<String>, Vec<usize>>::new();
        for (i, piece) in pieces.iter().enumerate() {
            let first: Vec<_> = words(piece).take(SAME).collect();
            if first.len() == SAME {
                wanted.entry(first).or_default().push(i);
            }
        }
        let mut found = Folk {
            known: vec![false; pieces.len()],
            ..Folk::default()
        };
        // How often a text says she, and he.
        let mut said = BTreeMap::<Id, [usize; 2]>::new();
        for section in self.shown(self.store.all("section")?)? {
            let Body::Section {
                record,
                field,
                content,
                ..
            } = section.body
            else {
                continue;
            };
            let Content::Text(text) = content else {
                continue;
            };
            if field.as_ref() == Some(&species) {
                let name = text.trim();
                if !name.is_empty() {
                    found.species.push((record, name.into()));
                }
                continue;
            }
            if field.as_ref() == Some(&status) {
                if DEAD.contains(&turkish::plain(text.trim()).as_str()) {
                    found.dead.push(record);
                }
                continue;
            }
            let all: Vec<_> = words(&text).collect();
            for window in all.windows(SAME) {
                for i in wanted.get(window).into_iter().flatten() {
                    found.known[*i] = true;
                }
            }
            let counted = said.entry(record).or_default();
            for word in &all {
                match word.as_str() {
                    "she" | "her" | "hers" | "herself" => counted[0] += 1,
                    "he" | "his" | "him" | "himself" => counted[1] += 1,
                    _ => {}
                }
            }
        }
        // Others are spoken of there too, so one of them has to be much more frequent.
        for (record, [she, he]) in said {
            if she > 2 * he {
                found.women.push(record);
            } else if he > 2 * she {
                found.men.push(record);
            }
        }
        Ok(found)
    }
}
