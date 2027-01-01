//! Making a map the same in a campaign and in its world: what the window shows before,
//! and doing it.

use crate::view::{MapView, Named, map_view, name_of};
use crate::{Answer, App, is_relief, read, world_of, write};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use tauri::State;
use tauri::ipc::{InvokeBody, Request};
use world_builder_core::{
    Body, CampaignMode, Counts, Error, Id, MapPage, MapPart, Mark, Matched, Matching, Scope, Store,
    Viewer,
};

/// A campaign whose maps are those of its world, until it changes something on them.
#[derive(Serialize)]
pub struct Partner {
    #[serde(flatten)]
    campaign: Named,
    /// The maps that both have.
    maps: Vec<Named>,
}

/// The campaigns whose maps can be made the same as those of the world: the open one, or
/// all of the open world.
#[tauri::command(async)]
pub fn map_partners(app: State<App>, place: Id) -> Answer<Vec<Partner>> {
    read(&app, |s| partners(s, &place))
}

fn partners(s: &Store, place: &str) -> Result<Vec<Partner>, Error> {
    let world = world_of(s, place)?;
    let mut found = vec![];
    for item in s.children("campaign", &world)? {
        // The others have maps of their own, or none that differ.
        let keeps = CampaignMode::KeepDifferences;
        if !matches!(&item.body, Body::Campaign { mode, .. } if *mode == keeps)
            || (place != world && item.id != place)
        {
            continue;
        }
        let own = s.view(Scope::Campaign(&item.id), Viewer::Owner)?;
        let mut maps = vec![];
        for map in s.view(Scope::World(&world), Viewer::Owner)?.maps()? {
            if matches!(map.mark, Mark::World | Mark::From(_)) && own.item(&map.id)?.is_some() {
                maps.push(Named {
                    name: name_of(&map.body),
                    id: map.id,
                });
            }
        }
        found.push(Partner {
            campaign: Named {
                name: name_of(&item.body),
                id: item.id,
            },
            maps,
        });
    }
    Ok(found)
}

#[derive(Deserialize)]
pub struct Wish {
    campaign: Id,
    map: Id,
    to_world: bool,
    parts: Vec<Part>,
    /// The file with the heights of one and the forests of the other.
    mixed: Option<String>,
}

/// The names that the window uses.
#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "snake_case")]
enum Part {
    Picture,
    Heights,
    Forests,
    Water,
    Roads,
    Pins,
    Political,
    Looks,
}

const PARTS: [(Part, MapPart); 8] = [
    (Part::Picture, MapPart::Picture),
    (Part::Heights, MapPart::Heights),
    (Part::Forests, MapPart::Forests),
    (Part::Water, MapPart::Water),
    (Part::Roads, MapPart::Roads),
    (Part::Pins, MapPart::Pins),
    (Part::Political, MapPart::Political),
    (Part::Looks, MapPart::Looks),
];

impl From<&Wish> for Matching {
    fn from(wish: &Wish) -> Matching {
        let chosen = PARTS.iter().filter(|(part, _)| wish.parts.contains(part));
        Matching {
            map: wish.map.clone(),
            to_world: wish.to_world,
            parts: chosen.map(|(_, part)| *part).collect(),
            mixed: wish.mixed.clone(),
        }
    }
}

#[derive(Serialize)]
pub struct CountsView {
    added: usize,
    changed: usize,
    removed: usize,
    accepted: usize,
}

impl From<Counts> for CountsView {
    fn from(c: Counts) -> CountsView {
        CountsView {
            added: c.added,
            changed: c.changed,
            removed: c.removed,
            accepted: c.accepted,
        }
    }
}

#[derive(Serialize)]
pub struct MatchView {
    /// Changes when one of the two maps does, so that only what was seen is done.
    seal: String,
    /// The map that is to be like the other, and what it will be.
    before: MapView,
    after: MapView,
    /// The other one, which stays as it is.
    from: MapView,
    counts: BTreeMap<Part, CountsView>,
    /// Names of pins that only the campaign has after all.
    stay: Vec<String>,
    others: Vec<Named>,
}

/// Shows what would become of a map, and changes nothing.
#[tauri::command(async)]
pub fn preview_match(app: State<App>, wish: Wish) -> Answer<MatchView> {
    app.data
        .write(|s| preview(s, &wish))
        .map_err(|e| e.to_string())
}

fn preview(s: &mut Store, wish: &Wish) -> Result<MatchView, Error> {
    let from = source(s, wish)?;
    let matched = s.tried(|s| s.match_map(&wish.campaign, &wish.into()))?;
    let seal = seal(&from, &matched);
    let counts = PARTS
        .iter()
        .filter_map(|(part, of)| Some((*part, (*matched.counts.get(of)?).into())));
    let mut others = vec![];
    for id in &matched.others {
        others.push(Named {
            name: name_of(&s.get(id)?.body),
            id: id.clone(),
        });
    }
    Ok(MatchView {
        seal,
        from: map_view(from),
        counts: counts.collect(),
        others,
        stay: matched.stay,
        before: map_view(matched.before),
        after: map_view(matched.after),
    })
}

/// The map that the other one is to be like.
fn source(s: &Store, wish: &Wish) -> Result<MapPage, Error> {
    let world = world_of(s, &wish.campaign)?;
    let scope = match wish.to_world {
        true => Scope::Campaign(&wish.campaign),
        false => Scope::World(&world),
    };
    s.view(scope, Viewer::Owner)?.map(&wish.map)
}

fn seal(from: &MapPage, matched: &Matched) -> String {
    let Matched {
        before,
        counts,
        stay,
        others,
        // It was written at another time.
        after: _,
    } = matched;
    let digest = Sha256::digest(format!("{before:?}{from:?}{counts:?}{stay:?}{others:?}"));
    digest.iter().map(|b| format!("{b:02x}")).collect()
}

/// Does what was shown under this seal.
#[tauri::command(async)]
pub fn match_maps(app: State<App>, wish: Wish, seal: String) -> Answer<()> {
    write(&app, |s| apply(s, &wish, &seal))
}

fn apply(s: &mut Store, wish: &Wish, shown: &str) -> Result<(), Error> {
    s.atomically(|s| {
        let from = source(s, wish)?;
        let matched = s.match_map(&wish.campaign, &wish.into())?;
        match seal(&from, &matched) == shown {
            true => Ok(()),
            false => Err(Error::NotAllowed(
                "this changed after it was shown; look at it again".into(),
            )),
        }
    })
}

/// Keeps heights and forests that the window took from two maps, without a map yet that
/// has them. They are the body of the request, and the answer is the name of the file.
#[tauri::command(async)]
pub fn keep_mixed(app: State<App>, request: Request) -> Answer<String> {
    let file = match request.body() {
        InvokeBody::Raw(h) if is_relief(h) => h,
        _ => return Err("the heights did not arrive".into()),
    };
    read(&app, |s| s.save_image(file))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    use world_builder_core::{Home, SystemClock, Visibility};

    #[test]
    fn only_what_was_shown_is_done() {
        let dir = tempfile::tempdir().unwrap();
        let mut s = Store::open(dir.path(), "PC", Arc::new(SystemClock)).unwrap();
        let world = s.create_world("Sample World").unwrap();
        let record = Body::Record {
            world: world.clone(),
            name: "The coast".into(),
            template: None,
            home: Home::World,
            copy_of: None,
            created: 0,
        };
        let record = s.add(record).unwrap();
        let map = Body::Map {
            record,
            name: "Coast".into(),
            image: s.save_image(b"drawing").unwrap(),
            relief: None,
            coast: None,
            size: None,
            pin_size: 100,
            styles: None,
            painted: None,
            position: 0,
            visibility: Visibility::Private,
            home: Home::World,
        };
        let map = s.add(map).unwrap();
        let keep = CampaignMode::KeepDifferences;
        let campaign = s.create_campaign(&world, "Main", keep).unwrap();
        s.create_campaign(&world, "Copy", CampaignMode::SeparateCopy)
            .unwrap();
        for place in [&world, &campaign] {
            let found = partners(&s, place).unwrap();
            assert_eq!(found.len(), 1, "the copy has maps of its own");
            assert_eq!(found[0].campaign.id, campaign);
            assert_eq!(found[0].maps[0].id, map);
        }

        let set = |s: &mut Store, coast: &[u8]| {
            s.set_coast(Scope::Campaign(&campaign), &map, coast)
                .unwrap()
        };
        let wish = Wish {
            campaign: campaign.clone(),
            map: map.clone(),
            to_world: true,
            parts: vec![Part::Water],
            mixed: None,
        };
        let first = set(&mut s, b"a river");
        let shown = preview(&mut s, &wish).unwrap();
        assert_eq!(shown.before.coast, None);
        assert_eq!(shown.after.coast.as_ref(), Some(&first));
        set(&mut s, b"another river");
        assert!(apply(&mut s, &wish, &shown.seal).is_err());
        let again = preview(&mut s, &wish).unwrap();
        assert_eq!(again.before.coast, None, "nothing was done");
        apply(&mut s, &wish, &again.seal).unwrap();
        let now = preview(&mut s, &wish).unwrap();
        assert_eq!(now.before.coast, again.after.coast);
    }
}
