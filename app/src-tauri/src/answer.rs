//! What the chat receives.

use crate::view::{LinkView, Named};
use crate::{Answer as Given, App, read};
use serde::Serialize;
use std::collections::BTreeSet;
use tauri::State;
use world_builder_core::{Answer, Asked, Id, Listed, Passage, Reply, Viewer};

#[derive(Debug, Serialize)]
pub struct AnswerView {
    /// The language of the question, if it can be told.
    turkish: Option<bool>,
    #[serde(flatten)]
    reply: ReplyView,
}

#[derive(Debug, Serialize)]
#[serde(tag = "reply", rename_all = "snake_case")]
enum ReplyView {
    About {
        record: Named,
        guessed: bool,
        /// The parts of its page that answer. Without them everything was asked for.
        parts: Option<BTreeSet<Id>>,
        /// Its page does not tell what was asked.
        not_written: bool,
        elsewhere: Vec<PassageView>,
        more: bool,
    },
    Between {
        first: Named,
        second: Named,
        links: Vec<LinkView>,
        shared: Vec<Named>,
        passages: Vec<PassageView>,
    },
    List {
        /// The name of the category, if it is one.
        name: Option<String>,
        of: Option<Named>,
        listed: &'static str,
        records: Vec<Named>,
    },
    Which {
        records: Vec<Named>,
    },
    Passages {
        passages: Vec<PassageView>,
    },
    Nothing,
    Greeting,
}

#[derive(Debug, Serialize)]
struct PassageView {
    record: Named,
    title: String,
    text: String,
}

fn passages(found: Vec<Passage>) -> Vec<PassageView> {
    let view = |p: Passage| PassageView {
        record: p.record.into(),
        title: p.title,
        text: p.text,
    };
    found.into_iter().map(view).collect()
}

fn named(records: Vec<world_builder_core::Named>) -> Vec<Named> {
    records.into_iter().map(Named::from).collect()
}

impl From<Answer> for AnswerView {
    fn from(answer: Answer) -> AnswerView {
        let reply = match answer.reply {
            Reply::About(about) => {
                let not_written = about.asked == Asked::NotWritten;
                ReplyView::About {
                    record: about.record.into(),
                    guessed: about.guessed,
                    parts: match about.asked {
                        Asked::Parts(parts) => Some(parts),
                        _ => None,
                    },
                    not_written,
                    elsewhere: passages(about.elsewhere),
                    more: about.more,
                }
            }
            Reply::Between {
                first,
                second,
                links,
                shared,
                passages: found,
            } => ReplyView::Between {
                first: first.into(),
                second: second.into(),
                links: links.into_iter().map(LinkView::from).collect(),
                shared: named(shared),
                passages: passages(found),
            },
            Reply::List {
                name,
                listed,
                of,
                records,
            } => ReplyView::List {
                name,
                of: of.map(Named::from),
                listed: match listed {
                    Listed::Kind(..) => "records",
                    Listed::Events => "events",
                    Listed::Sessions => "sessions",
                },
                records: named(records),
            },
            Reply::Which(records) => ReplyView::Which {
                records: named(records),
            },
            Reply::Passages(found) => ReplyView::Passages {
                passages: passages(found),
            },
            Reply::Nothing => ReplyView::Nothing,
            Reply::Greeting => ReplyView::Greeting,
        };
        AnswerView {
            turkish: answer.turkish,
            reply,
        }
    }
}

/// `before` is the record that the last answer was about.
#[tauri::command(async)]
pub fn ask(app: State<App>, place: Id, question: String, before: Option<Id>) -> Given<AnswerView> {
    read(&app, |s| {
        let view = s.view(s.scope_of(&place)?, Viewer::Owner)?;
        Ok(view.ask(&question, before.as_deref())?.into())
    })
}
