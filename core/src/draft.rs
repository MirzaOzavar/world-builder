//! Adds records that were read out of a file from elsewhere, such as a PDF, once
//! the user has looked at them. Reading the file is the window's work.

use crate::model::{Body, Content, Home, Id, Period, Visibility, id_for};
use crate::store::Store;
use crate::structure::new_section;
use crate::view::{Scope, Viewer};
use crate::{Error, Result, category_id, relation_id, template_id};
use serde::Deserialize;
use std::collections::BTreeSet;

/// What is added to a world or campaign, all of it or nothing.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Draft {
    pub records: Vec<DraftRecord>,
    #[serde(default)]
    pub links: Vec<DraftLink>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct DraftRecord {
    /// New, and chosen by who made the draft, so that texts and links can refer to it.
    pub id: Id,
    pub name: String,
    /// The key of a ready template, such as `character`.
    pub template: Option<String>,
    /// The key of a default category, such as `characters`.
    pub category: Option<String>,
    #[serde(default)]
    pub other_names: Vec<String>,
    /// Keys of fields of the template, with their text or number.
    #[serde(default)]
    pub fields: Vec<(String, Content)>,
    /// Title and Markdown.
    #[serde(default)]
    pub sections: Vec<(String, String)>,
    /// The title of a section, and the tab it stands on. The others stand where the
    /// page puts them.
    #[serde(default)]
    pub tabs: Vec<(String, String)>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DraftLink {
    /// Records of the draft, or of the world.
    pub from: Id,
    /// The key of a type of link, such as `lives_in`.
    pub relation: String,
    pub to: Id,
}

impl Store {
    /// Adds a draft to a world or campaign. Templates, categories and types of
    /// links that the user deleted there are left out, their texts are not.
    pub fn add_draft(&mut self, scope: Scope, draft: &Draft) -> Result<()> {
        self.atomically(|s| {
            let world = s.view(scope, Viewer::Owner)?.world().to_string();
            let place = match scope {
                Scope::World(id) | Scope::Campaign(id) => id,
            };
            for record in &draft.records {
                if s.get_any(&record.id)?.is_some() {
                    return Err(Error::NotAllowed("this was added already".into()));
                }
                let template = record.template.as_ref().map(|key| template_id(&world, key));
                let body = Body::Record {
                    world: world.clone(),
                    name: record.name.trim().into(),
                    template: s.only_if_there(template)?,
                    home: Home::World,
                    copy_of: None,
                    created: 0,
                };
                s.create_as(&record.id, scope, body, false)?;
                let category = record.category.as_ref().map(|key| category_id(place, key));
                if let Some(category) = s.only_if_there(category)? {
                    s.set_category(&record.id, &category, true)?;
                }
            }
            // Only now, because links refer to records that come later.
            for record in &draft.records {
                s.add_parts(scope, &world, record)?;
            }
            let mut made = BTreeSet::new();
            for link in &draft.links {
                let relation = s.only_if_there(Some(relation_id(&world, &link.relation)))?;
                let Some(relation) = relation else { continue };
                if made.insert((&link.from, &link.relation, &link.to)) {
                    s.connect(scope, &link.from, &relation, &link.to)?;
                }
            }
            Ok(())
        })
    }

    fn add_parts(&mut self, scope: Scope, world: &str, record: &DraftRecord) -> Result<()> {
        for name in &record.other_names {
            let name = Body::Name {
                record: record.id.clone(),
                name: name.clone(),
                note: String::new(),
                period: Period::default(),
                visibility: Visibility::default(),
                home: Home::World,
            };
            self.create(scope, name, false)?;
        }
        for (key, value) in &record.fields {
            // The user may have deleted the template or only its field.
            let template = record.template.as_ref().map(|t| template_id(world, t));
            let of = self.only_if_there(template)?;
            let of = of.map(|t| id_for("field", &t, key));
            let section = match self.only_if_there(of)? {
                Some(of) => {
                    let mut section = new_section(&record.id, "", value.clone());
                    if let Body::Section { field, .. } = &mut section {
                        *field = Some(of);
                    }
                    section
                }
                None => new_section(&record.id, &key.replace('_', " "), as_text(value)),
            };
            self.create(scope, section, false)?;
        }
        if record.sections.is_empty() {
            let empty = new_section(&record.id, "Description", Content::default());
            self.create(scope, empty, false)?;
        }
        for (title, text) in &record.sections {
            let mut section = new_section(&record.id, title, Content::Text(text.clone()));
            if let Body::Section { tab, .. } = &mut section
                && let Some((_, wanted)) = record.tabs.iter().find(|(of, _)| of == title)
            {
                *tab = wanted.clone();
            }
            self.create(scope, section, false)?;
        }
        Ok(())
    }

    fn only_if_there(&self, id: Option<Id>) -> Result<Option<Id>> {
        let Some(id) = id else { return Ok(None) };
        Ok(self
            .get_any(&id)?
            .filter(|item| !item.deleted)
            .map(|item| item.id))
    }
}

fn as_text(value: &Content) -> Content {
    match value {
        Content::Number(number) => Content::Text(number.clone()),
        other => other.clone(),
    }
}
