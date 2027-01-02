//! Dates and links that cannot all be true.

mod common;
use common::*;
use world_builder_core::*;

struct Sample {
    s: Setup,
    world: Id,
}

fn sample() -> Sample {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    Sample { s, world }
}

fn day(year: i64, month: u16, day: u16) -> Date {
    let known = |n| (n > 0).then_some(n);
    Date {
        year,
        month: known(month),
        day: known(day),
    }
}

fn year(y: i64) -> Date {
    day(y, 0, 0)
}

fn at(from: Date) -> When {
    When {
        from: Some(from),
        certainty: Certainty::Exact,
        ..When::default()
    }
}

impl Sample {
    fn page(&mut self, name: &str, template: &str) -> Id {
        let mut body = record(&self.world, name);
        if let Body::Record { template: of, .. } = &mut body {
            *of = Some(template_id(&self.world, template));
        }
        self.s.pc.add(body).unwrap()
    }

    fn person(&mut self, name: &str) -> Id {
        self.page(name, "character")
    }

    fn write(&mut self, record: &str, title: &str, content: Content) -> Id {
        self.s.pc.add(new_section(record, title, content)).unwrap()
    }

    /// Born and died in these years, 0 for what is not known.
    fn living(&mut self, name: &str, born: i64, died: i64) -> Id {
        let id = self.person(name);
        for (title, y) in [("Born", born), ("Died", died)] {
            if y != 0 {
                self.write(&id, title, Content::Date(at(year(y))));
            }
        }
        id
    }

    fn event(&mut self, name: &str, when: When) -> Id {
        let record = self.s.pc.add_record(&self.world, name).unwrap();
        self.s
            .pc
            .add(Body::Event {
                record: record.clone(),
                when,
                progress: Progress::Happened,
                truth: Truth::True,
                visibility: Visibility::Private,
                home: Home::World,
                source: None,
            })
            .unwrap();
        record
    }

    fn link(&mut self, from: &str, key: &str, to: &str) -> Id {
        let relation = relation_id(&self.world, key);
        let world = self.world.clone();
        let scope = Scope::World(&world);
        self.s.pc.connect(scope, from, &relation, to).unwrap()
    }

    fn change(&mut self, id: &str, how: impl FnOnce(&mut Body)) {
        let mut body = self.s.pc.get(id).unwrap().body;
        how(&mut body);
        self.s.pc.put(id, &body).unwrap();
    }

    fn compared(&self) -> Compared {
        let view = self.s.pc.view(Scope::World(&self.world), Viewer::Owner);
        view.unwrap().contradictions().unwrap()
    }

    /// As "what: about, other, …".
    fn found(&self) -> Vec<String> {
        let found = self.compared().found.into_iter();
        found
            .map(|c| {
                let names = [c.about].into_iter().chain(c.others).map(|n| n.name);
                let names: Vec<_> = names.collect();
                format!("{:?}: {}", c.clash, names.join(", "))
            })
            .collect()
    }
}

#[test]
fn nobody_takes_part_in_an_event_before_birth_or_after_death() {
    let mut x = sample();
    let ada = x.living("Ada", 200, 250);
    let siege = x.event("Siege", at(year(254)));
    let feast = x.event("Feast", at(year(250)));
    let flood = x.event("Flood", at(year(190)));
    for event in [&siege, &feast, &flood] {
        x.link(&ada, "took_part_in", event);
    }
    let found = [
        "EventAfterEnd: Ada, Siege",
        "EventBeforeBeginning: Ada, Flood",
    ];
    assert_eq!(x.found(), found);
    let first = &x.compared().found[0];
    assert_eq!(first.dates[0].from, Some(year(254)));
    assert_eq!(first.dates[1].from, Some(year(250)));
    assert_eq!(first.lives, [true, false]);

    // An event that was cancelled, or is only a rumor, was not.
    for (event, how) in [
        (&siege, (Progress::Cancelled, Truth::True)),
        (&flood, (Progress::Happened, Truth::Rumor)),
    ] {
        let id = x.s.pc.children("event", event).unwrap()[0].id.clone();
        x.change(&id, |body| {
            if let Body::Event {
                progress, truth, ..
            } = body
            {
                (*progress, *truth) = how;
            }
        });
    }
    assert!(x.found().is_empty());
}

#[test]
fn what_is_known_only_in_part_contradicts_nothing() {
    let mut x = sample();
    let ada = x.person("Ada");
    let died = x.write(&ada, "Died", Content::Date(at(day(250, 4, 0))));
    let same_month = x.event("Parade", at(day(250, 4, 20)));
    let same_year = x.event("Harvest", at(year(250)));
    let later = x.event("Siege", at(day(250, 5, 1)));
    for event in [&same_month, &same_year, &later] {
        x.link(&ada, "took_part_in", event);
    }
    assert_eq!(x.found(), ["EventAfterEnd: Ada, Siege"]);

    // "About 250" can be 252 too, but hardly 260.
    x.change(&died, |body| {
        if let Body::Section {
            content: Content::Date(when),
            ..
        } = body
        {
            when.certainty = Certainty::Estimated;
        }
    });
    assert!(x.found().is_empty());
    let long_after = x.event("Crowning", at(year(260)));
    x.link(&ada, "took_part_in", &long_after);
    assert_eq!(x.found(), ["EventAfterEnd: Ada, Crowning"]);

    // A death that is only rumored is none.
    x.change(&died, |body| {
        if let Body::Section { truth, .. } = body {
            *truth = Truth::Rumor;
        }
    });
    assert!(x.found().is_empty());
}

#[test]
fn an_event_that_goes_on_is_compared_with_all_of_its_time() {
    let mut x = sample();
    let ada = x.living("Ada", 200, 250);
    let bela = x.living("Bela", 256, 0);
    let war = When {
        to: Some(year(255)),
        ..at(year(245))
    };
    let war = x.event("War", war);
    x.link(&ada, "took_part_in", &war);
    x.link(&bela, "took_part_in", &war);
    assert_eq!(x.found(), ["EventBeforeBeginning: Bela, War"]);
    let battle = x.event("Battle", at(year(255)));
    let truce = x.event("Truce", at(year(256)));
    x.link(&battle, "part_of", &war);
    x.link(&truce, "part_of", &war);
    let found = [
        "EventBeforeBeginning: Bela, War",
        "OutsideOfWhole: Truce, War",
    ];
    assert_eq!(x.found(), found);
}

#[test]
fn parents_are_older_than_their_children() {
    let mut x = sample();
    let ada = x.living("Ada", 200, 230);
    for (name, born) in [("Bela", 190), ("Cem", 208), ("Derin", 225), ("Elif", 240)] {
        let child = x.living(name, born, 0);
        x.link(&ada, "parent_of", &child);
    }
    let found = [
        "ParentIsYounger: Ada, Bela",
        "ParentIsTooYoung: Ada, Cem",
        "ParentWasGone: Ada, Elif",
    ];
    assert_eq!(x.found(), found);
    assert_eq!(x.compared().found[1].years, [8]);

    // A child can be born some months after its father died.
    let fikret = x.living("Fikret", 231, 0);
    x.link(&ada, "parent_of", &fikret);
    assert_eq!(x.found().len(), 3);

    // Ages in the texts say it too, where there are no dates.
    let old = x.person("Gül");
    let young = x.person("Hakan");
    x.write(&old, "Profile", Content::Text("Age: 30\nA smith.".into()));
    x.write(
        &young,
        "Profile",
        Content::Text("Elf | Age: 28 | Guard".into()),
    );
    x.link(&old, "parent_of", &young);
    assert!(x.found().contains(&"AgesOfParent: Gül, Hakan".into()));
}

#[test]
fn a_record_must_agree_with_itself() {
    let mut x = sample();
    x.living("Ada", 250, 200);
    let bela = x.living("Bela", 200, 0);
    x.write(&bela, "Date of birth", Content::Text("212".into()));
    let cem = x.living("Cem", 200, 240);
    let status = x.write(&cem, "Status", Content::Text("Alive".into()));
    let derin = x.person("Derin");
    x.write(&derin, "Profile", Content::Text("Age: 25".into()));
    x.write(&derin, "Notes", Content::Text("- Age 31, quiet".into()));
    let found = [
        "EndsFirst: Ada",
        "TwoBeginnings: Bela",
        "AliveAfterEnd: Cem",
        "TwoAges: Derin",
    ];
    assert_eq!(x.found(), found);

    // Cem dies only after the day the story has come to.
    let today = Today {
        date: day(230, 1, 1),
        hour: None,
    };
    x.s.pc.set_today(&x.world, Some(today)).unwrap();
    assert!(!x.found().contains(&"AliveAfterEnd: Cem".into()));
    x.s.pc.delete(&status).unwrap();
    let elif = x.living("Elif", 200, 0);
    let age = x.write(&elif, "Age", Content::Number("29".into()));
    assert!(!x.found().contains(&"AgeAndBirth: Elif".into()));
    x.change(&age, |body| {
        if let Body::Section { content, .. } = body {
            *content = Content::Number("60".into());
        }
    });
    assert!(x.found().contains(&"AgeAndBirth: Elif".into()));
}

#[test]
fn places_and_organizations_are_there_when_something_is_linked_to_them() {
    let mut x = sample();
    let town = x.page("Harbor", "settlement");
    x.write(&town, "Founded", Content::Date(at(year(220))));
    x.write(&town, "Destroyed", Content::Date(at(year(260))));
    let early = x.event("Early fair", at(year(210)));
    let late = x.event("Late fair", at(year(270)));
    let fair = x.event("Fair", at(year(240)));
    for event in [&early, &late, &fair] {
        x.link(event, "happened_in", &town);
    }
    let ada = x.living("Ada", 200, 215);
    x.link(&ada, "born_in", &town);
    x.link(&ada, "lives_in", &town);
    let found = [
        "BornBeforePlace: Ada, Harbor",
        "NeverTogether: Ada, Harbor",
        "PlaceWasNotThere: Early fair, Harbor",
        "PlaceWasGone: Late fair, Harbor",
    ];
    let mut expected = found.map(String::from).to_vec();
    let mut all = x.found();
    expected.sort();
    all.sort();
    assert_eq!(all, expected);
    let guild = x.page("Guild", "organization");
    x.write(&guild, "Founded", Content::Date(at(year(190))));
    x.link(&ada, "created", &guild);
    assert!(x.found().contains(&"MadeBeforeMaker: Ada, Guild".into()));
}

#[test]
fn links_last_no_longer_than_those_they_join() {
    let mut x = sample();
    let ada = x.living("Ada", 200, 250);
    let guild = x.page("Guild", "organization");
    let link = x.link(&ada, "leads", &guild);
    // She died, and nobody said that she stopped.
    assert_eq!(x.found(), ["StillLeads: Ada, Guild"]);
    let during = |from: i64, to: i64| Period {
        from: Some(year(from)),
        to: Some(year(to)),
        note: String::new(),
    };
    for (time, expected) in [
        (during(220, 250), vec![]),
        (during(190, 240), vec!["LinkBeforeBeginning: Ada, Guild"]),
        (during(220, 260), vec!["LinkAfterEnd: Ada, Guild"]),
    ] {
        x.change(&link, |body| {
            if let Body::Link { period, .. } = body {
                *period = time;
            }
        });
        assert_eq!(x.found(), expected);
    }
    // What only somebody says is no contradiction.
    x.change(&link, |body| {
        if let Body::Link { truth, .. } = body {
            *truth = Truth::False;
        }
    });
    assert!(x.found().is_empty());

    // The status is enough.
    let bela = x.person("Bela");
    x.write(&bela, "Status", Content::Text("Dead".into()));
    x.link(&bela, "governs", &guild);
    assert_eq!(x.found(), ["StillLeads: Bela, Guild"]);
}

#[test]
fn nobody_is_their_own_ancestor_and_no_place_lies_in_itself() {
    let mut x = sample();
    let people: Vec<Id> = ["Ada", "Bela", "Cem", "Derin"]
        .iter()
        .map(|n| x.person(n))
        .collect();
    for (a, b) in [(0, 1), (1, 2), (2, 0), (0, 3), (3, 2)] {
        x.link(&people[a], "parent_of", &people[b]);
    }
    let circles = x.found();
    assert!(circles.iter().all(|c| c.starts_with("CircleOfParents")));
    assert!(!circles.is_empty());
    let mut x = sample();
    let (a, b) = (x.page("Keep", "settlement"), x.page("Vale", "settlement"));
    let c = x.page("Well", "settlement");
    x.link(&a, "located_in", &b);
    x.link(&b, "part_of", &a);
    x.link(&c, "located_in", &a);
    let found = x.found();
    assert_eq!(found.len(), 1);
    assert!(found[0].starts_with("CircleOfPlaces"));
}

#[test]
fn a_campaign_has_its_own_contradictions_and_players_see_none() {
    let mut x = sample();
    let ada = x.living("Ada", 200, 0);
    let siege = x.event("Siege", at(year(254)));
    x.link(&ada, "took_part_in", &siege);
    let mode = CampaignMode::KeepDifferences;
    let campaign = x.s.pc.create_campaign(&x.world, "Embers", mode).unwrap();
    let here = Scope::Campaign(&campaign);
    let died = new_section(&ada, "Died", Content::Date(at(year(240))));
    x.s.pc.create(here, died, true).unwrap();
    let count = |scope, viewer| {
        let view = x.s.pc.view(scope, viewer).unwrap();
        view.contradictions().unwrap().found.len()
    };
    assert_eq!(count(here, Viewer::Owner), 1);
    assert_eq!(count(here, Viewer::Player), 0);
    let world = x.world.clone();
    assert_eq!(count(Scope::World(&world), Viewer::Owner), 0);
}

#[test]
fn an_older_world_gets_the_fields_for_dates_once() {
    let mut x = sample();
    assert!(x.compared().without_fields.is_empty());
    let character = template_id(&x.world, "character");
    let names = |s: &Store| -> Vec<String> {
        let fields = s.children("field", &character).unwrap().into_iter();
        fields
            .filter_map(|f| match f.body {
                Body::Field { name, .. } => Some(name),
                _ => None,
            })
            .collect()
    };
    let all = names(&x.s.pc).len();
    let field = |s: &Store, wanted: &str| {
        let fields = s.children("field", &character).unwrap();
        let mut ids = fields
            .iter()
            .filter(|f| matches!(&f.body, Body::Field { name, .. } if name == wanted));
        ids.next().unwrap().id.clone()
    };
    // The user does not want this one, so it is not offered again.
    let died = field(&x.s.pc, "Died");
    x.s.pc.delete(&died).unwrap();
    assert!(x.compared().without_fields.is_empty());
    let world = x.world.clone();
    x.s.pc.add_date_fields(&world).unwrap();
    assert_eq!(names(&x.s.pc).len(), all - 1);
}

#[test]
fn a_world_from_before_these_fields_can_get_them() {
    let mut setup = setup();
    let s = &mut setup.pc;
    let world = s
        .add(Body::World {
            name: "Older".into(),
        })
        .unwrap();
    for key in ["character", "settlement", "organization"] {
        let template = Body::Template {
            world: world.clone(),
            name: key.into(),
            key: Some(key.into()),
            position: 0,
        };
        s.put(&template_id(&world, key), &template).unwrap();
    }
    // The user has an own field for one of them already.
    let birth = Body::Field {
        template: template_id(&world, "character"),
        name: "Doğum tarihi".into(),
        key: None,
        expects: FieldKind::Date,
        position: 0,
    };
    s.add(birth).unwrap();
    let without = |s: &Store| {
        let view = s.view(Scope::World(&world), Viewer::Owner).unwrap();
        view.contradictions().unwrap().without_fields
    };
    assert_eq!(without(s).len(), 3);
    let before = s.content().unwrap();
    s.add_date_fields(&world).unwrap();
    assert!(without(s).is_empty());
    // Nothing that was there is another one now.
    let after = s.content().unwrap();
    assert!(before.iter().all(|item| after.contains(item)));
    // Died, and two dates for each of the others.
    assert_eq!(after.len() - before.len(), 5);
    s.add_date_fields(&world).unwrap();
    assert_eq!(s.content().unwrap().len(), after.len());
}

#[test]
fn nobody_is_reminded_of_a_death_that_did_not_happen() {
    let mut x = sample();
    x.person("Ada");
    let view = x.s.pc.view(Scope::World(&x.world), Viewer::Owner).unwrap();
    let gaps: Vec<String> = view.gaps().unwrap().into_iter().map(|g| g.what).collect();
    assert!(gaps.contains(&"Born".into()));
    assert!(!gaps.contains(&"Died".into()));
}

#[test]
fn links_can_contradict_each_other_without_any_date() {
    let mut x = sample();
    let [ada, bo, cem, dora] =
        ["Ada Reed", "Bo Marsh", "Cem Hill", "Dora Reed"].map(|n| x.person(n));
    let mill = x.page("Mill Town", "settlement");
    let hill = x.page("Hill Town", "settlement");
    let coast = x.page("The Coast", "settlement");
    x.link(&ada, "governs", &mill);
    // Of one family, they can rule together.
    x.link(&dora, "governs", &mill);
    assert!(x.found().is_empty());
    let rules = x.link(&bo, "governs", &mill);
    assert_eq!(
        sorted(&x.found()[0]),
        "TwoRulers: Mill Town, Ada Reed, Bo Marsh, Dora Reed"
    );
    // One came after the other.
    x.change(&rules, |b| {
        if let Body::Link { period, .. } = b {
            period.to = Some(year(240));
        }
    });
    for link in x.s.pc.all("link").unwrap() {
        if link.id != rules {
            x.change(&link.id, |b| {
                if let Body::Link { period, .. } = b {
                    period.from = Some(year(240));
                }
            });
        }
    }
    assert!(x.found().is_empty());

    x.link(&ada, "friend_of", &cem);
    let enemy = x.link(&cem, "enemy_of", &ada);
    assert_eq!(x.found().len(), 1);
    assert!(x.found()[0].starts_with("FriendAndEnemy"));
    x.s.pc.delete(&enemy).unwrap();

    x.link(&cem, "born_in", &hill);
    x.link(&cem, "born_in", &coast);
    assert!(x.found()[0].starts_with("TwoBirthplaces: Cem Hill"));
    // A town on the coast is no second place.
    x.link(&hill, "located_in", &coast);
    assert!(x.found().is_empty());

    x.link(&ada, "parent_of", &cem);
    x.link(&bo, "parent_of", &cem);
    assert!(x.found().is_empty());
    x.link(&dora, "parent_of", &cem);
    assert!(x.found()[0].starts_with("ThreeParents: Cem Hill"));
}

/// The others stand in the order of their identities, which are made by chance.
fn sorted(line: &str) -> String {
    let (what, names) = line.split_once(": ").unwrap();
    let (about, others) = names.split_once(", ").unwrap();
    let mut others: Vec<_> = others.split(", ").collect();
    others.sort();
    format!("{what}: {about}, {}", others.join(", "))
}
