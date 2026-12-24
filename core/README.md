# Core

The application's data core: everything it stores, and the rules of the [design document](../docs/design-document.md)
that do not depend on a screen. It grew out of the [prototype](../prototype/README.md), which stays as it was tried.

```
cd core
cargo test
```

| File | What it does |
|---|---|
| `model.rs` | The saved kinds of data. An item is the unit of merging. |
| `store.rs` | SQLite database, change log, history, trash, images |
| `upgrade.rs` | Brings data of earlier versions up to date |
| `backup.rs` | Full backup, backups before a choice or an upgrade, restoring |
| `sync.rs` | Sending, receiving, the choice screen's question, merging |
| `transport.rs` | The few operations needed from the cloud, and a folder that stands in for it |

**Changing the saved data:** raise `DATA_VERSION`, add a step to `upgrade.rs`, run
`cargo run --example format_sample` once for the new version, and never touch the samples in `tests/formats` that are
already there.
