# Core

The application's data core: everything it stores, and the rules of the [design document](../docs/design-document.md)
that do not depend on a screen. It grew out of the [prototype](../prototype/README.md), which stays as it was tried.

```
cd core
cargo test
cargo run --release --example measure     # speed with 50,000 sections
```

| File | What it does |
|---|---|
| `model.rs` | The saved kinds of data. An item is the unit of merging. |
| `store.rs` | SQLite database, change log, history, trash, images |
| `upgrade.rs` | Brings data of earlier versions up to date |
| `defaults.rs` | What a new world starts with: categories, types of links, templates, calendar |
| `structure.rs` | Categories, order, filing quick notes |
| `campaign.rs` | The three campaign modes, differences, approval, separate copies, roles, sessions |
| `plan.rs` | The plan of a session: steps, cards, what happened |
| `party.rs` | Where the party of a campaign is now, on each map |
| `today.rs` | The date the story has come to, and what is near it |
| `timeline.rs` | The calendar, dates, events in order |
| `atlas.rs` | Maps, pins, the page of a place with its tabs |
| `view.rs` | Everything a screen reads. Decides what belongs where and what a player may see. |
| `index.rs`, `search.rs`, `turkish.rs` | Search, names offered after `@`, backlinks |
| `tables.rs` | The random tables that the user wrote |
| `export.rs` | Everything as JSON, pages as Markdown, and reading the JSON back |
| `backup.rs` | Full backup, backups before a choice or an upgrade, restoring |
| `recover.rs` | Opening a backup in the place of damaged data, mending pictures |
| `sync.rs` | Sending, receiving, the choice screen's question, merging |
| `transport.rs` | The few operations needed from the cloud, and a folder that stands in for it |
| `drive.rs` | Those operations with the user's own Google Drive. The application still has to provide the internet connection and the sign-in; so far it has only been tested against a simulated Drive (`tests/common/drive.rs`). |

**Changing the saved data:** raise `DATA_VERSION`, add a step to `upgrade.rs`, run
`cargo run --example format_sample` once for the new version, and never touch the samples in `tests/formats` that are
already there.
