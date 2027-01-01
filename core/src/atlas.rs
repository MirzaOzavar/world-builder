//! Maps, their pins, and the page a pin opens (design document, 6.2).

use crate::model::{Body, Id, Lettering};
use crate::party::PartyPlace;
use crate::store::Store;
use crate::structure::new_section;
use crate::timeline::EventRow;
use crate::turkish::plain;
use crate::view::{Mark, Named, Page, Related, Scope, Shown, View, Viewer};
use crate::{Content, Error, Home, Result, Visibility};
use std::collections::BTreeMap;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MapPage {
    pub map: Shown,
    /// What is painted over its clean map.
    pub political: Vec<Shown>,
    pub pins: Vec<PinRow>,
    pub roads: Vec<RoadRow>,
    /// Where the party of the campaign is on it.
    pub party: Option<PartyPlace>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RoadRow {
    pub road: Shown,
    /// Its own name, or those of the two pins.
    pub label: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PinRow {
    pub pin: Shown,
    /// The name of its record, or the pin's own title.
    pub label: String,
    /// The template of its record, for showing pins of one type only.
    pub template: Option<Id>,
}

/// What the application opens when the user clicks a pin.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PinOpens {
    Record(Id),
    /// Several records have the pin's name. [`Store::connect_pin`] takes the
    /// one the user chooses.
    Choose(Vec<Named>),
    /// No record has this name yet.
    Nothing,
}

/// A record as a place, sorted into the tabs of a pin. Empty ones are for the
/// screen to hide. A section with a `tab` is in that one, which the user chose,
/// and in none of the lists here.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlacePage {
    /// Fields, names, pictures and maps; the last are the sub-map tab.
    pub page: Page,
    /// Where it is.
    pub parents: Vec<Named>,
    /// The first section is always here, also while it is private: it says what
    /// the place is.
    pub overview: Vec<Shown>,
    pub people: Vec<Related>,
    pub places: Vec<Related>,
    pub events: Vec<EventRow>,
    /// Links that belong in no other tab.
    pub other: Vec<Related>,
    /// What the campaign says or adds here. Empty when looking at the world,
    /// and when the whole record is the campaign's.
    pub campaign_notes: Vec<Shown>,
    /// Private sections. Players never receive any.
    pub secrets: Vec<Shown>,
}

/// What becomes of the roads of a map when a whole network is made.
#[derive(Debug, Clone, Default)]
pub struct RoadChanges {
    pub remove: Vec<Id>,
    /// Those that were removed before.
    pub bring_back: Vec<Id>,
    /// Roads that take another way.
    pub lead: Vec<(Id, Vec<[u32; 2]>)>,
    pub add: Vec<NewRoad>,
}

#[derive(Debug, Clone)]
pub struct NewRoad {
    pub from: Id,
    pub to: Id,
    pub points: Vec<[u32; 2]>,
}

impl View<'_> {
    pub fn map(&self, id: &str) -> Result<MapPage> {
        let map = self.need(id)?;
        if !matches!(map.body, Body::Map { .. }) {
            return Err(Error::NotFound(format!("map {id}")));
        }
        let mut pins = vec![];
        for pin in self.parts("pin", id)? {
            let Body::Pin { record, title, .. } = &pin.body else {
                continue;
            };
            let of = match record {
                Some(record) => self.item(record)?.map(|r| r.body),
                None => None,
            };
            let (label, template) = match of {
                // It could tell players something that is still a secret.
                Some(Body::Record { name, template, .. }) => {
                    (name, template.filter(|_| self.viewer() == Viewer::Owner))
                }
                _ => (title.clone(), None),
            };
            pins.push(PinRow {
                label,
                template,
                pin,
            });
        }
        let label = |pin: &str| {
            let found = pins.iter().find(|p: &&PinRow| p.pin.id == pin);
            found.map(|p| p.label.clone()).unwrap_or_default()
        };
        let mut roads = vec![];
        for road in self.parts("road", id)? {
            let Body::Road { name, from, to, .. } = &road.body else {
                continue;
            };
            roads.push(RoadRow {
                label: match name.is_empty() {
                    true => format!("{} – {}", label(from), label(to)),
                    false => name.clone(),
                },
                road,
            });
        }
        Ok(MapPage {
            roads,
            party: self.party_on(id)?,
            political: self.parts("political_map", id)?,
            map,
            pins,
        })
    }

    /// Records with this name, however its letters are written: KARAKALE and
    /// Karakale are the same.
    fn records_named(&self, name: &str) -> Result<Vec<Named>> {
        let wanted = plain(name.trim());
        let mut found = vec![];
        for item in self.store.children("record", &self.world)? {
            if let Some(name) = self.name(&item.id)?
                && plain(name.trim()) == wanted
            {
                found.push(Named { id: item.id, name });
            }
        }
        Ok(found)
    }

    /// The key of a ready template or default type of link.
    fn key(&self, id: &str) -> Result<String> {
        Ok(match self.store.get_any(id)?.map(|i| i.body) {
            Some(Body::Template { key, .. } | Body::Relation { key, .. }) => {
                key.unwrap_or_default()
            }
            _ => String::new(),
        })
    }

    /// Whether a page is that of a place: by its template, by a pin or map, or
    /// because something is or lives there.
    fn is_place(&self, page: &Page, links: &[Related]) -> Result<bool> {
        if let Body::Record {
            template: Some(template),
            ..
        } = &page.record.body
        {
            match self.key(template)?.as_str() {
                "settlement" => return Ok(true),
                // Such as a guild with a house of its own.
                "" | "organization" => {}
                _ => return Ok(false),
            }
        }
        for link in links.iter().filter(|l| l.inverse) {
            if matches!(
                self.key(&link.relation)?.as_str(),
                "located_in" | "lives_in"
            ) {
                return Ok(true);
            }
        }
        if !page.maps.is_empty() {
            return Ok(true);
        }
        let pins = self.store.pointing_to("pin", &page.record.id)?;
        Ok(!self.shown(pins)?.is_empty())
    }

    /// Sorts a page into tabs, if it is that of a place.
    pub fn as_place(&self, page: Page) -> Result<std::result::Result<PlacePage, Page>> {
        let links = self.links(&page.record.id)?;
        if !self.is_place(&page, &links)? {
            return Ok(Err(page));
        }
        self.sorted(page, links).map(Ok)
    }

    pub fn place(&self, record: &str) -> Result<PlacePage> {
        let page = self.page(record)?;
        let links = self.links(record)?;
        self.sorted(page, links)
    }

    fn sorted(&self, page: Page, links: Vec<Related>) -> Result<PlacePage> {
        let mut place = PlacePage {
            parents: vec![],
            overview: vec![],
            people: vec![],
            places: vec![],
            events: vec![],
            other: vec![],
            campaign_notes: vec![],
            secrets: vec![],
            page,
        };
        let mut events = vec![];
        for link in links {
            let template = match self.item(&link.record)?.map(|r| r.body) {
                Some(Body::Record {
                    template: Some(t), ..
                }) => self.key(&t)?,
                _ => String::new(),
            };
            let relation = self.key(&link.relation)?;
            let inside = matches!(relation.as_str(), "located_in" | "part_of");
            if inside && !link.inverse {
                place.parents.push(Named {
                    id: link.record,
                    name: link.name,
                });
            } else if !self.store.children("event", &link.record)?.is_empty() {
                events.push(link.record);
            } else if template == "character" || (relation == "lives_in" && link.inverse) {
                place.people.push(link);
            } else if inside || matches!(template.as_str(), "settlement" | "organization") {
                place.places.push(link);
            } else {
                place.other.push(link);
            }
        }
        place.events = self.events_among(events.iter())?;
        let own_record = matches!(
            place.page.record.mark,
            Mark::CampaignOnly | Mark::NotYetCanon(_)
        );
        for (n, section) in place.page.sections.iter().enumerate() {
            if matches!(&section.body, Body::Section { tab, .. } if !tab.is_empty()) {
                continue;
            }
            let of_campaign = self.campaign.is_some()
                && !own_record
                && matches!(
                    section.mark,
                    Mark::CampaignOnly | Mark::NotYetCanon(_) | Mark::Differs
                );
            let tab = if of_campaign {
                &mut place.campaign_notes
            } else if n > 0 && section.body.visibility() == Some(Visibility::Private) {
                &mut place.secrets
            } else {
                &mut place.overview
            };
            tab.push(section.clone());
        }
        Ok(place)
    }
}

impl Store {
    /// Finds the record of a pin. One that stands alone is connected to the
    /// record with its name, if there is exactly one.
    pub fn open_pin(&mut self, scope: Scope, pin: &str) -> Result<PinOpens> {
        self.atomically(|s| {
            let mut found = {
                let view = s.view(scope, Viewer::Owner)?;
                match view.need(pin)?.body {
                    Body::Pin {
                        record: Some(record),
                        ..
                    } => return Ok(PinOpens::Record(record)),
                    Body::Pin { title, .. } => view.records_named(&title)?,
                    _ => return Err(Error::NotFound(format!("pin {pin}"))),
                }
            };
            Ok(match found.len() {
                0 => PinOpens::Nothing,
                1 => {
                    let record = found.remove(0).id;
                    s.connect_pin(scope, pin, Some(&record))?;
                    PinOpens::Record(record)
                }
                _ => PinOpens::Choose(found),
            })
        })
    }

    /// Makes a pin open this record. It then shows the record's name. Without
    /// one it stands alone again, with its own title.
    pub fn connect_pin(&mut self, scope: Scope, pin: &str, to: Option<&str>) -> Result<()> {
        self.atomically(|s| {
            let seen = s.view(scope, Viewer::Owner)?.need(pin)?.body;
            let mut new = seen.clone();
            match &mut new {
                Body::Pin { record, .. } => *record = to.map(Id::from),
                _ => return Err(Error::NotFound(format!("pin {pin}"))),
            }
            s.edit(scope, pin, &seen, &new)
        })
    }

    /// Turns a pin that stands alone into one with a record. The pin's title
    /// becomes the name and its note the first section.
    pub fn give_pin_a_record(
        &mut self,
        scope: Scope,
        pin: &str,
        template: Option<Id>,
    ) -> Result<Id> {
        self.atomically(|s| {
            let (world, seen) = {
                let view = s.view(scope, Viewer::Owner)?;
                (view.world.clone(), view.need(pin)?.body)
            };
            let Body::Pin {
                record: None,
                title,
                note,
                home,
                ..
            } = &seen
            else {
                return Err(Error::NotAllowed("this pin has a record already".into()));
            };
            let only_here = matches!(
                home,
                Home::Campaign {
                    standing: crate::Standing::Own,
                    ..
                }
            );
            let body = Body::Record {
                world,
                name: title.clone(),
                template,
                home: Home::World,
                copy_of: None,
                created: 0,
            };
            let new = s.create(scope, body, only_here)?;
            if !note.trim().is_empty() {
                let section = new_section(&new, "", Content::Text(note.clone()));
                s.create(scope, section, only_here)?;
            }
            let mut linked = seen.clone();
            if let Body::Pin { record, note, .. } = &mut linked {
                *record = Some(new.clone());
                note.clear();
            }
            s.edit(scope, pin, &seen, &linked)?;
            Ok(new)
        })
    }

    /// Shows a new drawing on a map. Pins keep their place, because it is
    /// stored relative to the image.
    pub fn replace_map_image(&mut self, scope: Scope, map: &str, bytes: &[u8]) -> Result<()> {
        let image = self.save_image(bytes)?;
        self.change_map(scope, map, |body| {
            if let Body::Map { image: old, .. } = body {
                *old = image.clone();
            }
        })
    }

    /// Makes and changes many roads of a map in one step: all of it, or nothing.
    /// Gives back the new ones, which count as made automatically.
    pub fn change_roads(
        &mut self,
        scope: Scope,
        map: &str,
        changes: RoadChanges,
    ) -> Result<Vec<Id>> {
        self.atomically(|s| {
            for id in &changes.bring_back {
                s.bring_back(scope, id)?;
            }
            for id in &changes.remove {
                s.need_road(scope, map, id)?;
                s.remove(scope, id)?;
            }
            for (id, way) in changes.lead {
                let seen = s.need_road(scope, map, &id)?;
                let mut new = seen.clone();
                if let Body::Road { points, joints, .. } = &mut new {
                    // Another computer may have bent it by hand in the meantime.
                    if joints.is_some() {
                        continue;
                    }
                    *points = way;
                }
                s.edit(scope, &id, &seen, &new)?;
            }
            let new = changes.add.into_iter().map(|road| {
                let body = Body::Road {
                    map: map.into(),
                    from: road.from,
                    to: road.to,
                    name: String::new(),
                    points: road.points,
                    automatic: true,
                    joints: None,
                    style: None,
                    visibility: Visibility::Private,
                    home: Home::World,
                };
                s.create(scope, body, false)
            });
            new.collect()
        })
    }

    fn need_road(&self, scope: Scope, map: &str, id: &str) -> Result<Body> {
        let body = self.view(scope, Viewer::Owner)?.need(id)?.body;
        match &body {
            Body::Road { map: of, .. } if of == map => Ok(body),
            _ => Err(Error::NotFound(format!("road {id}"))),
        }
    }

    /// Keeps the heights of a map, or goes back to those estimated from its
    /// image. They too are relative to the image, so another one can replace it.
    /// Gives back the name of their file.
    pub fn set_relief(
        &mut self,
        scope: Scope,
        map: &str,
        heights: Option<&[u8]>,
    ) -> Result<Option<String>> {
        let file = heights.map(|h| self.save_image(h)).transpose()?;
        self.change_map(scope, map, |body| {
            if let Body::Map { relief, .. } = body {
                *relief = file.clone();
            }
        })?;
        Ok(file)
    }

    /// Keeps what is land, sea and fresh water on a map, relative to its image.
    /// Gives back the name of the file.
    pub fn set_coast(&mut self, scope: Scope, map: &str, kinds: &[u8]) -> Result<String> {
        let file = self.save_image(kinds)?;
        self.change_map(scope, map, |body| {
            if let Body::Map { coast, .. } = body {
                *coast = Some(file.clone());
            }
        })?;
        Ok(file)
    }

    /// Keeps how wide and high the land on a map is, in thousandths of a mile.
    pub fn set_map_size(&mut self, scope: Scope, map: &str, to: [u32; 2]) -> Result<()> {
        if to.contains(&0) {
            return Err(Error::NotAllowed("a map cannot be 0 miles wide".into()));
        }
        self.change_map(scope, map, |body| {
            if let Body::Map { size, .. } = body {
                *size = Some(to);
            }
        })
    }

    /// Keeps how large all pins of a map are, in percent of the usual size.
    pub fn set_pin_size(&mut self, scope: Scope, map: &str, percent: u32) -> Result<()> {
        if percent == 0 {
            return Err(Error::NotAllowed("pins cannot be 0% large".into()));
        }
        self.change_map(scope, map, |body| {
            if let Body::Map { pin_size, .. } = body {
                *pin_size = percent;
            }
        })
    }

    /// Gives a map a look of its own in 3D, or takes it away again.
    pub fn set_styles(
        &mut self,
        scope: Scope,
        map: &str,
        to: Option<BTreeMap<String, String>>,
    ) -> Result<()> {
        self.change_map(scope, map, |body| {
            if let Body::Map { styles, .. } = body {
                *styles = to.clone();
            }
        })
    }

    /// Keeps which parts of a map look different, relative to its image, or lets all of
    /// it look the same again. Gives back the name of the file.
    pub fn set_painted(
        &mut self,
        scope: Scope,
        map: &str,
        looks: Option<&[u8]>,
    ) -> Result<Option<String>> {
        let file = looks.map(|l| self.save_image(l)).transpose()?;
        self.change_map(scope, map, |body| {
            if let Body::Map { painted, .. } = body {
                *painted = file.clone();
            }
        })?;
        Ok(file)
    }

    /// Lets a single road or pin look different from the others in 3D, or like them again.
    pub fn set_style(&mut self, scope: Scope, item: &str, to: Option<String>) -> Result<()> {
        let seen = self.view(scope, Viewer::Owner)?.need(item)?.body;
        let mut new = seen.clone();
        match &mut new {
            Body::Pin { style, .. } | Body::Road { style, .. } => *style = to,
            _ => return Err(Error::NotFound(format!("road or pin {item}"))),
        }
        self.edit(scope, item, &seen, &new)
    }

    /// Writes the name of a pin over its map, or takes it away again.
    pub fn set_lettering(&mut self, scope: Scope, pin: &str, to: Option<Lettering>) -> Result<()> {
        if to.as_ref().is_some_and(|l| l.size == 0) {
            return Err(Error::NotAllowed("letters cannot be 0 high".into()));
        }
        let seen = self.view(scope, Viewer::Owner)?.need(pin)?.body;
        let mut new = seen.clone();
        let Body::Pin { lettering, .. } = &mut new else {
            return Err(Error::NotFound(format!("pin {pin}")));
        };
        *lettering = to;
        self.edit(scope, pin, &seen, &new)
    }

    /// Keeps the colors of a political map, relative to the image of its map. Gives
    /// back the name of the file.
    pub fn set_colors(&mut self, scope: Scope, political: &str, points: &[u8]) -> Result<String> {
        let file = self.save_image(points)?;
        let seen = self.view(scope, Viewer::Owner)?.need(political)?.body;
        let mut new = seen.clone();
        let Body::PoliticalMap { colors, .. } = &mut new else {
            return Err(Error::NotFound(format!("political map {political}")));
        };
        *colors = Some(file.clone());
        self.edit(scope, political, &seen, &new)?;
        Ok(file)
    }

    fn change_map(&mut self, scope: Scope, map: &str, change: impl Fn(&mut Body)) -> Result<()> {
        let seen = self.view(scope, Viewer::Owner)?.need(map)?.body;
        if !matches!(seen, Body::Map { .. }) {
            return Err(Error::NotFound(format!("map {map}")));
        }
        let mut new = seen.clone();
        change(&mut new);
        self.edit(scope, map, &seen, &new)
    }
}
