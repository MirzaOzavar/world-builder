//! Campaigns: what a campaign sees, how it changes things, and the approval
//! step that lets its changes into the world.

use crate::model::{Body, CampaignMode, Id, Item, id_for, new_id};
use crate::store::Store;
use crate::{Error, Result};
use std::collections::HashMap;

/// What the user sees before approving one campaign change for the world.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Proposal {
    pub item: Id,
    pub change: ProposedChange,
    /// The world's text was edited after the campaign's was written, so
    /// approving would replace something the campaign never saw.
    pub world_changed_since: bool,
    /// Campaigns whose view of the world changes with this approval.
    pub also_changes: Vec<Id>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ProposedChange {
    Text { before: String, after: String },
    NewRecord { name: String },
}

impl Store {
    pub fn add_campaign(&mut self, world: &str, name: &str, mode: CampaignMode) -> Result<Id> {
        self.get(world)?;
        self.atomically(|s| {
            let campaign = s.add(Body::Campaign {
                world: world.into(),
                name: name.into(),
                mode,
            })?;
            if mode == CampaignMode::SeparateCopy {
                s.copy_world(world, &campaign)?;
            }
            Ok(campaign)
        })
    }

    fn mode(&self, campaign: &str) -> Result<(Id, CampaignMode)> {
        match self.get(campaign)?.body {
            Body::Campaign { world, mode, .. } => Ok((world, mode)),
            _ => Err(Error::NotFound(format!("campaign {campaign}"))),
        }
    }

    fn copy_world(&mut self, world_id: &str, campaign_id: &str) -> Result<()> {
        let mut copies: HashMap<Id, Id> = HashMap::new();
        for item in self.world_records(world_id)? {
            let Body::Record { name, .. } = &item.body else {
                continue;
            };
            let copy = self.add(Body::Record {
                world: world_id.into(),
                name: name.clone(),
                campaign: Some(campaign_id.into()),
                canon: false,
                copy_of: Some(item.id.clone()),
            })?;
            for section in self.children("section", &item.id)? {
                let mut body = section.body;
                if let Body::Section { record, .. } = &mut body {
                    *record = copy.clone();
                }
                self.put(&new_id(), &body)?;
            }
            for membership in self.children("membership", &item.id)? {
                if let Body::Membership { category, .. } = &membership.body {
                    self.set_category(&copy, category, true)?;
                }
            }
            copies.insert(item.id, copy);
        }
        for link in self.all("link")? {
            let mut body = link.body;
            if let Body::Link { from, to, .. } = &mut body
                && let (Some(a), Some(b)) = (copies.get(from), copies.get(to))
            {
                (*from, *to) = (a.clone(), b.clone());
                self.add(body)?;
            }
        }
        Ok(())
    }

    /// Records shown in the world: its own, and those campaigns added that
    /// wait for approval (`canon` is false on them).
    pub fn world_records(&self, world_id: &str) -> Result<Vec<Item>> {
        let mut records = self.children("record", world_id)?;
        records.retain(|r| matches!(&r.body, Body::Record { copy_of: None, .. }));
        Ok(records)
    }

    /// Records shown in a campaign: the world's canon (or its copy) and its own.
    pub fn campaign_records(&self, campaign_id: &str) -> Result<Vec<Item>> {
        let (world, mode) = self.mode(campaign_id)?;
        let mut records = self.children("record", &world)?;
        records.retain(|r| match &r.body {
            Body::Record {
                campaign, canon, ..
            } => {
                campaign.as_deref() == Some(campaign_id)
                    || (*canon && mode != CampaignMode::SeparateCopy)
            }
            _ => false,
        });
        Ok(records)
    }

    /// A new record made inside a campaign.
    pub fn add_campaign_record(&mut self, campaign: &str, name: &str) -> Result<Id> {
        let (world, mode) = self.mode(campaign)?;
        self.add(Body::Record {
            world,
            name: name.into(),
            campaign: Some(campaign.into()),
            canon: mode == CampaignMode::ChangeWorld,
            copy_of: None,
        })
    }

    /// Whether edits of this section in the campaign are kept as a difference.
    fn keeps_difference(&self, campaign_id: &str, section: &Item) -> Result<bool> {
        let (campaign_world, mode) = self.mode(campaign_id)?;
        let Body::Section { record, .. } = &section.body else {
            return Err(Error::NotFound(format!("section {}", section.id)));
        };
        let Body::Record {
            world,
            campaign,
            canon,
            ..
        } = self.get(record)?.body
        else {
            return Err(Error::NotFound(format!("record {record}")));
        };
        let own = campaign.as_deref() == Some(campaign_id);
        if world != campaign_world || (!own && !canon) {
            return Err(Error::NotAllowed(
                "this section is not part of the campaign".into(),
            ));
        }
        match mode {
            CampaignMode::KeepDifferences => Ok(canon),
            CampaignMode::ChangeWorld => Ok(false),
            CampaignMode::SeparateCopy if own => Ok(false),
            CampaignMode::SeparateCopy => Err(Error::NotAllowed(
                "a separate-copy campaign edits its own copy, not the world".into(),
            )),
        }
    }

    /// Edits a section from inside a campaign, the way its mode requires.
    pub fn set_campaign_text(&mut self, campaign: &str, section: &str, text: &str) -> Result<()> {
        let item = self.get(section)?;
        if !self.keeps_difference(campaign, &item)? {
            return self.set_text(section, text);
        }
        let id = id_for("difference", campaign, section);
        // Editing it again keeps the world text it was first written against.
        let world_text = match self.get(&id) {
            Ok(Item {
                body: Body::Difference { world_text, .. },
                ..
            }) => world_text,
            _ => self.text(section)?,
        };
        self.put(
            &id,
            &Body::Difference {
                campaign: campaign.into(),
                section: section.into(),
                text: text.into(),
                world_text,
            },
        )
    }

    /// The text of a section as the campaign sees it.
    pub fn campaign_text(&self, campaign: &str, section: &str) -> Result<String> {
        match self.get(&id_for("difference", campaign, section)) {
            Ok(Item {
                body: Body::Difference { text, .. },
                ..
            }) => Ok(text),
            _ => self.text(section),
        }
    }

    /// Everything in a campaign that could become part of the world.
    pub fn proposals(&self, campaign_id: &str) -> Result<Vec<Proposal>> {
        let mut found = vec![];
        for item in self.children("difference", campaign_id)? {
            // Its section or record may be in the trash.
            if self.visible_section(&item.body)? {
                found.push(self.proposal(&item)?);
            }
        }
        for item in self.campaign_records(campaign_id)? {
            if matches!(
                &item.body,
                Body::Record { canon: false, copy_of: None, campaign: Some(c), .. } if c == campaign_id
            ) {
                found.push(self.proposal(&item)?);
            }
        }
        Ok(found)
    }

    fn visible_section(&self, difference: &Body) -> Result<bool> {
        let Body::Difference { section, .. } = difference else {
            return Ok(false);
        };
        Ok(match self.get_any(section)? {
            Some(Item {
                body: Body::Section { record, .. },
                deleted: false,
                ..
            }) => self.get_any(&record)?.is_some_and(|r| !r.deleted),
            _ => false,
        })
    }

    fn proposal(&self, item: &Item) -> Result<Proposal> {
        let (change, changed_since, own_campaign) = match &item.body {
            Body::Difference {
                campaign,
                section,
                text,
                world_text,
            } => {
                let before = self.text(section)?;
                let changed = before != *world_text;
                let after = text.clone();
                (ProposedChange::Text { before, after }, changed, campaign)
            }
            Body::Record {
                name,
                campaign: Some(campaign),
                canon: false,
                copy_of: None,
                ..
            } => (
                ProposedChange::NewRecord { name: name.clone() },
                false,
                campaign,
            ),
            _ => return Err(Error::NotAllowed("nothing to approve here".into())),
        };
        let (world, _) = self.mode(own_campaign)?;
        let mut also_changes = vec![];
        for other in self.children("campaign", &world)? {
            let follows_world = !matches!(
                other.body,
                Body::Campaign {
                    mode: CampaignMode::SeparateCopy,
                    ..
                }
            );
            let has_own_text = match &item.body {
                Body::Difference { section, .. } => {
                    self.get(&id_for("difference", &other.id, section)).is_ok()
                }
                _ => false,
            };
            if other.id != *own_campaign && follows_world && !has_own_text {
                also_changes.push(other.id);
            }
        }
        Ok(Proposal {
            item: item.id.clone(),
            change,
            world_changed_since: changed_since,
            also_changes,
        })
    }

    /// Applies proposals the user approved, all or none. Each must still be as
    /// it was shown. `keep_as_is` lists campaigns that should go on with the
    /// old text; they get a difference of their own holding it.
    pub fn approve(&mut self, approved: &[Proposal], keep_as_is: &[Id]) -> Result<()> {
        self.atomically(|s| {
            for shown in approved {
                let item = s.get(&shown.item)?;
                if s.proposal(&item)? != *shown {
                    return Err(Error::NotAllowed(
                        "this changed after it was shown; look at it again".into(),
                    ));
                }
                match item.body {
                    Body::Difference { section, text, .. } => {
                        let before = s.text(&section)?;
                        for campaign in keep_as_is {
                            if shown.also_changes.contains(campaign) {
                                s.put(
                                    &id_for("difference", campaign, &section),
                                    &Body::Difference {
                                        campaign: campaign.clone(),
                                        section: section.clone(),
                                        text: before.clone(),
                                        world_text: before.clone(),
                                    },
                                )?;
                            }
                        }
                        s.set_text(&section, &text)?;
                        s.delete(&item.id)?;
                    }
                    Body::Record {
                        world,
                        name,
                        campaign,
                        copy_of,
                        ..
                    } => s.put(
                        &item.id,
                        &Body::Record {
                            world,
                            name,
                            campaign,
                            canon: true,
                            copy_of,
                        },
                    )?,
                    _ => return Err(Error::NotAllowed("nothing to approve here".into())),
                }
            }
            Ok(())
        })
    }
}
