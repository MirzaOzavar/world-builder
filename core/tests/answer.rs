//! Questions in Turkish and English, and what they are answered with. Everything in
//! the sample is invented.

mod common;
use common::*;
use world_builder_core::*;

struct Sample {
    s: Setup,
    world: Id,
}

fn link(s: &mut Setup, world: &str, from: &str, kind: &str, to: &str) {
    let relation = relation_id(world, kind);
    s.pc.connect(Scope::World(world), from, &relation, to)
        .unwrap();
}

fn sample() -> Sample {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let add = |s: &mut Setup, name: &str, sections: &[(&str, &str)]| {
        let id = s.pc.add_record(&world, name).unwrap();
        for (title, text) in sections {
            s.pc.add_section(&id, title, text).unwrap();
        }
        id
    };
    let guild = add(
        &mut s,
        "Kılıç Tarikatı",
        &[
            ("Description", "Eski bir savaşçı topluluğu."),
            ("Tarihçe", "Tarikat, Uzun Kış sırasında kuruldu."),
        ],
    );
    let doran = add(
        &mut s,
        "Doran Akkaya",
        &[
            (
                "Description",
                "Yaşlı bir demirci. Mavi ejderhayı tek başına durdurdu.",
            ),
            ("Secrets", ""),
        ],
    );
    let mira = add(
        &mut s,
        "Mira",
        &[(
            "Description",
            &format!("A quiet mapmaker. She once saved [Doran](record:{doran}) from the river."),
        )],
    );
    let town = add(
        &mut s,
        "Vadisu",
        &[("Description", "Nehrin kıyısında bir kasaba.")],
    );
    let kingdom = add(
        &mut s,
        "Kuzey Krallığı",
        &[("Description", "Soğuk bir ülke.")],
    );
    add(&mut s, "Kuzey", &[]);
    add(&mut s, "Ozalliren", &[("Description", "Kayıp bir ada.")]);
    add(&mut s, "Selin Akkaya", &[]);
    link(&mut s, &world, &doran, "leads", &guild);
    link(&mut s, &world, &mira, "member_of", &guild);
    link(&mut s, &world, &doran, "lives_in", &town);
    link(&mut s, &world, &mira, "enemy_of", &doran);
    link(&mut s, &world, &town, "located_in", &kingdom);
    let cities = category_id(&world, "world_atlas/settlements_locations");
    s.pc.set_category(&town, &cities, true).unwrap();
    for person in [&doran, &mira] {
        let people = category_id(&world, "characters");
        s.pc.set_category(person, &people, true).unwrap();
    }
    Sample { s, world }
}

impl Sample {
    fn ask(&self, question: &str) -> Answer {
        self.ask_after(question, None)
    }
    fn ask_after(&self, question: &str, before: Option<&str>) -> Answer {
        let view = self
            .s
            .pc
            .view(Scope::World(&self.world), Viewer::Owner)
            .unwrap();
        view.ask(question, before).unwrap()
    }
    fn id(&self, name: &str) -> Id {
        let view = self
            .s
            .pc
            .view(Scope::World(&self.world), Viewer::Owner)
            .unwrap();
        let is = |r: &Shown| matches!(&r.body, Body::Record { name: n, .. } if n == name);
        view.records().unwrap().into_iter().find(is).unwrap().id
    }
    #[track_caller]
    fn about(&self, question: &str) -> About {
        match self.ask(question).reply {
            Reply::About(about) => about,
            other => panic!("{question}: {other:?}"),
        }
    }
    /// What the parts that answer say: the text of a section, or who a link is with.
    #[track_caller]
    fn parts(&self, question: &str) -> Vec<String> {
        self.parts_of(self.about(question))
    }
    #[track_caller]
    fn parts_of(&self, about: About) -> Vec<String> {
        let Asked::Parts(parts) = about.asked else {
            panic!("{:?}", about.asked);
        };
        let view = self
            .s
            .pc
            .view(Scope::World(&self.world), Viewer::Owner)
            .unwrap();
        let page = view.page(&about.record.id).unwrap();
        let links = page.links.iter().filter(|l| parts.contains(&l.link.id));
        let mut said: Vec<_> = links.map(|l| l.name.clone()).collect();
        let sections = page.sections.iter().filter(|s| parts.contains(&s.id));
        said.extend(sections.map(|s| text_of(&s.body).to_string()));
        said
    }
    #[track_caller]
    fn list(&self, question: &str) -> Vec<String> {
        match self.ask(question).reply {
            Reply::List { records, .. } => records.into_iter().map(|r| r.name).collect(),
            other => panic!("{question}: {other:?}"),
        }
    }
}

#[test]
fn everything_about_a_subject() {
    let s = sample();
    for question in [
        "Kılıç Tarikatı konusu hakkında bilgileri ver.",
        "kilic tarikati hakkinda bilgi ver",
        "Kılıç Tarikatı'nı anlat",
        "Kılıç Tarikatının ne olduğunu anlat",
        "Kılıç Tarikatı nedir?",
        "Tell me about Kılıç Tarikatı",
        "What is the Kılıç Tarikatı?",
        "Kılıç Tarikatı",
    ] {
        let about = s.about(question);
        assert_eq!(about.record.name, "Kılıç Tarikatı", "{question}");
        assert!(!about.guessed, "{question}");
        if !question.contains("olduğunu") {
            assert_eq!(about.asked, Asked::Everything, "{question}");
        }
    }
    let doran = s.about("Doran Akkaya kimdir?");
    let elsewhere: Vec<_> = doran
        .elsewhere
        .iter()
        .map(|p| p.record.name.as_str())
        .collect();
    assert_eq!(elsewhere, ["Mira"]);
    // The link in it became the name that the record has now.
    assert!(doran.elsewhere[0].text.contains("saved Doran Akkaya from"));
}

#[test]
fn the_longest_name_is_meant() {
    let s = sample();
    assert_eq!(
        s.about("Kuzey Krallığı hakkında bilgi ver").record.name,
        "Kuzey Krallığı"
    );
    assert_eq!(s.about("Kuzey hakkında bilgi ver").record.name, "Kuzey");
}

#[test]
fn a_part_of_a_name_is_enough() {
    let s = sample();
    assert_eq!(s.about("Doran kim?").record.name, "Doran Akkaya");
    // It is also a word for a kind, of which there is nothing.
    assert_eq!(
        s.about("Tell me about the tarikat").record.name,
        "Kılıç Tarikatı"
    );
    let Reply::Which(which) = s.ask("Akkaya hakkında bilgi ver").reply else {
        panic!("not a choice");
    };
    let names: Vec<_> = which.iter().map(|n| n.name.as_str()).collect();
    assert_eq!(names, ["Doran Akkaya", "Selin Akkaya"]);
}

#[test]
fn a_slip_of_a_letter_is_said_to_be_one() {
    let s = sample();
    let about = s.about("Ozalirren hakkında bilgi ver");
    assert_eq!(about.record.name, "Ozalliren");
    // A doubled letter is one of the slips.
    assert!(about.guessed);
}

#[test]
fn one_thing_is_asked() {
    let s = sample();
    assert_eq!(s.parts("Kılıç Tarikatı'nın lideri kim?"), ["Doran Akkaya"]);
    assert_eq!(s.parts("Who leads the Kılıç Tarikatı?"), ["Doran Akkaya"]);
    assert_eq!(s.parts("Kılıç Tarikatı üyeleri kimler"), ["Mira"]);
    assert_eq!(s.parts("Doran Akkaya nerede yaşıyor?"), ["Vadisu"]);
    assert_eq!(s.parts("Where does Doran live?"), ["Vadisu"]);
    assert_eq!(s.parts("Vadisu nerede?"), ["Kuzey Krallığı"]);
    assert_eq!(s.parts("Mira'nın düşmanları"), ["Doran Akkaya"]);
    assert_eq!(
        s.parts("Kılıç Tarikatının tarihi nedir"),
        ["Tarikat, Uzun Kış sırasında kuruldu."]
    );
    // Not a heading, but a word of a text.
    assert_eq!(s.parts("Doran ejderhaya ne yaptı?").len(), 1);
}

#[test]
fn everyday_questions() {
    let mut s = sample();
    let mut add = |name: &str, title: &str, text: &str| {
        let id = s.s.pc.add_record(&s.world, name).unwrap();
        s.s.pc.add_section(&id, title, text).unwrap();
    };
    add("Savaş", "Tanım", "Büyük bir olay.");
    add(
        "Gölge Savaşları",
        "Nedenleri",
        "Taht kavgası yüzünden çıktı.",
    );
    add("Işık Tapınağı", "Description", "Rahipler burada yaşar.");
    add("Ada", "Description", "Küçük kara parçası.");
    add("Son Liman", "Description", "Dünyanın ucunda bir liman.");
    add("The Silver Hand", "Goals", "Find the lost crown.");
    add("Kral Harun", "Ölümü", "256 yılında zehirlendi.");
    assert_eq!(
        s.parts("Gölge Savaşları neden çıktı?"),
        ["Taht kavgası yüzünden çıktı."]
    );
    assert_eq!(
        s.about("Gölge savaşı hakkında bilgi verir misin")
            .record
            .name,
        "Gölge Savaşları"
    );
    assert_eq!(s.list("Hangi savaşlar var?"), ["Gölge Savaşları", "Savaş"]);
    assert_eq!(
        s.parts("Işık Tapınağında kimler yaşıyor?"),
        ["Rahipler burada yaşar."]
    );
    assert_eq!(s.about("Son Liman'ı anlatsana").record.name, "Son Liman");
    assert_eq!(
        s.parts("What are the goals of the Silver Hand?"),
        ["Find the lost crown."]
    );
    // Without its dots "öldü" is another word.
    assert_eq!(
        s.parts("Kral Harun nasıl öldü?"),
        ["256 yılında zehirlendi."]
    );
    assert_eq!(s.about("Mira'dan bahseder misin").asked, Asked::Everything);
    assert_eq!(
        s.parts("Which guild is Mira a member of?"),
        ["Kılıç Tarikatı"]
    );
    assert_eq!(s.ask("bu adam kim").reply, Reply::Nothing);
    assert_eq!(s.ask("Merhaba").reply, Reply::Greeting);
}

#[test]
fn what_is_not_written_is_said_to_be_missing() {
    let s = sample();
    for question in [
        "Doran'ın babası kim?",
        "What are Doran's secrets?",
        "Mira kaç yaşında?",
    ] {
        assert_eq!(s.about(question).asked, Asked::NotWritten, "{question}");
    }
    for question in [
        "Zorblax hakkında bilgi ver",
        "Who is Zorblax?",
        "?",
        "",
        "nedir",
    ] {
        assert_eq!(s.ask(question).reply, Reply::Nothing, "{question}");
    }
}

#[test]
fn a_question_can_go_on_from_the_last() {
    let s = sample();
    let doran = s.id("Doran Akkaya");
    for question in [
        "Peki nerede yaşıyor?",
        "Where does he live?",
        "onun evi nerede",
    ] {
        let Reply::About(about) = s.ask_after(question, Some(&doran)).reply else {
            panic!("{question}");
        };
        assert_eq!(s.parts_of(about), ["Vadisu"], "{question}");
    }
    let Reply::Between { first, second, .. } = s
        .ask_after("onunla Mira arasındaki ilişki ne", Some(&doran))
        .reply
    else {
        panic!("not between");
    };
    assert_eq!(
        (first.name.as_str(), second.name.as_str()),
        ("Doran Akkaya", "Mira")
    );
    // Another subject is not mixed with the last.
    let Reply::About(about) = s.ask_after("Vadisu hakkında bilgi ver", Some(&doran)).reply else {
        panic!("not about");
    };
    assert_eq!(about.record.name, "Vadisu");
}

#[test]
fn what_is_between_two() {
    let s = sample();
    let question = "Mira ile Doran Akkaya arasındaki ilişki nedir?";
    let Reply::Between {
        first,
        second,
        links,
        shared,
        passages,
    } = s.ask(question).reply
    else {
        panic!("not between");
    };
    assert_eq!(
        (first.name.as_str(), second.name.as_str()),
        ("Mira", "Doran Akkaya")
    );
    assert_eq!(
        links.iter().map(|l| l.label.as_str()).collect::<Vec<_>>(),
        ["enemy of"]
    );
    assert_eq!(
        shared.iter().map(|n| n.name.as_str()).collect::<Vec<_>>(),
        ["Kılıç Tarikatı"]
    );
    assert_eq!(passages.len(), 1);
}

#[test]
fn lists() {
    let s = sample();
    let people = ["Doran Akkaya", "Mira"];
    assert_eq!(s.list("Hangi karakterler var?"), people);
    assert_eq!(s.list("Tüm karakterleri listele"), people);
    assert_eq!(s.list("Kaç karakter var?"), people);
    assert_eq!(s.list("list all characters"), people);
    assert_eq!(s.list("Hangi şehirler var"), ["Vadisu"]);
    assert_eq!(s.list("Kuzey Krallığı'nda hangi şehirler var?"), ["Vadisu"]);
    assert!(s.list("Hangi tanrılar var?").is_empty());
}

#[test]
fn texts_tell_of_what_has_no_record() {
    let s = sample();
    let Reply::Passages(found) = s.ask("mavi ejderha hakkında bilgi ver").reply else {
        panic!("no passages");
    };
    assert_eq!(found[0].record.name, "Doran Akkaya");
    let Reply::Passages(found) = s.ask("Who saved someone from the river?").reply else {
        panic!("no passages");
    };
    assert_eq!(found[0].record.name, "Mira");
}

#[test]
fn a_long_text_is_cut_around_the_name() {
    let mut s = sample();
    let long = format!(
        "{}Then Vadisu burned down. {}",
        "Nothing happens here. ".repeat(60),
        "Later it rained. ".repeat(60)
    );
    let id = s.s.pc.add_record(&s.world, "Chronicle").unwrap();
    s.s.pc.add_section(&id, "Text", &long).unwrap();
    let text = &s.about("Vadisu nedir").elsewhere[0].text;
    assert!(
        text.contains("Then Vadisu burned down.") && text.starts_with('…') && text.ends_with('…')
    );
    assert!(text.chars().count() < 450);
}

#[test]
fn the_language_of_the_question_is_known() {
    let s = sample();
    for (question, turkish) in [
        ("Vadisu hakkında bilgi ver", Some(true)),
        ("Tell me about Kılıç Tarikatı", Some(false)),
        ("Mira", None),
    ] {
        assert_eq!(s.ask(question).turkish, turkish, "{question}");
    }
}

#[test]
fn players_learn_nothing_secret() {
    let mut s = sample();
    let ask = |s: &Sample, question: &str| {
        let view = s.s.pc.view(Scope::World(&s.world), Viewer::Player).unwrap();
        view.ask(question, None).unwrap().reply
    };
    assert_eq!(ask(&s, "Doran kim?"), Reply::Nothing);
    let mira = s.id("Mira");
    let section = s.s.pc.children("section", &mira).unwrap()[0].id.clone();
    s.s.pc.open_up(&section).unwrap();
    let Reply::About(about) = ask(&s, "Mira'nın düşmanı kim?") else {
        panic!("not about");
    };
    assert_eq!(about.asked, Asked::NotWritten);
    let hidden = ask(&s, "Mira ile Doran Akkaya arasındaki ilişki");
    assert!(!format!("{hidden:?}").contains("enemy"), "{hidden:?}");
}

#[test]
fn a_campaign_answers_with_its_own_words() {
    let mut s = sample();
    let campaign =
        s.s.pc
            .create_campaign(&s.world, "Trip", CampaignMode::KeepDifferences)
            .unwrap();
    let place = Scope::Campaign(&campaign);
    let session = s.s.pc.create_session(&campaign, "The gate").unwrap();
    let town = s.id("Vadisu");
    let text = s.s.pc.children("section", &town).unwrap().remove(0);
    s.s.pc
        .edit(
            place,
            &text.id,
            &text.body,
            &with_text(text.body.clone(), "Mor kuleler yükseldi."),
        )
        .unwrap();
    let ask = |scope, question: &str| {
        s.s.pc
            .view(scope, Viewer::Owner)
            .unwrap()
            .ask(question, None)
            .unwrap()
            .reply
    };
    let Reply::Passages(found) = ask(place, "mor kuleler hakkında bilgi ver") else {
        panic!("no passages");
    };
    assert_eq!(found[0].record.id, town);
    assert_eq!(
        ask(Scope::World(&s.world), "mor kuleler hakkında bilgi ver"),
        Reply::Nothing
    );
    for question in [
        "Son oturumda ne oldu?",
        "What happened in session 1?",
        "1. oturum",
    ] {
        let Reply::About(about) = ask(place, question) else {
            panic!("{question}");
        };
        assert_eq!(about.record.id, session, "{question}");
    }
}
