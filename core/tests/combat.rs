//! Fights of a campaign: who takes part, their order, and turns.

mod common;
use common::*;
use world_builder_core::*;

struct Table {
    s: Setup,
    world: Id,
    campaign: Id,
    combat: Id,
}

fn table() -> Table {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let mode = CampaignMode::KeepDifferences;
    let campaign = s.pc.create_campaign(&world, "The Salt Road", mode).unwrap();
    let combat = s.pc.add_combat(&campaign, " At the ferry ").unwrap();
    Table {
        s,
        world,
        campaign,
        combat,
    }
}

impl Table {
    fn now(&self) -> Combat {
        see(&self.s.pc, &self.campaign, &self.combat)
    }
    fn player(&mut self, name: &str, text: &str) -> Id {
        let scope = Scope::Campaign(&self.campaign);
        let id = self
            .s
            .pc
            .create(scope, record(&self.world, name), true)
            .unwrap();
        let section = new_section(&id, "", Content::Text(text.into()));
        self.s.pc.create(scope, section, true).unwrap();
        let category = category_id(&self.campaign, "player_characters");
        self.s.pc.set_category(&id, &category, true).unwrap();
        id
    }
    fn enemies(&mut self, count: usize) -> Vec<Id> {
        self.s
            .pc
            .add_enemies(&self.campaign, &self.combat, count)
            .unwrap()
    }
    fn change(&mut self, fighter: &str, change: FighterChange) {
        self.s
            .pc
            .change_fighter(&self.campaign, fighter, change)
            .unwrap();
    }
    fn next(&mut self) -> String {
        self.s.pc.next_turn(&self.campaign, &self.combat).unwrap();
        self.turn()
    }
    fn back(&mut self) -> String {
        self.s
            .pc
            .previous_turn(&self.campaign, &self.combat)
            .unwrap();
        self.turn()
    }
    fn turn(&self) -> String {
        let now = self.now();
        let name = now
            .fighters
            .iter()
            .find(|f| Some(&f.id) == now.turn.as_ref());
        format!("{} {}", now.round, name.map(name_of).unwrap_or_default())
    }
    /// Every fighter as `initiative name AC hp/max+temporary`.
    fn list(&self) -> Vec<String> {
        lines(&self.now())
    }
    fn conditions(&self, of: &str) -> Vec<(String, i64, Option<u8>)> {
        let fighters = self.now().fighters;
        let body = fighters.into_iter().find(|f| f.id == of).unwrap().body;
        let Body::Fighter { conditions, .. } = body else {
            unreachable!()
        };
        let parts = conditions.into_iter().map(|c| (c.name, c.round, c.level));
        parts.collect()
    }
}

fn see(store: &Store, campaign: &str, combat: &str) -> Combat {
    let view = store.view(Scope::Campaign(campaign), Viewer::Owner);
    view.unwrap().combat(combat).unwrap()
}

fn name_of(fighter: &Shown) -> String {
    match &fighter.body {
        Body::Fighter { name, .. } => name.clone(),
        _ => unreachable!(),
    }
}

fn lines(combat: &Combat) -> Vec<String> {
    let line = |f: &Shown| {
        let Body::Fighter {
            name,
            initiative,
            armor,
            hp,
            max_hp,
            temp_hp,
            ..
        } = &f.body
        else {
            unreachable!()
        };
        let n = |n: &Option<i64>| n.map_or("-".into(), |n| n.to_string());
        let parts = [n(initiative), name.clone(), n(armor)].join(" ");
        format!("{parts} {}/{}+{temp_hp}", n(hp), n(max_hp))
    };
    combat.fighters.iter().map(line).collect()
}

use FighterChange::*;

#[test]
fn a_fight_is_put_together_as_at_the_table() {
    let mut t = table();
    let wren = t.player("Wren", "**AC:** 21\n\nMax HP: 120");
    let tarin = t.player("Tarin", "A smith's son.");
    let ağa = t.player("Çelik", "AC 17, HP 74/103");
    let view = t.s.pc.view(Scope::Campaign(&t.campaign), Viewer::Owner);
    let players = view.unwrap().player_characters().unwrap();
    let names: Vec<_> = players.iter().map(|p| p.name.as_str()).collect();
    assert_eq!(names, ["Çelik", "Tarin", "Wren"], "by name");
    let ids: Vec<_> = players.into_iter().map(|p| p.id).collect();
    assert_eq!(ids, [ağa.clone(), tarin, wren.clone()]);

    let (campaign, combat) = (t.campaign.clone(), t.combat.clone());
    t.s.pc
        .add_players(&campaign, &combat, std::slice::from_ref(&wren))
        .unwrap();
    // Everybody else comes too, and nobody twice.
    t.s.pc.add_players(&campaign, &combat, &ids).unwrap();
    assert_eq!(
        t.list(),
        [
            "- Wren 21 120/120+0",
            "- Çelik 17 103/103+0",
            "- Tarin - -/-+0"
        ]
    );

    let monsters = t.enemies(3);
    t.change(&monsters[1], Name("Monster1".into()));
    t.change(&monsters[0], Initiative(Some(20)));
    t.change(&monsters[0], Armor(Some(16)));
    t.change(&monsters[2], MaxHp(Some(50)));
    let ids: Vec<_> = t.now().fighters.into_iter().map(|f| f.id).collect();
    t.change(&ids[3], Initiative(Some(21)));
    let other = t.enemies(1).remove(0);
    t.change(&other, Name("Monster2".into()));
    t.change(&other, Initiative(Some(14)));
    assert_eq!(
        t.list()[..5],
        [
            "21 Wren 21 120/120+0",
            "20 Monster1.1 16 50/50+0",
            "20 Monster1.2 16 50/50+0",
            "20 Monster1.3 16 50/50+0",
            "14 Monster2 - -/-+0"
        ]
    );
    // What is written later is only for one of them.
    t.change(&monsters[1], Armor(Some(18)));
    t.change(&monsters[1], Name("The Captain".into()));
    t.change(&monsters[1], Initiative(Some(3)));
    assert_eq!(t.list()[1], "20 Monster1.1 16 50/50+0");
    assert_eq!(t.list()[2], "20 Monster1.3 16 50/50+0");
    assert_eq!(t.list()[4], "3 The Captain 18 50/50+0");

    // More of the same kind go on counting.
    let more = t.enemies(2);
    t.change(&more[0], Name("Monster1".into()));
    let names: Vec<_> = t.now().fighters.iter().map(name_of).collect();
    assert_eq!(names[names.len() - 2..], ["Monster1.4", "Monster1.5"]);
    let zombies = t.enemies(2);
    t.change(&zombies[0], Name("Zombie".into()));
    assert_eq!(name_of(t.now().fighters.last().unwrap()), "Zombie 2");
}

#[test]
fn the_user_can_put_them_in_any_order() {
    let mut t = table();
    let ids = t.enemies(1);
    let [b, c] = [t.enemies(1).remove(0), t.enemies(1).remove(0)];
    for (id, name, initiative) in [(&ids[0], "A", 10), (&b, "B", 15), (&c, "C", 10)] {
        t.change(id, Name(name.into()));
        t.change(id, Initiative(Some(initiative)));
    }
    let order = |t: &Table| -> String { t.now().fighters.iter().map(name_of).collect() };
    assert_eq!(order(&t), "BAC", "the later one of two equal ones is after");
    let campaign = t.campaign.clone();
    let scope = Scope::Campaign(&campaign);
    t.s.pc.arrange(scope, &c, None).unwrap();
    assert_eq!(order(&t), "CBA");
    // Writing the same number again does not undo that.
    t.change(&c, Initiative(Some(10)));
    t.change(&b, Hp(Some(5)));
    assert_eq!(order(&t), "CBA");
    // A lair acts after everybody else with its number, whoever comes first.
    let combat = t.combat.clone();
    let lair = t.s.pc.add_lair(&campaign, &combat, "Lair Action").unwrap();
    t.change(&c, Initiative(Some(20)));
    let names: Vec<_> = t.now().fighters.iter().map(name_of).collect();
    assert_eq!(names, ["C", "Lair Action", "B", "A"]);
    assert!(t.s.pc.change_fighter(&campaign, &lair, Hurt(1)).is_err());
}

#[test]
fn hit_points_go_down_and_up() {
    let mut t = table();
    let id = t.enemies(1).remove(0);
    let campaign = t.campaign.clone();
    assert!(t.s.pc.change_fighter(&campaign, &id, Hurt(1)).is_err());
    t.change(&id, Name("Watcher".into()));
    t.change(&id, Hp(Some(238)));
    let hp = |t: &Table| t.list()[0].rsplit(' ').next().unwrap().to_string();
    assert_eq!(hp(&t), "238/238+0");
    t.change(&id, MaxHp(Some(240)));
    assert_eq!(hp(&t), "240/240+0", "before the fight it is still unhurt");
    t.change(&id, TempHp(13));
    t.next();
    t.change(&id, Hurt(10));
    assert_eq!(hp(&t), "240/240+3");
    t.change(&id, Hurt(10));
    assert_eq!(hp(&t), "233/240+0");
    t.change(&id, Heal(100));
    assert_eq!(hp(&t), "240/240+0");
    t.change(&id, MaxHp(Some(200)));
    assert_eq!(hp(&t), "200/200+0");
    t.change(&id, MaxHp(Some(250)));
    assert_eq!(
        hp(&t),
        "200/250+0",
        "during the fight it is not healed by that"
    );
    t.change(&id, Hp(Some(999)));
    assert_eq!(hp(&t), "250/250+0");
    t.change(&id, Hurt(9999));
    assert_eq!(hp(&t), "0/250+0");
    for wrong in [Hurt(-5), Heal(i64::MAX), Hp(Some(-1)), TempHp(-1)] {
        assert!(t.s.pc.change_fighter(&campaign, &id, wrong).is_err());
    }
    assert_eq!(hp(&t), "0/250+0");
}

#[test]
fn turns_go_down_the_list_and_count_rounds() {
    let mut t = table();
    let hero = t.player("Hero", "HP 10");
    let (campaign, combat) = (t.campaign.clone(), t.combat.clone());
    t.next();
    assert_eq!(t.turn(), "0 ", "nobody is there");
    t.s.pc.add_players(&campaign, &combat, &[hero]).unwrap();
    let hero = t.now().fighters[0].id.clone();
    let wolf = t.enemies(1).remove(0);
    let bear = t.enemies(1).remove(0);
    for (id, name, initiative) in [(&hero, "Hero", 20), (&wolf, "Wolf", 15), (&bear, "Bear", 5)] {
        t.change(id, Name(name.into()));
        t.change(id, Initiative(Some(initiative)));
        t.change(id, MaxHp(Some(10)));
    }
    assert_eq!(t.back(), "0 ");
    let turns = [t.next(), t.next(), t.next(), t.next()];
    assert_eq!(turns, ["1 Hero", "1 Wolf", "1 Bear", "2 Hero"]);
    assert_eq!([t.back(), t.next()], ["1 Bear", "2 Hero"]);

    // A fallen enemy is passed over, a player is not.
    t.change(&wolf, Hurt(10));
    t.change(&hero, Hurt(10));
    assert_eq!([t.next(), t.next()], ["2 Bear", "3 Hero"]);
    assert_eq!(t.back(), "2 Bear");
    // Who acts goes out, and the next one has the turn.
    t.s.pc.remove_fighter(&campaign, &bear).unwrap();
    assert_eq!(t.turn(), "3 Hero");
    t.s.pc.restore_from_trash(&bear).unwrap();
    assert_eq!(t.next(), "3 Bear");
    // The other computer deleted it without knowing whose turn it was.
    t.s.pc.delete(&bear).unwrap();
    assert_eq!(t.next(), "3 Hero");

    let back: Vec<_> = (0..4).map(|_| t.back()).collect();
    assert_eq!(back, ["2 Hero", "1 Hero", "0 ", "0 "]);
    t.next();
    t.s.pc.delete(&hero).unwrap();
    let before = t.now();
    t.next();
    assert_eq!(t.now(), before, "only a fallen enemy is left");
}

#[test]
fn a_condition_remembers_the_round_it_began_in() {
    let mut t = table();
    let id = t.enemies(1).remove(0);
    t.change(&id, AddCondition("Prone".into()));
    (0..3).for_each(|_| drop(t.next()));
    t.change(&id, AddCondition("Stunned".into()));
    t.change(&id, AddCondition("Exhaustion".into()));
    t.change(&id, Level("Exhaustion".into(), 2));
    t.next();
    t.change(&id, AddCondition(" stunned ".into()));
    t.change(&id, Level("Exhaustion".into(), 3));
    let there = |name: &str, round, level| (name.to_string(), round, level);
    assert_eq!(
        t.conditions(&id),
        [
            there("Prone", 0, None),
            there("Stunned", 3, None),
            there("Exhaustion", 3, Some(3))
        ]
    );
    t.change(&id, RemoveCondition("Stunned".into()));
    t.change(&id, AddCondition("Stunned".into()));
    t.change(&id, Level("Exhaustion".into(), 0));
    assert_eq!(
        t.conditions(&id),
        [there("Prone", 0, None), there("Stunned", 4, None)]
    );
    let campaign = t.campaign.clone();
    let empty = AddCondition("  ".into());
    assert!(t.s.pc.change_fighter(&campaign, &id, empty).is_err());

    t.change(&id, Hp(Some(20)));
    t.change(&id, Hurt(5));
    let combat = t.combat.clone();
    t.s.pc.start_over(&campaign, &combat).unwrap();
    assert!(t.conditions(&id).is_empty());
    assert_eq!(t.list(), ["-  - 20/20+0"]);
    assert_eq!(t.turn(), "0 ");
}

#[test]
fn a_fight_stays_in_its_campaign_and_reaches_the_other_computer() {
    let mut t = table();
    let (campaign, combat, world) = (t.campaign.clone(), t.combat.clone(), t.world.clone());
    let hero = t.player("Hero", "HP 10");
    t.s.pc
        .add_players(&campaign, &combat, std::slice::from_ref(&hero))
        .unwrap();
    let enemy = t.enemies(1).remove(0);
    t.change(&enemy, Name("Wolf".into()));
    t.next();
    let pc = &mut t.s.pc;
    let mode = CampaignMode::KeepDifferences;
    let other = pc.create_campaign(&world, "Another", mode).unwrap();
    for (scope, viewer) in [
        (Scope::World(&world), Viewer::Owner),
        (Scope::Campaign(&other), Viewer::Owner),
        (Scope::Campaign(&campaign), Viewer::Player),
    ] {
        let view = pc.view(scope, viewer).unwrap();
        assert!(view.combats().unwrap().is_empty());
        assert!(view.item(&combat).unwrap().is_none());
        assert!(view.item(&enemy).unwrap().is_none());
    }
    assert!(pc.add_enemies(&other, &combat, 1).is_err());
    assert!(pc.next_turn(&other, &combat).is_err());
    assert!(pc.change_fighter(&other, &enemy, Hurt(1)).is_err());
    assert!(pc.add_combat(&campaign, "  ").is_err());
    let kinds: Vec<_> = pc.proposals(&campaign).unwrap();
    assert!(kinds.iter().all(|p| p.item != combat && p.item != enemy));
    // A character that is gone leaves the fight as it was.
    pc.delete(&hero).unwrap();
    assert_eq!(see(pc, &campaign, &combat).fighters.len(), 2);
    pc.restore_from_trash(&hero).unwrap();

    done(pc.sync(&t.s.cloud));
    done(t.s.mac.sync(&t.s.cloud));
    assert_eq!(see(&t.s.mac, &campaign, &combat), t.now());
    // With the fight everybody in it goes to the trash and comes back.
    let before = t.now();
    let scope = Scope::Campaign(&campaign);
    t.s.pc.remove(scope, &combat).unwrap();
    let view = t.s.pc.view(scope, Viewer::Owner).unwrap();
    assert!(view.combats().unwrap().is_empty());
    assert!(view.item(&enemy).unwrap().is_none());
    t.s.pc.restore_from_trash(&combat).unwrap();
    t.s.pc.rename_combat(&campaign, &combat, "Later").unwrap();
    assert_eq!(t.now().fighters.len(), before.fighters.len());
    assert_eq!(t.now().turn, before.turn);
    assert_eq!(t.now().name, "Later");

    let to = t.s.dir.path().join("export");
    t.s.pc.export(&to).unwrap();
    let folder = to.join("text/Sample World/Campaigns/The Salt Road");
    let index = std::fs::read_to_string(folder.join("index.md")).unwrap();
    assert!(index.contains("## Combat: Later"), "{index}");
    assert!(index.contains("|  | Hero |  | 10/10 | 0 |  |"), "{index}");
}

#[test]
fn an_older_campaign_can_have_its_own_list_of_players() {
    let mut t = table();
    let (campaign, combat) = (t.campaign.clone(), t.combat.clone());
    let scope = Scope::Campaign(&campaign);
    let usual = category_id(&campaign, "player_characters");
    t.player("Hero", "");
    t.s.pc.delete(&usual).unwrap();
    let players = |t: &Table| {
        let view = t.s.pc.view(scope, Viewer::Owner).unwrap();
        view.player_characters().unwrap().len()
    };
    assert_eq!(players(&t), 0);
    let own = t.s.pc.add_category(scope, None, "Player characters");
    let hero = t.s.pc.create(scope, record(&t.world, "New"), true).unwrap();
    t.s.pc.set_category(&hero, &own.unwrap(), true).unwrap();
    assert_eq!(players(&t), 1);
    // Anybody else of the campaign can take part too.
    let world = t.world.clone();
    let friend = t.s.pc.add_record(&world, "A friend").unwrap();
    t.s.pc.add_players(&campaign, &combat, &[friend]).unwrap();
    assert_eq!(t.list(), ["- A friend - -/-+0"]);
}

fn creature(world: &str, name: &str, hp: i64) -> Body {
    Body::Creature {
        world: world.into(),
        name: name.into(),
        about: "Large Ooze".into(),
        armor: Some(13),
        hp: Some(hp),
        initiative: Some(-2),
        challenge: "1/4".into(),
        text: "Actions\nSlap. It hits.".into(),
    }
}

fn known(creature: &str, name: &str) -> Known {
    Known {
        creature: creature.into(),
        name: name.into(),
        armor: Some(12),
        hp: Some(22),
    }
}

fn kinds(combat: &Combat) -> Vec<Option<Id>> {
    let kind = |f: &Shown| match &f.body {
        Body::Fighter { creature, .. } => creature.clone(),
        _ => unreachable!(),
    };
    combat.fighters.iter().map(kind).collect()
}

#[test]
fn known_creatures_come_with_their_numbers() {
    let mut t = table();
    let bog = known("srd:bog-walker", " Bog Walker ");
    let add = |t: &mut Table, known: &Known, count| {
        let pc = &mut t.s.pc;
        pc.add_known(&t.campaign, &t.combat, known, count).unwrap()
    };
    add(&mut t, &bog, 1);
    assert_eq!(t.list(), ["- Bog Walker 12 22/22+0"]);
    // Those who come later are numbered on, one by one or several at once.
    add(&mut t, &bog, 1);
    let more = add(&mut t, &bog, 2);
    add(&mut t, &known("srd:unit-7", "Unit7"), 2);
    assert_eq!(
        t.list(),
        [
            "- Bog Walker 12 22/22+0",
            "- Bog Walker 2 12 22/22+0",
            "- Bog Walker 3 12 22/22+0",
            "- Bog Walker 4 12 22/22+0",
            "- Unit7.1 12 22/22+0",
            "- Unit7.2 12 22/22+0",
        ]
    );
    assert_eq!(
        kinds(&t.now())[..4],
        [(); 4].map(|_| Some(bog.creature.clone()))
    );
    // Those added together roll once, but each is hurt alone.
    t.change(&more[0], Initiative(Some(15)));
    t.change(&more[1], Hurt(5));
    assert_eq!(
        t.list()[..2],
        ["15 Bog Walker 3 12 22/22+0", "15 Bog Walker 4 12 17/22+0"]
    );
    let mut wrong = bog.clone();
    wrong.hp = Some(-1);
    let pc = &mut t.s.pc;
    assert!(pc.add_known(&t.campaign, &t.combat, &wrong, 2).is_err());
    assert_eq!(t.now().fighters.len(), 6, "nothing is added halfway");
}

#[test]
fn an_enemy_that_was_typed_can_become_a_creature() {
    let mut t = table();
    let two = t.enemies(2);
    let other = t.enemies(1).remove(0);
    t.change(&two[0], Name("Slime".into()));
    t.change(&two[0], Creature(Some("own".into())));
    let own = Some("own".to_string());
    assert_eq!(kinds(&t.now()), [own.clone(), own, None]);
    assert_eq!(t.list()[0], "- Slime 1 - -/-+0");
    t.change(&other, Creature(None));
    let lair =
        t.s.pc
            .add_lair(&t.campaign, &t.combat, "Lair Action")
            .unwrap();
    let change = Creature(Some("own".into()));
    assert!(t.s.pc.change_fighter(&t.campaign, &lair, change).is_err());
}

#[test]
fn creatures_of_the_user_belong_to_the_world_and_are_synchronized() {
    let mut t = table();
    let slime = t.s.pc.add(creature(&t.world, "Slime", 30)).unwrap();
    t.s.pc.add(creature(&t.world, "Ash Hound", 9)).unwrap();
    let elsewhere = t.s.pc.create_world("Another World").unwrap();
    t.s.pc.add(creature(&elsewhere, "Moth", 1)).unwrap();
    t.s.pc
        .add_known(&t.campaign, &t.combat, &known(&slime, "Slime"), 1)
        .unwrap();
    let names = |store: &Store, scope| -> Vec<String> {
        let view = store.view(scope, Viewer::Owner).unwrap();
        let found = view.creatures().unwrap().into_iter();
        found
            .map(|c| match c.body {
                Body::Creature { name, .. } => name,
                _ => unreachable!(),
            })
            .collect()
    };
    done(t.s.pc.sync(&t.s.cloud));
    done(t.s.mac.sync(&t.s.cloud));
    for scope in [Scope::World(&t.world), Scope::Campaign(&t.campaign)] {
        assert_eq!(names(&t.s.mac, scope), ["Ash Hound", "Slime"]);
    }
    let players = t.s.pc.view(Scope::Campaign(&t.campaign), Viewer::Player);
    assert!(players.unwrap().creatures().unwrap().is_empty());
    // A fight stays as it is when its creature is thrown away.
    t.s.pc.delete(&slime).unwrap();
    assert_eq!(names(&t.s.pc, Scope::World(&t.world)), ["Ash Hound"]);
    assert_eq!(t.list(), ["- Slime 12 22/22+0"]);
    t.s.pc.restore_from_trash(&slime).unwrap();
    assert_eq!(names(&t.s.pc, Scope::World(&t.world)).len(), 2);
    for wrong in [creature(&t.world, " ", 3), creature(&t.world, "Slime", -3)] {
        assert!(t.s.pc.add(wrong).is_err());
    }
}
