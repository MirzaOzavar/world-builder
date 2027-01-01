//! Brings data saved by an earlier version of the application up to date.
//!
//! It is used for the database, for backups, and for change files that another
//! computer sent before it was updated.

use crate::{DATA_VERSION, Result};
use rusqlite::{Connection, params};
use serde_json::Value;

/// Changes one body from the previous data version to the next.
type Step = fn(&mut Value);

/// The first step turns version 1 into version 2, and so on. A step is never
/// changed after a release.
const STEPS: &[Step] = &[
    // 2: a map can have a relief.
    |body| {
        if body["kind"] == "map" {
            body["relief"] = Value::Null;
        }
    },
    // 3: a map can have a coast.
    |body| {
        if body["kind"] == "map" {
            body["coast"] = Value::Null;
        }
    },
    // 4: political maps are a new kind of item. Nothing that was there changes.
    |_| {},
    // 5: roads are a new kind of item. Nothing that was there changes.
    |_| {},
    // 6: the stops of a session are a new kind of item. Nothing that was there changes.
    |_| {},
    // 7: the secrets of a campaign are a new kind of item. Nothing that was there changes.
    |_| {},
    // 8: fights and those in them are new kinds of items. Nothing that was there changes.
    |_| {},
    // 9: creatures are a new kind of item, and a fighter can be one of them.
    |body| {
        if body["kind"] == "fighter" {
            body["creature"] = Value::Null;
        }
    },
    // 10: a map can have a size in miles.
    |body| {
        if body["kind"] == "map" {
            body["size"] = Value::Null;
        }
    },
    // 11: a pin has a size.
    |body| {
        if body["kind"] == "pin" {
            body["size"] = 100.into();
        }
    },
    // 12: stars are a new kind of item. Nothing that was there changes.
    |_| {},
    // 13: a road says whether it was made automatically.
    |body| {
        if body["kind"] == "road" {
            body["automatic"] = false.into();
        }
    },
    // 14: a map has a size for all of its pins.
    |body| {
        if body["kind"] == "map" {
            body["pin_size"] = 100.into();
        }
    },
    // 15: the file with the heights of a map tells planted forests from others, and places
    // that stay without forest. Older files are read as before, so nothing here changes.
    |_| {},
    // 16: a map can have a look of its own in 3D.
    |body| {
        if body["kind"] == "map" {
            body["styles"] = Value::Null;
        }
    },
    // 17: parts of a map, and single roads and pins, can have a look of their own.
    |body| {
        if body["kind"] == "map" {
            body["painted"] = Value::Null;
        } else if body["kind"] == "road" || body["kind"] == "pin" {
            body["style"] = Value::Null;
        }
    },
    // 18: a road can be shaped by hand. Those that are there were found by the application.
    |body| {
        if body["kind"] == "road" {
            body["joints"] = Value::Null;
        }
    },
    // 19: the steps, cards and happenings of a session are new kinds of items. Nothing
    // that was there changes.
    |_| {},
    // 20: where the party is on a map is a new kind of item. Nothing that was there changes.
    |_| {},
    // 21: a calendar has weekdays, which begin with ours, in the language of its months.
    // The date of today is a new kind of item.
    |body| {
        if body["kind"] == "calendar" {
            let days = match body["months"][0]["name"].as_str() {
                Some("Ocak") => [
                    "Pazartesi",
                    "Salı",
                    "Çarşamba",
                    "Perşembe",
                    "Cuma",
                    "Cumartesi",
                    "Pazar",
                ],
                _ => [
                    "Monday",
                    "Tuesday",
                    "Wednesday",
                    "Thursday",
                    "Friday",
                    "Saturday",
                    "Sunday",
                ],
            };
            body["week"] = serde_json::json!({ "days": days, "first": 0 });
        }
    },
    // 22: the file with the heights of a map tells where the user planted or cleared parts
    // of a forest. Older files are read as before, so nothing here changes.
    |_| {},
    // 23: a link in a text can keep the words it was made from. Those that are there show
    // the name of their record, as before.
    |_| {},
    // 24: the name of a step can have links to records in it. Nothing that was there changes.
    |_| {},
    // 25: what only some players see is a new kind of item. What was open stays open to all.
    |_| {},
    // 26: the heading under which players find a record is a new kind of item.
    |_| {},
    // 27: random tables are a new kind of item. Nothing that was there changes.
    |_| {},
    // 28: the name of a pin can be written over the map.
    |body| {
        if body["kind"] == "pin" {
            body["lettering"] = Value::Null;
        }
    },
    // 29: a text can hold tables, which earlier versions would lose. Nothing that was
    // there changes.
    |_| {},
    // 30: an event tells what wrote it down, and a line of a session whether the user left
    // it out of the timeline. All that is there was written by the user, and not left out.
    |body| {
        if body["kind"] == "event" {
            body["source"] = Value::Null;
        } else if body["kind"] == "happening" {
            body["left_out"] = false.into();
        }
    },
];

const _: () = assert!(STEPS.len() + 1 == DATA_VERSION as usize);

pub fn body(value: &mut Value, from: u32) {
    run(STEPS, value, from);
}

fn run(steps: &[Step], value: &mut Value, from: u32) {
    for step in &steps[from as usize - 1..] {
        everywhere(value, *step);
    }
}

/// A campaign difference holds two more bodies inside.
fn everywhere(value: &mut Value, step: Step) {
    if value["kind"] == "difference" {
        everywhere(&mut value["world_version"], step);
        if let Some(instead) = value["change"].get_mut("instead") {
            everywhere(instead, step);
        }
    }
    step(value);
}

/// Upgrades the current state and the history. Runs inside a transaction.
pub fn database(db: &Connection, from: u32) -> Result<()> {
    database_with(STEPS, db, from)
}

fn database_with(steps: &[Step], db: &Connection, from: u32) -> Result<()> {
    if from as usize > steps.len() {
        return Ok(());
    }
    for table in ["item", "change"] {
        let mut read = db.prepare(&format!("SELECT n, body FROM {table}"))?;
        let mut write = db.prepare(&format!(
            "UPDATE {table} SET body = ?2, kind = ?3 WHERE n = ?1"
        ))?;
        let rows = read.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?;
        for (n, text) in rows.collect::<rusqlite::Result<Vec<_>>>()? {
            let mut value: Value = serde_json::from_str(&text)?;
            run(steps, &mut value, from);
            write.execute(params![n, value.to_string(), value["kind"].as_str()])?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// Pretend steps, to test the mechanism before the first real one exists.
    const PRETEND: &[Step] = &[
        |b| {
            if b["kind"] == "section" {
                b["mood"] = json!("calm");
            }
        },
        |b| {
            if b["kind"] == "section" {
                b["mood"] = json!(format!("very {}", b["mood"].as_str().unwrap()));
            }
        },
    ];

    #[test]
    fn steps_run_in_order_from_the_saved_version() {
        let mut old = json!({"kind": "section"});
        run(PRETEND, &mut old, 1);
        assert_eq!(old["mood"], "very calm");
        let mut newer = json!({"kind": "section", "mood": "sad"});
        run(PRETEND, &mut newer, 2);
        assert_eq!(newer["mood"], "very sad");
        let mut other = json!({"kind": "world"});
        run(PRETEND, &mut other, 1);
        assert_eq!(other, json!({"kind": "world"}));
    }

    #[test]
    fn bodies_inside_a_campaign_difference_are_upgraded_too() {
        let mut d = json!({
            "kind": "difference",
            "world_version": {"kind": "section"},
            "change": {"instead": {"kind": "section"}}
        });
        run(PRETEND, &mut d, 1);
        assert_eq!(d["world_version"]["mood"], "very calm");
        assert_eq!(d["change"]["instead"]["mood"], "very calm");
        let mut removed =
            json!({"kind": "difference", "world_version": {"kind": "world"}, "change": "removed"});
        run(PRETEND, &mut removed, 1);
        assert_eq!(removed["change"], "removed");
    }

    #[test]
    fn weekdays_have_the_language_of_the_months() {
        let first = |month: &str| {
            let mut calendar = json!({"kind": "calendar", "months": [{"name": month, "days": 31}]});
            body(&mut calendar, 20);
            calendar["week"]["days"][0].clone()
        };
        assert_eq!(first("Ocak"), "Pazartesi");
        assert_eq!(first("Frost"), "Monday");
    }

    #[test]
    fn the_history_is_upgraded_with_the_current_state() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(
            r#"CREATE TABLE item (n INTEGER, kind TEXT, body TEXT);
               CREATE TABLE change (n INTEGER, kind TEXT, body TEXT);
               INSERT INTO item VALUES (1, 'section', '{"kind":"section"}');
               INSERT INTO change VALUES (7, 'section', '{"kind":"section"}');"#,
        )
        .unwrap();
        database_with(PRETEND, &db, 1).unwrap();
        for table in ["item", "change"] {
            let text: String = db
                .query_row(&format!("SELECT body FROM {table}"), [], |r| r.get(0))
                .unwrap();
            assert!(text.contains("very calm"), "{table}: {text}");
        }
    }
}
