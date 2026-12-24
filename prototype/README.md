# Prototype

A small program that answers the open technical questions in section 7.4 of the
[design document](../docs/design-document.md). It is not the application, and its file formats are not final.
The answers are in [prototype-results.md](../docs/prototype-results.md).

`core/` is a Rust library without a screen. `app/` is a window around it (Tauri 2, TypeScript, TipTap for text,
Leaflet for the map). All test data is invented.

```
cd prototype/core
cargo test                                # all rules, on two simulated computers
cargo run --release --example measure     # speed with 50,000 sections
```

| File | What it does |
|---|---|
| `model.rs` | The kinds of data. An item is the unit of merging. |
| `store.rs` | SQLite database, change log, images |
| `sync.rs` | Sending, receiving, the choice screen's question, merging |
| `transport.rs` | The few operations needed from the cloud; here a folder, later Google Drive |
| `backup.rs` | Full backup, backups before a choice, restoring |
| `campaign.rs` | Campaign modes, differences, approval |
| `turkish.rs`, `search.rs` | Turkish letters and endings, search, visibility |

## The window

It simulates both computers in one program: "Practice: act as" switches between them. Change the same section on
both, synchronize each, and the choice screen appears.

```
cd prototype/app
npm ci
npx tauri dev                                                   # open the window
npx tauri build                                                 # installer for this system
src-tauri/target/release/world-builder-prototype --self-test    # the same steps on every system
```

The practice data is in the application data folder of the system, in `worldbuilder.prototype/practice`. Deleting
that folder starts again.
