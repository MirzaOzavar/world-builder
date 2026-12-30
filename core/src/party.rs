//! Where the party of a campaign is now, on each map (design document, 6.2). The stops
//! of its sessions tell where it was.

use crate::model::{Body, Id, Visibility, id_for};
use crate::store::Store;
use crate::view::{Scope, View, Viewer};
use crate::{Error, Result};

/// All that is known about the party on one map.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PartyPlace {
    /// Measured like the place of a pin.
    pub at: [u32; 2],
    /// In milliseconds since 1970.
    pub moved: i64,
    pub hidden: bool,
    pub visibility: Visibility,
}

/// Two computers that put it on the same map while offline mean the same party.
fn party_id(campaign: &str, map: &str) -> Id {
    id_for("party", campaign, map)
}

impl View<'_> {
    /// Nothing in the world itself, which has no party.
    pub fn party_on(&self, map: &str) -> Result<Option<PartyPlace>> {
        let Some(campaign) = self.campaign() else {
            return Ok(None);
        };
        let found = self.item(&party_id(campaign, map))?;
        Ok(found.and_then(|party| match party.body {
            Body::Party {
                x,
                y,
                moved,
                hidden,
                visibility,
                ..
            } => Some(PartyPlace {
                at: [x, y],
                moved,
                hidden,
                visibility,
            }),
            _ => None,
        }))
    }
}

impl Store {
    /// Puts the party somewhere on a map, where it is seen from then on. Players see it
    /// too, unless the user hid it from them there. Gives back what was there before,
    /// so that [`Store::set_party`] can undo it.
    pub fn move_party(
        &mut self,
        campaign: &str,
        map: &str,
        to: [u32; 2],
    ) -> Result<Option<PartyPlace>> {
        self.atomically(|s| {
            let before = s
                .view(Scope::Campaign(campaign), Viewer::Owner)?
                .party_on(map)?;
            let now = PartyPlace {
                at: to,
                moved: s.clock.now(),
                hidden: false,
                visibility: before.map_or(Visibility::Open, |b| b.visibility),
            };
            s.set_party(campaign, map, Some(now))?;
            Ok(before)
        })
    }

    /// Makes the party on a map exactly so, or takes it away.
    pub fn set_party(&mut self, campaign: &str, map: &str, to: Option<PartyPlace>) -> Result<()> {
        self.atomically(|s| {
            let id = party_id(campaign, map);
            {
                let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
                if !matches!(view.need(map)?.body, Body::Map { .. }) {
                    return Err(Error::NotFound(format!("map {map}")));
                }
                if to.is_none() && view.party_on(map)?.is_none() {
                    return Ok(());
                }
            }
            let Some(party) = to else {
                return s.delete(&id);
            };
            s.put(
                &id,
                &Body::Party {
                    campaign: campaign.into(),
                    map: map.into(),
                    x: party.at[0],
                    y: party.at[1],
                    moved: party.moved,
                    hidden: party.hidden,
                    visibility: party.visibility,
                },
            )
        })
    }
}
