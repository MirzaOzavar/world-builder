# Prototype results

24 December 2026: everything that can be tested without the two real computers. Part 1 is the core without a screen,
part 2 a window around it.

The prototype simulates two computers and a cloud folder, with invented data. The code is in
[`prototype/`](../prototype/README.md).

## Answers to the five questions (design document, 7.4)

| Question | Answer so far | Still to test |
|---|---|---|
| Do changes, maps and images travel both ways? | Yes, also after a dropped connection or a damaged file | Real Google Drive, real computers |
| Offline conflict: question, newest text, restoring the other version? | Yes, after correcting two points of the design (below). The choice screen shows device and date | Two real computers |
| Does approving a campaign difference affect other campaigns correctly? | Yes, and it showed that the user must be warned (below) | The approval screen |
| Turkish letters and word endings? | Yes for letters and noun endings; limits below | Real notebook text, on the owner's computer only |
| Do the text editor and map work equally well on both systems? | Yes in the automatic test, which does the same steps in the real window on Windows, macOS and Linux | Real keyboard, trackpad and screen |

Nothing found so far speaks against Tauri 2, SQLite, change files or a core in Rust. The final word on Tauri comes
from using the window on the two real computers.

## The window (part 2)

- **Editor:** Turkish letters, bold, headings, lists, undo, and @-links to existing and new records work in the
  engines of all three systems. Text is stored as Markdown, so it stays readable without the application.
- **Map:** a 6000 × 4000 image zooms and moves smoothly, and pins stay on their place at every zoom.
- **One real difference between the systems:** the window's test started on macOS and Linux but hung on Windows,
  because the browser engines treat one loading order differently. It is corrected. This is the kind of difference
  to expect with Tauri, and why every change must be tested on both systems.
- **Installers** are small, about 3 MB for Windows and 5 MB for macOS. They are not signed by a paid developer
  account, so both systems warn when they are opened the first time.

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

7. **Group small saves in the history.** The editor saves half a second after typing stops, and each save is now an
   entry in the 30-day history. The application should join the saves of one sitting into one entry.

## Limits

- **Names inside links:** a link keeps working when a record is renamed, but its text keeps the old name. The
  application should show the current one.
- **Automatic test:** it inserts text and moves the mouse by script. Turkish keyboard layouts and dead keys, the
  trackpad, and high-resolution screens need the real computers.
- **Same section on both computers:** the newest text wins as a whole. Two edits in different paragraphs of one
  section are not combined; the older one stays in the history. Short sections keep this rare.
- **Wrong clock:** a clock that is wrong is corrected. If it was wrong while writing and was set right before the
  next synchronization, the correction cannot know that.
- **Search:** verbs (*yazmak* → *yazdı*), irregular words (*ben* → *bana*) and typing mistakes are not matched. Some
  different words look like inflections (*kan* → *kanun*); they are found, but after the word itself. The word
  lists in `tests/search.rs` were chosen for this test, so they show what is handled, not a success rate on real
  text.
- **Cloud folder:** the prototype never removes old change files. The data core in `core` does (design document, 7.4).
- **Three computers:** a replacement computer can join, but only two in regular use were tested.

## Open questions

- A campaign's own text is visible to players when the world's section is. Should it start as private instead?
  *(Answered on 24 December 2026: it starts private. The data core does this; the prototype does not.)*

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

The owner opens the window on the Windows PC and the MacBook. Then Google Drive replaces the simulated cloud folder.
