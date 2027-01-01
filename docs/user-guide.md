# Help, the user guide and the tour

The **Help** menu at the top right holds the user guide, a tour of six steps, the shortcuts, what is new in each
version, the look for updates and the version. `F1` opens the guide at what is on the screen. The tour starts by itself after the first world on a
computer, once, and again from the menu.

**Whoever changes a screen changes its topic in the guide in the same pull request.**

| What | Where |
|---|---|
| The topics, and how they are written | `app/src/guide/text.ts` |
| What "Show me" points at | `app/src/guide/targets.ts` |
| The stops of the tour | `app/src/guide/tour.ts`, their words in `app/src/texts.ts` under `helping.tour` |
| Which topic `F1` opens | `ABOUT` in `app/src/help.ts` |
| Pictures | `app/src/guide/pictures`, WebP, only of the invented world "The Lantern Coast" |

The names of buttons come from `texts.ts`, so a renamed button is right in the guide by itself. The self-test opens
every topic, picture and link, looks for everything that "Show me" points at, and walks through the tour. It cannot
know whether a description is still true.
