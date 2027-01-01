//! Fights of a campaign: who takes part, in which order, and whose turn it is.
//!
//! Nothing here belongs to one game. A fighter has a number for its order, one for
//! its armor, hit points and conditions, and each of them can stay empty.

use crate::defaults::category_id;
use crate::model::{Body, Condition, Content, Id, Part, new_id};
use crate::store::Store;
use crate::structure::STEP;
use crate::view::{Named, Scope, Shown, View, Viewer};
use crate::{Error, Result, turkish};
use serde::Deserialize;

/// More than any table can play, and few enough to be shown at once.
pub const MOST_FIGHTERS: usize = 200;
/// The number at which a lair acts, after everybody else who has it.
const LAIR_INITIATIVE: i64 = 20;
pub(crate) const MOST: i64 = 99_999;

/// What the user does to one fighter.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "what", content = "to", rename_all = "snake_case")]
pub enum FighterChange {
    Name(String),
    Initiative(Option<i64>),
    Armor(Option<i64>),
    Hp(Option<i64>),
    MaxHp(Option<i64>),
    /// Which creature it is. Its name and numbers stay as they are.
    Creature(Option<Id>),
    TempHp(i64),
    /// Takes hit points, temporary ones first.
    Hurt(i64),
    Heal(i64),
    AddCondition(String),
    RemoveCondition(String),
    /// How strong a condition is. At zero it is gone.
    Level(String, u8),
}

/// A fight, with those who take part in their order.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Combat {
    pub id: Id,
    pub name: String,
    /// Zero until the first turn.
    pub round: i64,
    pub turn: Option<Id>,
    pub fighters: Vec<Shown>,
}

/// What an enemy begins with when it is added as a creature that is known.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Known {
    pub creature: Id,
    pub name: String,
    pub armor: Option<i64>,
    pub hp: Option<i64>,
}

fn no<T>(why: &str) -> Result<T> {
    Err(Error::NotAllowed(why.into()))
}

/// Whether it is passed over, because it is an enemy that fell. A player still
/// has a turn then.
fn is_out(body: &Body) -> bool {
    matches!(
        body,
        Body::Fighter {
            part: Part::Enemy,
            hp: Some(0),
            ..
        }
    )
}

impl View<'_> {
    /// The fights of the campaign, in the order the user gave them.
    pub fn combats(&self) -> Result<Vec<Shown>> {
        match self.campaign() {
            Some(campaign) => self.parts("combat", campaign),
            None => Ok(vec![]),
        }
    }

    pub fn combat(&self, id: &str) -> Result<Combat> {
        match self.need(id)?.body {
            Body::Combat {
                name, round, turn, ..
            } => Ok(Combat {
                fighters: self.parts("fighter", id)?,
                id: id.into(),
                name,
                round,
                turn,
            }),
            _ => Err(Error::NotFound(format!("combat {id}"))),
        }
    }

    /// The creatures the user wrote, by name.
    pub fn creatures(&self) -> Result<Vec<Shown>> {
        let mut found = self.parts("creature", self.world())?;
        found.sort_by_cached_key(|c| match &c.body {
            Body::Creature { name, .. } => turkish::order(name),
            _ => vec![],
        });
        Ok(found)
    }

    /// The campaign's category of player characters. A campaign from before it had one
    /// can have made its own with this name.
    fn player_category(&self) -> Result<Option<Id>> {
        let Some(campaign) = self.campaign() else {
            return Ok(None);
        };
        let usual = category_id(campaign, "player_characters");
        Ok(match self.item(&usual)? {
            Some(category) => Some(category.id),
            None => self
                .categories()?
                .into_iter()
                .map(|row| row.category)
                .find(|c| {
                    matches!(&c.body, Body::Category { campaign: Some(_), name, .. }
                        if name.trim().eq_ignore_ascii_case("player characters"))
                })
                .map(|c| c.id),
        })
    }

    /// The characters of the players: what is in that category.
    pub fn player_characters(&self) -> Result<Vec<Named>> {
        let Some(category) = self.player_category()? else {
            return Ok(vec![]);
        };
        // Those below it hold their stories and goals, not other characters.
        let records = self.records_in(&category, false)?.into_iter();
        Ok(records
            .filter_map(|r| match r.body {
                Body::Record { name, .. } => Some(Named { id: r.id, name }),
                _ => None,
            })
            .collect())
    }

    /// The armor and the most hit points that a character's page tells, wherever
    /// it says "AC 18" or "Max HP: 45".
    fn numbers_of(&self, record: &str) -> Result<(Option<i64>, Option<i64>)> {
        let page = self.page(record)?;
        let mut texts = vec![];
        let mut read = |title: &str, body: &Body| {
            if let Body::Section {
                content: Content::Text(text) | Content::Number(text),
                ..
            } = body
            {
                texts.push(format!("{title}: {text}"));
            }
        };
        for field in &page.fields {
            for value in &field.values {
                read(&field.name, &value.body);
            }
        }
        for section in &page.sections {
            if let Body::Section { title, .. } = &section.body {
                read(title, &section.body);
            }
        }
        let text = texts.join("\n").replace(['*', '_'], "").to_lowercase();
        let first = |labels: &[&str]| labels.iter().find_map(|label| number_after(&text, label));
        let armor = first(&["ac", "armor class", "armour class"]);
        let hp = first(&[
            "max hp",
            "hp max",
            "maximum hp",
            "max hit points",
            "hit point maximum",
            "hit points",
            "hp",
        ]);
        Ok((armor, hp))
    }
}

/// The number that follows a word, as in "hp: 45". Of "74/103" it is the larger.
fn number_after(text: &str, label: &str) -> Option<i64> {
    let digits = |text: &str| -> Option<(i64, usize)> {
        let end = text.find(|c: char| !c.is_ascii_digit());
        let end = end.unwrap_or(text.len());
        Some((text[..end].parse().ok()?, end))
    };
    text.match_indices(label).find_map(|(at, _)| {
        if text[..at]
            .chars()
            .next_back()
            .is_some_and(char::is_alphanumeric)
        {
            return None;
        }
        let rest = text[at + label.len()..].trim_start_matches([' ', ':', '=', '|', '\t', '\n']);
        let (number, end) = digits(rest)?;
        let after = rest[end..].trim_start();
        // "2d8" is no number of hit points.
        if after.starts_with(char::is_alphabetic) && rest[end..].starts_with(char::is_alphabetic) {
            return None;
        }
        let other = after.strip_prefix('/').map(str::trim_start);
        let other = other.and_then(digits).map_or(0, |(n, _)| n);
        Some(number.max(other)).filter(|n| (0..=MOST).contains(n))
    })
}

impl Store {
    /// Makes a record the character of a player of the campaign.
    pub fn add_player(&mut self, campaign: &str, record: &str) -> Result<()> {
        self.atomically(|s| {
            let here = Scope::Campaign(campaign);
            let found = {
                let view = s.view(here, Viewer::Owner)?;
                view.need(record)?;
                view.player_category()?
            };
            let category = match found {
                Some(category) => category,
                None => s.add_category(here, None, "Player Characters")?,
            };
            s.set_category(record, &category, true)
        })
    }

    pub fn add_combat(&mut self, campaign: &str, name: &str) -> Result<Id> {
        self.atomically(|s| {
            s.mode(campaign)?;
            let mut body = Body::Combat {
                campaign: campaign.into(),
                name: name.trim().into(),
                position: 0,
                round: 0,
                turn: None,
            };
            let end = s.next_position(&body)?;
            body.position_mut().into_iter().for_each(|p| *p = end);
            s.add(body)
        })
    }

    pub fn rename_combat(&mut self, campaign: &str, combat: &str, to: &str) -> Result<()> {
        self.change_combat(campaign, combat, |name, _, _| *name = to.trim().into())
    }

    fn change_combat(
        &mut self,
        campaign: &str,
        combat: &str,
        with: impl FnOnce(&mut String, &mut i64, &mut Option<Id>),
    ) -> Result<()> {
        let mut body = {
            let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
            view.need(combat)?.body
        };
        let Body::Combat {
            name, round, turn, ..
        } = &mut body
        else {
            return Err(Error::NotFound(format!("combat {combat}")));
        };
        with(name, round, turn);
        self.put_while_typing(combat, &body)
    }

    // ---- who takes part -----------------------------------------------------------

    /// Adds characters of the campaign, each only once.
    pub fn add_players(&mut self, campaign: &str, combat: &str, records: &[Id]) -> Result<()> {
        self.atomically(|s| {
            for record in records {
                let new = {
                    let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
                    let there = view.combat(combat)?.fighters;
                    if there.iter().any(
                        |f| matches!(&f.body, Body::Fighter { record: Some(r), .. } if r == record),
                    ) {
                        continue;
                    }
                    let name = view.name(record)?.ok_or(Error::NotFound(record.clone()))?;
                    let (armor, hp) = view.numbers_of(record)?;
                    Body::Fighter {
                        combat: combat.into(),
                        part: Part::Player,
                        record: Some(record.clone()),
                        creature: None,
                        name,
                        group: None,
                        number: None,
                        initiative: None,
                        armor,
                        hp,
                        max_hp: hp,
                        temp_hp: 0,
                        conditions: vec![],
                        position: 0,
                    }
                };
                s.add_fighter(campaign, new)?;
            }
            Ok(())
        })
    }

    /// Adds enemies without a name yet. Several are of one kind: what is first
    /// written for one of them holds for all.
    pub fn add_enemies(&mut self, campaign: &str, combat: &str, count: usize) -> Result<Vec<Id>> {
        self.atomically(|s| {
            let group = (count > 1).then(new_id);
            (1..=count.min(MOST_FIGHTERS + 1))
                .map(|number| {
                    let new = Body::Fighter {
                        combat: combat.into(),
                        part: Part::Enemy,
                        record: None,
                        creature: None,
                        name: String::new(),
                        number: group.is_some().then_some(number as u32),
                        group: group.clone(),
                        initiative: None,
                        armor: None,
                        hp: None,
                        max_hp: None,
                        temp_hp: 0,
                        conditions: vec![],
                        position: 0,
                    };
                    s.add_fighter(campaign, new)
                })
                .collect()
        })
    }

    /// Adds enemies that are a known creature, as many as wanted. They are numbered
    /// on from those of the name who are there.
    pub fn add_known(
        &mut self,
        campaign: &str,
        combat: &str,
        known: &Known,
        count: usize,
    ) -> Result<Vec<Id>> {
        self.atomically(|s| {
            let name = known.name.trim();
            let there = {
                let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
                view.combat(combat)?.fighters
            };
            let named = FighterChange::Name(name.into());
            let alone = |f: &Shown| matches!(&f.body, Body::Fighter { name: n, .. } if n == name);
            let taken = highest_number(&there, &named).max(there.iter().any(alone).into());
            let added = s.add_enemies(campaign, combat, count)?;
            for (i, id) in added.iter().enumerate() {
                let mut body = s.get(id)?.body;
                apply(&mut body, &named, 0, taken, false)?;
                if let Body::Fighter { name, creature, .. } = &mut body {
                    if count > 1 || taken > 0 {
                        *name = format!("{}{}", numbered(name), taken as usize + i + 1);
                    }
                    *creature = Some(known.creature.clone());
                }
                for change in [
                    FighterChange::Armor(known.armor),
                    FighterChange::MaxHp(known.hp),
                ] {
                    apply(&mut body, &change, 0, 0, false)?;
                }
                s.put_while_typing(id, &body)?;
            }
            Ok(added)
        })
    }

    /// Adds a line for what the place itself does.
    pub fn add_lair(&mut self, campaign: &str, combat: &str, name: &str) -> Result<Id> {
        self.atomically(|s| {
            let new = Body::Fighter {
                combat: combat.into(),
                part: Part::Lair,
                record: None,
                creature: None,
                name: name.into(),
                group: None,
                number: None,
                initiative: Some(LAIR_INITIATIVE),
                armor: None,
                hp: None,
                max_hp: None,
                temp_hp: 0,
                conditions: vec![],
                position: 0,
            };
            let id = s.add_fighter(campaign, new)?;
            s.put_in_order(campaign, combat, &[&id])?;
            Ok(id)
        })
    }

    fn add_fighter(&mut self, campaign: &str, mut body: Body) -> Result<Id> {
        {
            let combat = body.refs()[0].0;
            let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
            if view.combat(combat)?.fighters.len() >= MOST_FIGHTERS {
                return no("this fight has as many fighters as it can have");
            }
        }
        let end = self.next_position(&body)?;
        body.position_mut().into_iter().for_each(|p| *p = end);
        self.add(body)
    }

    /// Takes a fighter out. If it was its turn, the next one has it.
    pub fn remove_fighter(&mut self, campaign: &str, fighter: &str) -> Result<()> {
        self.atomically(|s| {
            let combat = s.combat_of(campaign, fighter)?;
            if combat.turn.as_deref() == Some(fighter) {
                s.next_turn(campaign, &combat.id)?;
            }
            s.delete(fighter)
        })
    }

    fn combat_of(&self, campaign: &str, fighter: &str) -> Result<Combat> {
        let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
        match view.need(fighter)?.body {
            Body::Fighter { combat, .. } => view.combat(&combat),
            _ => Err(Error::NotFound(format!("fighter {fighter}"))),
        }
    }

    // ---- what happens to them --------------------------------------------------------

    pub fn change_fighter(
        &mut self,
        campaign: &str,
        fighter: &str,
        change: FighterChange,
    ) -> Result<()> {
        self.atomically(|s| {
            let combat = s.combat_of(campaign, fighter)?;
            let group = match s.get(fighter)?.body {
                Body::Fighter { group, .. } => group,
                _ => None,
            };
            // Those added with it, which still have nothing where it had nothing.
            let same_kind = combat.fighters.iter().filter(|f| {
                f.id != fighter
                    && group.is_some()
                    && matches!(&f.body, Body::Fighter { group: g, .. } if *g == group)
            });
            let mut others: Vec<_> = same_kind.cloned().collect();
            let mut body = s.get(fighter)?.body;
            let was = body.clone();
            others.retain(|other| still_like(&other.body, &was, &change));
            let taken = highest_number(&combat.fighters, &change);
            apply(&mut body, &change, combat.round, taken, !others.is_empty())?;
            s.put_while_typing(fighter, &body)?;
            for other in &mut others {
                apply(&mut other.body, &change, combat.round, taken, true)?;
                s.put_while_typing(&other.id, &other.body)?;
            }
            if matches!(change, FighterChange::Initiative(_)) && body != was {
                let moved: Vec<_> = combat
                    .fighters
                    .iter()
                    .map(|f| f.id.as_str())
                    .filter(|id| *id == fighter || others.iter().any(|o| o.id == *id))
                    .collect();
                s.put_in_order(campaign, &combat.id, &moved)?;
            }
            Ok(())
        })
    }

    /// Puts fighters where their initiative says: after all who have the same or
    /// a higher one. The others stay in the order the user gave them.
    fn put_in_order(&mut self, campaign: &str, combat: &str, moved: &[&str]) -> Result<()> {
        let fighters = {
            let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
            view.combat(combat)?.fighters
        };
        let (moving, mut order): (Vec<_>, Vec<_>) = fighters
            .into_iter()
            .partition(|f| moved.contains(&f.id.as_str()));
        for fighter in moving {
            let now = rank(&fighter.body);
            let before = order.iter().position(|other| rank(&other.body) < now);
            order.insert(before.unwrap_or(order.len()), fighter);
        }
        for (i, mut fighter) in order.into_iter().enumerate() {
            let to = i as i64 * STEP;
            if fighter.body.position() != Some(to) {
                fighter
                    .body
                    .position_mut()
                    .into_iter()
                    .for_each(|p| *p = to);
                self.put_while_typing(&fighter.id, &fighter.body)?;
            }
        }
        Ok(())
    }

    // ---- turns ---------------------------------------------------------------------

    /// Gives the turn to the next one in the list. After the last, a new round
    /// begins with the first.
    pub fn next_turn(&mut self, campaign: &str, combat: &str) -> Result<()> {
        self.pass_turn(campaign, combat, 1)
    }

    /// Takes the last step back. Before the first turn, the fight has not begun.
    pub fn previous_turn(&mut self, campaign: &str, combat: &str) -> Result<()> {
        self.pass_turn(campaign, combat, -1)
    }

    fn pass_turn(&mut self, campaign: &str, combat: &str, step: i64) -> Result<()> {
        let now = {
            let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
            view.combat(combat)?
        };
        let count = now.fighters.len() as i64;
        let at = |id: &Id| now.fighters.iter().position(|f| f.id == *id);
        let current = now.turn.as_ref().and_then(at).map(|i| i as i64);
        let mut round = now.round;
        let mut place = match current {
            Some(place) => place,
            None if step < 0 => count,
            None => -1,
        };
        if step > 0 && round == 0 {
            round = 1;
            place = -1;
        }
        for _ in 0..count {
            place += step;
            if place >= count {
                place = 0;
                round += 1;
            } else if place < 0 {
                place = count - 1;
                round -= 1;
            }
            if round < 1 {
                break;
            }
            let next = &now.fighters[place as usize];
            if !is_out(&next.body) {
                let next = next.id.clone();
                return self.change_combat(campaign, combat, |_, r, turn| {
                    *r = round;
                    *turn = Some(next);
                });
            }
        }
        if round < 1 {
            return self.change_combat(campaign, combat, |_, r, turn| {
                *r = 0;
                *turn = None;
            });
        }
        // Nobody is left who could have a turn.
        Ok(())
    }

    /// Makes the fight ready to be played from the beginning: everybody is
    /// unhurt and free of conditions.
    pub fn start_over(&mut self, campaign: &str, combat: &str) -> Result<()> {
        self.atomically(|s| {
            let fighters = {
                let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
                view.combat(combat)?.fighters
            };
            for mut fighter in fighters {
                if let Body::Fighter {
                    hp,
                    max_hp,
                    temp_hp,
                    conditions,
                    ..
                } = &mut fighter.body
                {
                    *hp = max_hp.or(*hp);
                    *temp_hp = 0;
                    conditions.clear();
                }
                s.put(&fighter.id, &fighter.body)?;
            }
            s.change_combat(campaign, combat, |_, round, turn| {
                *round = 0;
                *turn = None;
            })
        })
    }
}

/// The higher one acts first. A lair acts after the others with its number.
fn rank(body: &Body) -> (i64, bool) {
    match body {
        Body::Fighter {
            initiative, part, ..
        } => (initiative.unwrap_or(i64::MIN), *part != Part::Lair),
        _ => (i64::MIN, false),
    }
}

/// Whether a change of one also holds for another of its kind: both have nothing
/// yet where the change is.
fn still_like(other: &Body, was: &Body, change: &FighterChange) -> bool {
    let empty = |body: &Body| {
        let Body::Fighter {
            name,
            creature,
            initiative,
            armor,
            hp,
            max_hp,
            ..
        } = body
        else {
            return false;
        };
        match change {
            FighterChange::Name(to) => name.is_empty() && !to.trim().is_empty(),
            FighterChange::Initiative(_) => initiative.is_none(),
            FighterChange::Creature(_) => creature.is_none(),
            FighterChange::Armor(_) => armor.is_none(),
            FighterChange::Hp(_) | FighterChange::MaxHp(_) => hp.is_none() && max_hp.is_none(),
            _ => false,
        }
    };
    empty(other) && empty(was)
}

/// "Zombie" becomes "Zombie 2", and "Monster1" becomes "Monster1.2".
fn numbered(name: &str) -> String {
    let dot = name.ends_with(|c: char| c.is_ascii_digit());
    format!("{name}{}", if dot { '.' } else { ' ' })
}

/// The highest number that fighters of this name have already.
fn highest_number(fighters: &[Shown], change: &FighterChange) -> u32 {
    let FighterChange::Name(name) = change else {
        return 0;
    };
    let start = numbered(name.trim());
    let number = |f: &Shown| match &f.body {
        Body::Fighter { name, .. } => name.strip_prefix(&start)?.parse().ok(),
        _ => None,
    };
    let highest = fighters.iter().filter_map(number).max();
    highest.filter(|n| *n < 10_000).unwrap_or(0)
}

/// `taken` is the last number in use for the name, and `several` tells that others
/// get the name too.
fn apply(
    body: &mut Body,
    change: &FighterChange,
    now: i64,
    taken: u32,
    several: bool,
) -> Result<()> {
    let Body::Fighter {
        part,
        creature,
        name,
        number,
        initiative,
        armor,
        hp,
        max_hp,
        temp_hp,
        conditions,
        ..
    } = body
    else {
        return no("this is no fighter");
    };
    let within = |n: Option<i64>, least: i64| match n {
        Some(n) if !(least..=MOST).contains(&n) => no("this number is too large or too small"),
        n => Ok(n),
    };
    if *part == Part::Lair
        && !matches!(
            change,
            FighterChange::Name(_) | FighterChange::Initiative(_)
        )
    {
        return no("a place has only a name and an initiative");
    }
    match change {
        FighterChange::Name(to) => {
            let to = to.trim();
            *name = match number {
                Some(number) if several => format!("{}{}", numbered(to), taken + *number),
                _ => to.into(),
            };
        }
        FighterChange::Initiative(to) => *initiative = within(*to, -MOST)?,
        FighterChange::Creature(to) => *creature = to.clone(),
        FighterChange::Armor(to) => *armor = within(*to, 0)?,
        FighterChange::Hp(to) => {
            let to = within(*to, 0)?;
            *hp = to;
            match (to, *max_hp) {
                (Some(_), None) => *max_hp = to,
                (Some(n), Some(most)) => *hp = Some(n.min(most)),
                _ => {}
            }
        }
        FighterChange::MaxHp(to) => {
            let to = within(*to, 0)?;
            // Before the fight the user is still writing down an unhurt one.
            let unhurt = hp.is_none() || now == 0 && *hp == *max_hp;
            *max_hp = to;
            if let Some(most) = to {
                *hp = match *hp {
                    Some(n) if !unhurt => Some(n.min(most)),
                    _ => Some(most),
                };
            }
        }
        FighterChange::TempHp(to) => *temp_hp = within(Some(*to), 0)?.unwrap_or(0),
        FighterChange::Hurt(by) => {
            let (Some(now), Some(by)) = (*hp, within(Some(*by), 0)?) else {
                return no("write down the hit points first");
            };
            let first = by.min(*temp_hp);
            *temp_hp -= first;
            *hp = Some((now - (by - first)).max(0));
        }
        FighterChange::Heal(by) => {
            let (Some(now), Some(by)) = (*hp, within(Some(*by), 0)?) else {
                return no("write down the hit points first");
            };
            *hp = Some((now + by).min(max_hp.unwrap_or(MOST)));
        }
        FighterChange::AddCondition(to) => {
            let to = to.trim();
            let known = |c: &Condition| c.name.to_lowercase() == to.to_lowercase();
            if to.is_empty() || to.chars().count() > 60 {
                return no("a condition needs a short name");
            }
            if !conditions.iter().any(known) {
                conditions.push(Condition {
                    name: to.into(),
                    round: now,
                    level: None,
                });
            }
        }
        FighterChange::RemoveCondition(gone) => conditions.retain(|c| c.name != *gone),
        FighterChange::Level(of, 0) => conditions.retain(|c| c.name != *of),
        FighterChange::Level(of, to) => {
            for condition in conditions.iter_mut().filter(|c| c.name == *of) {
                condition.level = Some(*to);
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::number_after;

    #[test]
    fn numbers_are_found_behind_their_words() {
        let text = "race: elf\nac: 18, max hp 45\nhit points: 74/103\nhp: 2d8\npace 30";
        assert_eq!(number_after(text, "ac"), Some(18));
        assert_eq!(number_after(text, "max hp"), Some(45));
        assert_eq!(number_after(text, "hit points"), Some(103));
        assert_eq!(number_after("hp: 2d8", "hp"), None);
        assert_eq!(number_after("pace 30", "ac"), None);
        assert_eq!(number_after("hp", "hp"), None);
        assert_eq!(number_after("hp: 99999999999999999999", "hp"), None);
    }
}
