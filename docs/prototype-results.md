# Prototype results

Part 1, 24 December 2026: everything that can be tested without the two real computers.

The prototype simulates two computers and a cloud folder, with invented data. The code is in
[`prototype/`](../prototype/README.md).

## Answers to the five questions (design document, 7.4)

| Question | Answer so far | Still to test |
|---|---|---|
| Do changes, maps and images travel both ways? | Yes, also after a dropped connection or a damaged file | Real Google Drive, real computers |
| Offline conflict: question, newest text, restoring the other version? | Yes, after correcting two points of the design (below) | The choice screen itself |
| Does approving a campaign difference affect other campaigns correctly? | Yes, and it showed that the user must be warned (below) | The approval screen |
| Turkish letters and word endings? | Yes for letters and noun endings; limits below | Real notebook text, on the owner's computer only |
| Do the text editor and map work equally well on both systems? | Not tested | All of it |

Nothing found so far speaks against SQLite, change files or a core in Rust. **Tauri 2 itself has not been tested
yet.** The last question decides about it.

## What should change in the design

1. **Save both versions before a choice.** The design takes one backup, of this computer. If the user then
   continues with this computer, the other version is in no backup. The prototype saves both.
2. **Do not detect conflicts by "unsent changes".** If both computers upload at the same moment, neither has unsent
   changes and one text would be lost without a question. Each change file now says what its sender already had.
3. **Approval reaches other campaigns.** When a campaign's change enters the world, every other campaign that
   follows the world and has no text of its own there changes too: a king who dies in one campaign is suddenly dead
   in another that is still being played. The approval step now names those campaigns, and any of them can keep the
   old text. *(New; for the owner to confirm.)*
4. **Warn when the world has moved on.** If the world's text was edited after the campaign wrote its own, approval
   says so, because it would replace text the campaign never saw.
5. **Restoring a backup is a normal edit.** Putting an old database file back would confuse the other computer.
   Restoring now writes the old content as new changes, so both computers follow. A computer that lost everything
   joins as a new device.
6. **One exception to 30 days of history.** If the other computer has not synchronized for longer, the last version
   it knows is kept until it has. Without that, the two could not be compared.

## Limits

- **Same section on both computers:** the newest text wins as a whole. Two edits in different paragraphs of one
  section are not combined; the older one stays in the history. Short sections keep this rare.
- **Wrong clock:** a clock that is wrong is corrected. If it was wrong while writing and was set right before the
  next synchronization, the correction cannot know that.
- **Search:** verbs (*yazmak* → *yazdı*), irregular words (*ben* → *bana*) and typing mistakes are not matched. Some
  different words look like inflections (*kan* → *kanun*); they are found, but after the word itself. The word
  lists in `tests/search.rs` were chosen for this test, so they show what is handled, not a success rate on real
  text.
- **Cloud folder:** old change files are never removed yet. The application needs a way to shorten them.
- **Three computers:** a replacement computer can join, but only two in regular use were tested.

## Open questions

- A campaign's own text is visible to players when the world's section is. Should it start as private instead?

## Speed

On a cloud machine, with 5,000 records and 50,000 sections of 40 words, far more than one notebook:

| | |
|---|---|
| Saving one edit | 6 ms |
| One edit to the other computer (without the network) | 0.4 s |
| First download of everything (without the network) | 7 s |
| Search, rare word | under 1 ms |
| Search, a word found in most sections | 0.7 s |
| Full backup, read back and compared | 1.2 s |

The common-word case should be limited to the best results in the application.

## Next

A window with an editor, a map and the choice screen (Tauri 2), then Google Drive, then the same tests on the
Windows PC and the MacBook.
