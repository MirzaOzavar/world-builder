// Quick notes that wait to be filed, and the list of what is missing.
import { backend, type Named } from "./backend";
import { $, ask, button, make } from "./dom";
import { recordPicker } from "./fields";
import { lookOf, paint } from "./look";
import { texts } from "./texts";

type Tell = {
  records: () => Named[];
  openRecord: (id: string) => void;
  /** Runs a change, then shows everything anew. */
  change: (work: () => Promise<unknown>) => void;
  onError: (error: unknown) => void;
};

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });
const close = () => $<HTMLDialogElement>("ask").close();

/** A place to write at once, and below it the notes that wait. */
export async function showNotes(tell: Tell) {
  const notes = await backend.notes();
  const again = () => void showNotes(tell).catch(tell.onError);
  const then = (work: () => Promise<unknown>) =>
    tell.change(async () => {
      await work();
      again();
    });
  const form = make("form");
  const text = make("textarea");
  text.id = "note";
  text.rows = 4;
  text.placeholder = texts.noteHelp;
  text.setAttribute("aria-label", texts.quickNote);
  form.append(text, make("button", texts.keepNote, "main"));
  const keep = () => {
    if (text.value.trim()) then(() => backend.addNote(text.value));
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    keep();
  };
  text.onkeydown = (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) keep();
  };
  const rows = notes.map((note) => {
    const row = make("div", "", "row version");
    const what = make("div", "", "what");
    what.append(make("p", note.text), make("small", date.format(note.at)));
    row.append(
      what,
      button(texts.file, () => file(note, tell)),
      button(texts.delete, () => then(() => backend.deleteNote(note.id))),
    );
    return row;
  });
  ask(texts.quickNote, "", [form, ...rows, button(texts.close, close)]);
  text.focus();
}

function file(note: { id: string; text: string }, tell: Tell) {
  const title = make("input");
  title.value = texts.noteTitle;
  title.setAttribute("aria-label", texts.noteHeading);
  const label = make("label", texts.noteHeading);
  label.append(title);
  const connect = async (record: string) => {
    await backend.fileNote(note.id, record, title.value.trim() || texts.noteTitle);
    tell.openRecord(record);
  };
  const picker = recordPicker(texts.fileUnder, [], connect, tell);
  ask(texts.fileNote, note.text.slice(0, 200), [label, picker, button(texts.cancel, close)]);
  picker.querySelector("input")!.focus();
}

/** More than this nobody reads at once. */
const SHOWN = 200;

/** What is not decided or empty, record by record. */
export async function gapsPage(openRecord: (id: string) => void): Promise<HTMLElement[]> {
  const gaps = await backend.gaps();
  const list = make("ul", "", "results");
  for (const gap of gaps.slice(0, SHOWN)) {
    const entry = paint(button("", () => openRecord(gap.record)), lookOf(gap.record));
    entry.append(make("strong", gap.name));
    if (gap.undecided.length) entry.append(make("span", texts.gapUndecided(gap.undecided.join(", ")), "undecided"));
    if (gap.empty.length) entry.append(make("span", texts.gapEmpty(gap.empty.join(", "))));
    if (gap.only_a_name) entry.append(make("span", texts.onlyAName));
    const item = make("li");
    item.append(entry);
    list.append(item);
  }
  const text = gaps.length > SHOWN ? texts.gapsSome(SHOWN, gaps.length) : gaps.length ? texts.gapsText : texts.noGaps;
  return [make("h1", texts.gaps), make("p", text), list];
}
