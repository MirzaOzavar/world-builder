//! Dates that the texts tell already, and writing them once the user approved.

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

fn year(year: i64) -> Date {
    Date {
        year,
        month: None,
        day: None,
    }
}

impl Sample {
    fn page(&mut self, name: &str, template: &str, text: &str) -> Id {
        let mut body = record(&self.world, name);
        if let Body::Record { template: of, .. } = &mut body {
            *of = Some(template_id(&self.world, template));
        }
        let id = self.s.pc.add(body).unwrap();
        if !text.is_empty() {
            self.write(&id, "Description", text);
        }
        id
    }

    fn person(&mut self, name: &str, text: &str) -> Id {
        self.page(name, "character", text)
    }

    fn write(&mut self, record: &str, title: &str, text: &str) -> Id {
        let section = new_section(record, title, Content::Text(text.into()));
        self.s.pc.add(section).unwrap()
    }

    fn event(&mut self, name: &str, from: Option<Date>, words: &str) -> Id {
        let record = self.s.pc.add_record(&self.world, name).unwrap();
        let event = Body::Event {
            record: record.clone(),
            when: When {
                from,
                certainty: from.map_or(Certainty::Unknown, |_| Certainty::Exact),
                words: words.into(),
                ..When::default()
            },
            progress: Progress::Happened,
            truth: Truth::True,
            visibility: Visibility::Private,
            home: Home::World,
            source: None,
        };
        self.s.pc.add(event).unwrap();
        record
    }

    fn told_in(&self, place: &str, year: Option<i64>) -> Offers {
        let scope = self.s.pc.scope_of(place).unwrap();
        let view = self.s.pc.view(scope, Viewer::Owner).unwrap();
        view.told(year).unwrap()
    }

    fn told(&self) -> Offers {
        self.told_in(&self.world, Some(260))
    }

    /// As "who: what year".
    fn short(&self) -> Vec<String> {
        let offers = self.told().offers.into_iter();
        offers
            .map(|o| {
                let when = o.when.map(|w| {
                    let to = w.to.map(|to| format!("-{}", to.year));
                    format!(" {}{}", w.from.unwrap().year, to.unwrap_or_default())
                });
                format!(
                    "{}: {:?}{}",
                    o.record.name,
                    o.fact,
                    when.unwrap_or_default()
                )
            })
            .collect()
    }

    fn approve(&mut self, place: &str, offers: &[Offer]) -> usize {
        let approved: Vec<Approved> = offers
            .iter()
            .map(|o| Approved {
                record: o.record.id.clone(),
                fact: o.fact,
                when: o.when.clone(),
            })
            .collect();
        let scope = self.s.pc.scope_of(place).unwrap();
        self.s.pc.write_told(scope, &approved).unwrap()
    }
}

#[test]
fn ages_and_dates_in_texts_are_offered_with_their_words() {
    let mut x = sample();
    x.person("Ada", "Age: 25\n\nA miller.");
    x.person("Bo", "Late 40s, always tired.");
    x.person(
        "Cem",
        "**Born:** 12 in a barn. Cem was born in 201 on a farm.",
    );
    x.person("Dora", "Male, 60.\n\nShe died in 250, far away.");
    x.page(
        "Mill Town",
        "settlement",
        "It was founded in 120 by fishers. Age: 30",
    );
    // Who has no template is a person if the page says an age.
    let eve = x.s.pc.add_record(&x.world, "Eve").unwrap();
    x.write(&eve, "", "30 years old");
    assert_eq!(
        x.short(),
        [
            "Ada: Begins 235",
            "Bo: Begins 211-213",
            "Cem: Begins 201",
            "Dora: Ends 250",
            "Eve: Begins 230",
            "Mill Town: Begins 120",
        ]
    );
    let first = x.told().offers.remove(0);
    assert_eq!(first.passage, "Age: 25");
    assert_eq!(first.ages, Some([25, 25]));
    assert_eq!(first.when.unwrap().certainty, Certainty::Estimated);
}

#[test]
fn nothing_is_offered_that_is_doubtful_or_known() {
    let mut x = sample();
    // Two ages, of which one must be wrong.
    let ada = x.person("Ada", "Age: 25");
    x.write(&ada, "Older notes", "Age: 52");
    // Somebody else, in words or by a link.
    let bo = x.person("Bo", "His brother died in 240.");
    x.person("Cem", &format!("[Bo](record:{bo}) died in 240."));
    // Came back to life.
    x.person("Dora", "She died in 250. A priest cast Revivify on her.");
    // Born already stands on the page.
    let eve = x.person("Eve", "Age: 40");
    let born = When {
        from: Some(year(200)),
        ..When::default()
    };
    x.s.pc
        .add(new_section(&eve, "Born", Content::Date(born)))
        .unwrap();
    // The age of a dead person may be from any year.
    let finn = x.person("Finn", "Age: 30");
    x.write(&finn, "Status", "Dead");
    // A rumor.
    let gus = x.person("Gus", "");
    let rumor = x.write(&gus, "", "Gus died in 222.");
    let mut body = x.s.pc.get(&rumor).unwrap().body;
    if let Body::Section { truth, .. } = &mut body {
        *truth = Truth::Rumor;
    }
    x.s.pc.put(&rumor, &body).unwrap();
    assert_eq!(x.short(), Vec::<String>::new());
}

#[test]
fn the_name_of_an_event_tells_of_a_death() {
    let mut x = sample();
    for name in ["Ada", "Bo Marsh", "Cem", "Dora", "Eve"] {
        x.person(name, "");
    }
    x.page("Mill Town", "settlement", "");
    x.event("Ada'nın ölümü", Some(year(250)), "");
    x.event("Death of Bo Marsh", Some(year(251)), "");
    x.event("Cem öldürülür", Some(year(252)), "");
    x.event("Cem diriltilir", Some(year(253)), "");
    x.event("Dora is killed", Some(year(254)), "");
    x.event("Eve kills a dragon", Some(year(255)), "");
    x.event("Fall of Mill Town", Some(year(256)), "");
    x.event("The first fair", None, "about 700 years ago");
    assert_eq!(
        x.short(),
        [
            "Ada: Ends 250",
            "Bo Marsh: Ends 251",
            "Dora: Ends 254",
            "Mill Town: Ends 256",
            "The first fair: Happened -440",
        ]
    );
    let offers = x.told().offers;
    assert_eq!(offers[0].read_in.as_ref().unwrap().name, "Ada'nın ölümü");
    let world = x.world.clone();
    assert_eq!(x.approve(&world, &offers), 5);
    assert!(x.short().is_empty());
    let fair = offers.last().unwrap().record.id.clone();
    let event = x.s.pc.children("event", &fair).unwrap().remove(0);
    let Body::Event { when, .. } = event.body else {
        unreachable!()
    };
    assert_eq!(when.words, "about 700 years ago");
    assert_eq!(when.from, Some(year(-440)));
}

#[test]
fn only_what_is_approved_is_written_and_then_it_is_compared() {
    let mut x = sample();
    let ada = x.person("Ada", "Age: 25");
    let bo = x.person("Bo", "Age: 20");
    let how = x.write(&bo, "Death", "Fell from the mill.");
    let world = x.world.clone();
    let siege = x.event("Siege", Some(year(210)), "");
    let relation = relation_id(&world, "took_part_in");
    x.s.pc
        .connect(Scope::World(&world), &ada, &relation, &siege)
        .unwrap();
    let before = x.s.pc.content().unwrap();
    let offers = x.told().offers;
    assert_eq!(x.s.pc.content().unwrap(), before);
    let clashes = |s: &Store| {
        let view = s.view(Scope::World(&world), Viewer::Owner).unwrap();
        view.contradictions().unwrap().found.len()
    };
    assert_eq!(clashes(&x.s.pc), 0);
    let of_ada: Vec<Offer> = offers
        .iter()
        .filter(|o| o.record.id == ada)
        .cloned()
        .collect();
    assert_eq!(x.approve(&world, &of_ada), 1);
    assert_eq!(clashes(&x.s.pc), 1);
    // Twice is once.
    assert_eq!(x.approve(&world, &of_ada), 0);
    // It stands in the field of the template.
    let born = x.s.pc.children("section", &ada).unwrap();
    let field = id_of_field(&x.s.pc, &world, "born");
    assert!(
        born.iter()
            .any(|s| matches!(&s.body, Body::Section { field: Some(f), .. } if *f == field))
    );
    // How he died is told, and not when.
    assert!(x.short().contains(&"Bo: Dead".to_string()));
    let rest = x.told().offers;
    x.approve(&world, &rest);
    assert!(x.short().is_empty());
    let text = x.s.pc.get(&how).unwrap().body;
    assert!(
        matches!(text, Body::Section { content: Content::Text(t), .. } if t == "Fell from the mill.")
    );
}

fn id_of_field(s: &Store, world: &str, wanted: &str) -> Id {
    let fields = s
        .children("field", &template_id(world, "character"))
        .unwrap();
    let is = |f: &&Item| matches!(&f.body, Body::Field { key: Some(key), .. } if key == wanted);
    fields.iter().find(is).unwrap().id.clone()
}

#[test]
fn a_field_that_was_emptied_is_filled_and_an_older_template_gets_its_fields() {
    let mut x = sample();
    let world = x.world.clone();
    let ada = x.person("Ada", "Age: 25");
    let field = id_of_field(&x.s.pc, &world, "born");
    let mut empty = new_section(&ada, "", Content::Date(When::default()));
    if let Body::Section { field: of, .. } = &mut empty {
        *of = Some(field.clone());
    }
    let value = x.s.pc.add(empty).unwrap();
    let offers = x.told().offers;
    assert_eq!(x.approve(&world, &offers), 1);
    let now = x.s.pc.get(&value).unwrap().body;
    assert!(
        matches!(now, Body::Section { content: Content::Date(w), .. } if w.from == Some(year(235)))
    );

    // The user deleted the field: the date stands on the page under its own title.
    let bo = x.person("Bo", "Age: 20");
    x.s.pc.delete(&field).unwrap();
    let offers: Vec<Offer> = x
        .told()
        .offers
        .into_iter()
        .filter(|o| o.record.id == bo)
        .collect();
    assert_eq!(x.approve(&world, &offers), 1);
    let titles: Vec<Body> =
        x.s.pc
            .children("section", &bo)
            .unwrap()
            .into_iter()
            .map(|s| s.body)
            .collect();
    assert!(
        titles
            .iter()
            .any(|b| matches!(b, Body::Section { title, field: None, .. } if title == "Born"))
    );
}

#[test]
fn the_year_is_that_of_today_or_the_one_the_user_chose() {
    let mut x = sample();
    let world = x.world.clone();
    x.person("Ada", "Age: 25");
    let none = x.told_in(&world, None);
    assert_eq!(
        (none.year, none.without_year, none.offers.len()),
        (None, 1, 0)
    );
    x.event("Siege", Some(year(240)), "");
    assert_eq!(x.told_in(&world, None).year, Some(240));
    let mode = CampaignMode::KeepDifferences;
    let campaign = x.s.pc.create_campaign(&world, "Embers", mode).unwrap();
    // Also if only a campaign knows it.
    let here = Scope::Campaign(&campaign);
    let raid = record(&world, "Raid");
    let raid = x.s.pc.create(here, raid, true).unwrap();
    let event = Body::Event {
        record: raid,
        when: When {
            from: Some(year(258)),
            ..When::default()
        },
        progress: Progress::Happened,
        truth: Truth::True,
        visibility: Visibility::Private,
        home: Home::World,
        source: None,
    };
    x.s.pc.create(here, event, true).unwrap();
    assert_eq!(x.told_in(&world, None).year, Some(258));
    let today = Today {
        date: Date {
            year: 259,
            month: Some(7),
            day: Some(2),
        },
        hour: None,
    };
    x.s.pc.set_today(&campaign, Some(today)).unwrap();
    assert_eq!(x.told_in(&world, None).year, Some(259));
    assert_eq!(x.told_in(&world, Some(100)).year, Some(100));
}

#[test]
fn a_campaign_offers_only_what_it_says_itself() {
    let mut x = sample();
    let world = x.world.clone();
    let ada = x.person("Ada", "Age: 25");
    let bo = x.person("Bo", "");
    let mode = CampaignMode::KeepDifferences;
    let campaign = x.s.pc.create_campaign(&world, "Embers", mode).unwrap();
    let here = Scope::Campaign(&campaign);
    let text = new_section(&bo, "", Content::Text("Bo died in 255.".into()));
    x.s.pc.create(here, text, true).unwrap();
    let told = x.told_in(&campaign, Some(260));
    assert_eq!((told.offers.len(), told.in_world), (1, 1));
    assert_eq!(told.offers[0].record.id, bo);
    assert_eq!(x.approve(&campaign, &told.offers), 1);
    // The world does not say that he is dead, and its own offer is still there.
    let in_world = x.told();
    assert_eq!(in_world.offers.len(), 1);
    assert_eq!(in_world.offers[0].record.id, ada);
    let view = x.s.pc.view(here, Viewer::Player).unwrap();
    assert_eq!(view.told(None).unwrap(), Offers::default());
}
