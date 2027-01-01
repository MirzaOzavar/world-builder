//! What the window shows of a campaign: how it differs from its world, what it
//! could make part of the world, and its sessions.

use crate::details::Details;
use crate::timeline::in_words;
use crate::view::{Named, name_of, road_name};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, HashSet};
use world_builder_core::{
    Body, CampaignMode, Change, Content, Error, Home, Id, Mark, Month, Progress, Proposal,
    Proposed, Result, Scope, Stop, Store, View, Viewer, Visibility, relation_id,
};

/// The campaign that is open.
#[derive(Debug, Serialize)]
pub struct CampaignView {
    pub world: Named,
    pub mode: CampaignMode,
    /// The type of link that puts something in a session.
    pub session_link: Option<Id>,
    /// The latest first.
    pub sessions: Vec<SessionRow>,
    pub secrets: Vec<SecretView>,
    /// The characters of the players.
    pub players: Vec<Named>,
    /// What only some of them see, with who they are.
    pub shown_to: BTreeMap<Id, Vec<Id>>,
}

/// A text that the players do not know at first.
#[derive(Debug, Serialize)]
pub struct SecretView {
    pub section: Id,
    pub record: Named,
    pub title: String,
    /// How it begins.
    pub text: String,
    /// Whether the player view shows it.
    pub open: bool,
    /// Who sees it, if only some of them do.
    pub players: Vec<Id>,
    /// The record of the session in which they learned it.
    pub learned_in: Option<Id>,
}

#[derive(Debug, Serialize)]
pub struct SessionRow {
    /// Its record, which is its page.
    pub record: Id,
    pub name: String,
    #[serde(flatten)]
    pub session: SessionView,
    /// Where the party came, in order.
    pub stops: Vec<StopView>,
}

#[derive(Debug, Serialize)]
pub struct StopView {
    pub id: Id,
    /// The record of the place.
    pub record: Id,
    pub name: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct SessionView {
    pub id: Id,
    pub number: i64,
    pub played_on: Option<String>,
    pub progress: Progress,
}

/// Something a campaign could make part of its world.
#[derive(Debug, Serialize)]
pub struct ProposalView {
    /// Changes when the proposal does, so that only what was seen is approved.
    pub seal: String,
    pub record: Named,
    pub change: &'static str,
    pub kind: &'static str,
    pub title: String,
    pub before: String,
    pub after: String,
    /// The world was edited after the campaign wrote this.
    pub world_changed_since: bool,
    /// Campaigns that would see the change too.
    pub also_changes: Vec<Named>,
}

pub fn campaign(view: &View, store: &Store) -> Result<Option<CampaignView>> {
    let Some(id) = view.campaign() else {
        return Ok(None);
    };
    let Body::Campaign { world, mode, .. } = store.get(id)?.body else {
        return Err(Error::NotFound(id.into()));
    };
    let mut sessions = vec![];
    for item in store.all("session")? {
        let Some(session) = view.item(&item.id)?.and_then(|s| session(s.id, s.body)) else {
            continue;
        };
        if let Body::Session { record, .. } = item.body {
            sessions.push(SessionRow {
                name: view.name(&record)?.unwrap_or_default(),
                stops: view.stops(&record)?.into_iter().map(stop).collect(),
                record,
                session,
            });
        }
    }
    sessions.sort_by_key(|s| -s.session.number);
    let name = name_of(&store.get(&world)?.body);
    // The user may have deleted the usual one.
    let usual = relation_id(&world, "related_to");
    let session_link = match view.item(&usual)? {
        Some(_) => Some(usual),
        None => view
            .parts("relation", &world)?
            .into_iter()
            .next()
            .map(|r| r.id),
    };
    Ok(Some(CampaignView {
        world: Named { id: world, name },
        mode,
        session_link,
        sessions,
        secrets: secrets(view, store)?,
        players: view
            .player_characters()?
            .into_iter()
            .map(Named::from)
            .collect(),
        shown_to: view.shown_to_some()?,
    }))
}

/// So much of a secret is shown in lists.
const BEGINNING: usize = 400;

fn secrets(view: &View, store: &Store) -> Result<Vec<SecretView>> {
    let calendar = store.calendar(view.world())?;
    let mut some = view.shown_to_some()?;
    let secrets = view.secrets()?.into_iter();
    secrets
        .map(|secret| {
            let text = content(view, &secret.section.body, &calendar)?;
            Ok(SecretView {
                record: secret.record.into(),
                title: name_of(&secret.section.body),
                text: text.chars().take(BEGINNING).collect(),
                open: secret.section.body.visibility() == Some(Visibility::Open),
                players: some.remove(&secret.section.id).unwrap_or_default(),
                section: secret.section.id,
                learned_in: secret.learned_in,
            })
        })
        .collect()
}

/// What players see of a record besides its name.
#[derive(Debug, Serialize)]
pub struct OpenedView {
    pub record: Named,
    pub texts: Vec<OpenText>,
    pub pictures: usize,
}

#[derive(Debug, Serialize)]
pub struct OpenText {
    pub section: Id,
    pub title: String,
    pub text: String,
}

/// Every record that players see. `view` is theirs.
pub fn opened(view: &View, store: &Store) -> Result<Vec<OpenedView>> {
    let calendar = store.calendar(view.world())?;
    let mut all = vec![];
    for record in view.records()? {
        let mut texts = vec![];
        for section in view.parts("section", &record.id)? {
            let section = view.titled(section)?;
            let text = content(view, &section.body, &calendar)?;
            if !text.trim().is_empty() {
                texts.push(OpenText {
                    title: name_of(&section.body),
                    text: text.chars().take(BEGINNING).collect(),
                    section: section.id,
                });
            }
        }
        all.push(OpenedView {
            pictures: view.parts("picture", &record.id)?.len(),
            record: Named {
                name: name_of(&record.body),
                id: record.id,
            },
            texts,
        });
    }
    Ok(all)
}

fn stop(stop: Stop) -> StopView {
    StopView {
        id: stop.id,
        record: stop.place.id,
        name: stop.place.name,
    }
}

pub fn session(id: Id, body: Body) -> Option<SessionView> {
    match body {
        Body::Session {
            number,
            played_on,
            progress,
            ..
        } => Some(SessionView {
            id,
            number,
            played_on,
            progress,
        }),
        _ => None,
    }
}

/// Records about which a campaign says something else than the world.
pub fn differing(view: &View, store: &Store) -> Result<HashSet<Id>> {
    let mut found = HashSet::new();
    let Some(campaign) = view.campaign() else {
        return Ok(found);
    };
    for item in store.children("difference", campaign)? {
        let Body::Difference {
            item,
            world_version,
            ..
        } = &item.body
        else {
            continue;
        };
        found.insert(item.clone());
        for (id, kind) in world_version.refs() {
            if kind == "record" {
                found.insert(id.clone());
            }
        }
    }
    Ok(found)
}

/// Whether a record may be put in categories of the world from here. A campaign
/// that does not change its world may do it only with its own records.
pub fn may_arrange_world(view: &View, store: &Store, record: &Body) -> Result<bool> {
    let Some(own) = view.campaign() else {
        return Ok(true);
    };
    let direct = matches!(
        store.get(own)?.body,
        Body::Campaign {
            mode: CampaignMode::ChangeWorld,
            ..
        }
    );
    Ok(direct || matches!(record.home(), Some(Home::Campaign { campaign, .. }) if campaign == own))
}

/// How something stands between a campaign and its world, if there is more to
/// say than that it is of the world.
pub fn standing(mark: &Mark, in_campaign: bool) -> Option<&'static str> {
    match mark {
        Mark::World => None,
        Mark::From(_) => (!in_campaign).then_some("from"),
        Mark::NotYetCanon(_) => Some("not_yet"),
        Mark::CampaignOnly => Some("own"),
        Mark::Differs => Some("differs"),
    }
}

/// Items of the world that the campaign took out, with their names, and when.
pub fn taken_out(store: &Store, campaign: &str, world: &View) -> Result<Vec<(Id, Body, i64)>> {
    let mut found = vec![];
    for difference in store.children("difference", campaign)? {
        if let Body::Difference {
            item,
            change: Change::Removed,
            ..
        } = &difference.body
            && let Some(shown) = world.item(item)?
        {
            found.push((shown.id, shown.body, difference.at));
        }
    }
    Ok(found)
}

pub fn proposals(store: &Store, campaign: &str) -> Result<Vec<ProposalView>> {
    let own = store.view(Scope::Campaign(campaign), Viewer::Owner)?;
    let world = store.view(Scope::World(own.world()), Viewer::Owner)?;
    let calendar = store.calendar(own.world())?;
    let mut found = vec![];
    for proposal in store.proposals(campaign)? {
        let (change, body, before, after) = match &proposal.change {
            Proposed::New { body, parts } => {
                let mut text = vec![describe(&own, body, &calendar)?];
                for part in parts {
                    if let Some(part) = own.item(part)? {
                        let said = describe(&own, &part.body, &calendar)?;
                        let title = name_of(&part.body);
                        if !said.is_empty() {
                            text.push([title, said].join(": "));
                        }
                    }
                }
                ("new", body, String::new(), text.join("\n"))
            }
            Proposed::Edit { before, after } => {
                let then = describe(&world, before, &calendar)?;
                ("edit", after, then, describe(&own, after, &calendar)?)
            }
            Proposed::Remove { body } => (
                "remove",
                body,
                describe(&world, body, &calendar)?,
                String::new(),
            ),
        };
        let mut also_changes = vec![];
        for id in &proposal.also_changes {
            also_changes.push(Named {
                name: name_of(&store.get(id)?.body),
                id: id.clone(),
            });
        }
        found.push(ProposalView {
            seal: seal(&proposal),
            title: name_of(body),
            kind: body.kind(),
            record: proposal.about.into(),
            world_changed_since: proposal.world_changed_since,
            change,
            before,
            after,
            also_changes,
        });
    }
    // What is about one record stands together, the record itself first.
    found.sort_by(|a, b| {
        (&a.record.name, &a.record.id, a.kind != "record").cmp(&(
            &b.record.name,
            &b.record.id,
            b.kind != "record",
        ))
    });
    Ok(found)
}

fn seal(proposal: &Proposal) -> String {
    let digest = Sha256::digest(format!("{proposal:?}"));
    digest.iter().map(|b| format!("{b:02x}")).collect()
}

/// What an item says, in one text, with what is said about it.
fn describe(view: &View, body: &Body, calendar: &[Month]) -> Result<String> {
    let said = [
        content(view, body, calendar)?,
        Details::of(body).in_words(calendar),
    ];
    let said = said.into_iter().filter(|s| !s.is_empty());
    Ok(said.collect::<Vec<_>>().join("\n"))
}

fn content(view: &View, body: &Body, calendar: &[Month]) -> Result<String> {
    Ok(match body {
        Body::Section { content, .. } => match content {
            Content::Text(text) | Content::Number(text) => text.clone(),
            Content::YesNo(yes) => if *yes { "Yes" } else { "No" }.into(),
            Content::Date(when) => in_words(when, calendar),
        },
        Body::Event { when, progress, .. } => {
            let state = match progress {
                Progress::Planned => " (planned)",
                Progress::Happened => "",
                Progress::Cancelled => " (cancelled)",
            };
            in_words(when, calendar) + state
        }
        Body::Link {
            from, to, relation, ..
        } => {
            let relation = match view.item(relation)?.map(|r| r.body) {
                Some(Body::Relation { name, .. }) => name,
                _ => String::new(),
            };
            let end = |id: &Id| view.name(id).map(Option::unwrap_or_default);
            format!("{} {relation} {}", end(from)?, end(to)?)
        }
        Body::Pin {
            map,
            record,
            title,
            x,
            y,
            icon,
            color,
            note,
            from_zoom,
            size,
            ..
        } => {
            let map = view.item(map)?.map(|m| name_of(&m.body));
            let name = match record {
                Some(record) => view.name(record)?,
                None => None,
            };
            // Its place in percent of the picture, so that a moved pin differs.
            let place = |v: &u32| f64::from(*v) / 10_000.0;
            let shown = match from_zoom {
                0 => String::new(),
                percent => format!("from {percent}%"),
            };
            let large = match size {
                100 => String::new(),
                percent => format!("size {percent}%"),
            };
            let place = format!(
                "{}, {} ({:.1}, {:.1})",
                name.unwrap_or_else(|| title.clone()),
                map.unwrap_or_default(),
                place(x),
                place(y)
            );
            let look = [icon, color, &large, &shown, note].map(String::as_str);
            let parts = [place.as_str()].into_iter().chain(look);
            let parts: Vec<_> = parts.filter(|p| !p.is_empty()).collect();
            parts.join(", ")
        }
        Body::PoliticalMap { colors, .. } => {
            // The colors cannot be told in words, only that they are others.
            let painted = match colors {
                Some(file) => format!("colors {}", &file[..6.min(file.len())]),
                None => "nothing painted yet".into(),
            };
            format!("{} ({painted})", name_of(body))
        }
        Body::Road { points, joints, .. } => {
            // Another way cannot be told in words either.
            let way = Sha256::digest(match joints {
                Some(joints) => format!("{points:?} {joints:?}"),
                None => format!("{points:?}"),
            });
            let pin = |id: &Id| Ok(view.item(id)?.map(|p| p.body));
            let name = road_name(view, body, pin)?;
            format!("{name} (way {:02x}{:02x}{:02x})", way[0], way[1], way[2])
        }
        other => name_of(other),
    })
}

/// Applies what was shown under these seals, all or none.
pub fn approve(store: &mut Store, campaign: &str, seals: &[String], keep: &[Id]) -> Result<()> {
    let mut chosen = store.proposals(campaign)?;
    chosen.retain(|p| seals.contains(&seal(p)));
    if chosen.len() != seals.len() {
        return Err(Error::NotAllowed(
            "this changed after it was shown; look at it again".into(),
        ));
    }
    store.approve(campaign, &chosen, keep)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::view::{GoesWith, goes_with, trash, versions, worlds};
    use std::sync::Arc;
    use world_builder_core::{SystemClock, Truth, new_section};

    fn section(store: &Store, scope: Scope, id: &str) -> Body {
        let view = store.view(scope, Viewer::Owner).unwrap();
        view.item(id).unwrap().unwrap().body
    }

    fn write(store: &mut Store, scope: Scope, id: &str, text: &str) {
        let seen = section(store, scope, id);
        let mut new = seen.clone();
        if let Body::Section { content, .. } = &mut new {
            *content = Content::Text(text.into());
        }
        store.edit(scope, id, &seen, &new).unwrap();
    }

    #[test]
    fn a_campaign_lists_its_own_earlier_texts_and_what_it_took_out() {
        let dir = tempfile::tempdir().unwrap();
        let mut store = Store::open(dir.path(), "PC", Arc::new(SystemClock)).unwrap();
        let world = store.create_world("Sample World").unwrap();
        let of_world = Scope::World(&world);
        let record = Body::Record {
            world: world.clone(),
            name: "Grey Inn".into(),
            template: None,
            home: Home::World,
            copy_of: None,
            created: 0,
        };
        let inn = store.create(of_world, record, false).unwrap();
        let text = new_section(&inn, "Description", Content::Text("It stands.".into()));
        let text = store.create(of_world, text, false).unwrap();
        let campaign = store
            .create_campaign(&world, "The Long Road", CampaignMode::KeepDifferences)
            .unwrap();
        let here = Scope::Campaign(&campaign);
        write(&mut store, here, &text, "It burned down.");

        let earlier = |store: &Store, scope: Scope| -> Vec<Content> {
            let view = store.view(scope, Viewer::Owner).unwrap();
            let found = versions(store, &view, &inn).unwrap();
            found.into_iter().map(|v| v.content).collect()
        };
        // The world has no earlier text, and does not know the campaign's.
        assert!(earlier(&store, of_world).is_empty());
        store.follow_world(&campaign, &text).unwrap();
        let own = Content::Text("It burned down.".into());
        assert!(earlier(&store, here).contains(&own));

        let offered = proposals(&store, &campaign).unwrap();
        assert!(offered.is_empty(), "{offered:?}");
        store.remove(here, &text).unwrap();
        let names = |store: &Store, place: &str| -> Vec<String> {
            let found = trash(store, place).unwrap();
            found.into_iter().map(|d| d.name).collect()
        };
        assert_eq!(names(&store, &campaign), ["Grey Inn, Description"]);
        assert!(names(&store, &world).is_empty());

        // What was seen is approved, and nothing else.
        let offered = proposals(&store, &campaign).unwrap();
        assert_eq!(offered[0].change, "remove");
        assert!(approve(&mut store, &campaign, &["another".into()], &[]).is_err());
        let seals = [offered[0].seal.clone()];
        approve(&mut store, &campaign, &seals, &[]).unwrap();
        assert_eq!(names(&store, &world), ["Grey Inn, Description"]);

        // That something is only a rumor here is a change of its own.
        store.restore_from_trash(&text).unwrap();
        let seen = section(&store, here, &text);
        let mut new = seen.clone();
        let rumor = Details {
            truth: Truth::Rumor,
            ..Details::default()
        };
        assert!(rumor.put(&mut new));
        store.edit(here, &text, &seen, &new).unwrap();
        let offered = proposals(&store, &campaign).unwrap();
        assert_eq!(offered[0].before, "It stands.");
        assert_eq!(offered[0].after, "It stands.\nRumor");
    }

    #[test]
    fn a_deleted_campaign_says_what_went_and_waits_in_the_trash_of_its_world() {
        let dir = tempfile::tempdir().unwrap();
        let mut store = Store::open(dir.path(), "PC", Arc::new(SystemClock)).unwrap();
        let world = store.create_world("Sample World").unwrap();
        let campaign = store
            .create_campaign(&world, "The Long Road", CampaignMode::KeepDifferences)
            .unwrap();
        let add = |store: &mut Store, name: &str| {
            let record = Body::Record {
                world: world.clone(),
                name: name.into(),
                template: None,
                home: Home::World,
                copy_of: None,
                created: 0,
            };
            let campaign = Scope::Campaign(&campaign);
            store.create(campaign, record, false).unwrap()
        };
        let inn = add(&mut store, "Grey Inn");
        let offered = store.proposals(&campaign).unwrap();
        store.approve(&campaign, &offered, &[]).unwrap();
        let guest = add(&mut store, "The Hooded Guest");
        let gone = add(&mut store, "The Empty House");
        store.delete(&gone).unwrap();
        store.create_session(&campaign, "First evening").unwrap();

        let expected = GoesWith {
            records: 1,
            sessions: 1,
            stay: 1,
            ..GoesWith::default()
        };
        assert_eq!(goes_with(&store, &campaign).unwrap(), expected);
        let expected = GoesWith {
            records: 2,
            campaigns: 1,
            ..GoesWith::default()
        };
        assert_eq!(goes_with(&store, &world).unwrap(), expected);
        assert!(goes_with(&store, &inn).is_err());

        let names = |store: &Store| -> Vec<String> {
            let found = trash(store, &world).unwrap();
            found.into_iter().map(|d| d.name).collect()
        };
        assert_eq!(names(&store), ["The Empty House"]);
        store.delete(&campaign).unwrap();
        // The house would not be seen without its campaign.
        assert_eq!(names(&store), ["The Long Road"]);
        let listed = worlds(&store).unwrap().remove(0);
        assert!(listed.campaigns.is_empty());
        assert_eq!(listed.deleted_campaigns[0].id, campaign);
        assert!(goes_with(&store, &campaign).is_err());
        store.restore_from_trash(&campaign).unwrap();
        assert_eq!(names(&store), ["The Empty House"]);
        let view = store.view(Scope::World(&world), Viewer::Owner).unwrap();
        assert!(view.item(&guest).unwrap().is_some());
    }
}
