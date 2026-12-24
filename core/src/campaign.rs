//! Campaigns: what a campaign says instead of the world.

use crate::Result;
use crate::model::Body;
use serde_json::{Map, Value};

/// What says where an item belongs. A campaign cannot change these.
const FIXED: [&str; 4] = ["kind", "home", "created", "copy_of"];

fn fields(body: &Body) -> Result<Map<String, Value>> {
    match serde_json::to_value(body)? {
        Value::Object(fields) => Ok(fields),
        _ => unreachable!("a body is always written as an object"),
    }
}

/// The parts of an item in which `version` departs from `base`.
pub(crate) fn changed_fields(base: &Body, version: &Body) -> Result<Vec<String>> {
    let (base, version) = (fields(base)?, fields(version)?);
    Ok(version
        .into_iter()
        .filter(|(key, value)| !FIXED.contains(&key.as_str()) && base.get(key) != Some(value))
        .map(|(key, _)| key)
        .collect())
}

/// The campaign's version of an item. What the campaign did not touch follows
/// the world, also when the world changes later.
pub(crate) fn overlay(world_now: &Body, base: &Body, campaign: &Body) -> Result<Body> {
    let mut result = fields(world_now)?;
    let own = fields(campaign)?;
    for key in changed_fields(base, campaign)? {
        result.insert(key.clone(), own[&key].clone());
    }
    Ok(serde_json::from_value(Value::Object(result))?)
}
