// Quick notes that wait to be filed, and the list of what is missing.
import { backend, type Named, type Overview } from "./backend";
import { $, ask, bin, button, make } from "./dom";
import { recordPicker } from "./fields";
import { byHeading, filterLine, type Filter } from "./filter";
import { KEYS } from "./keys";
import { lookOf, paint } from "./look";
import { PlainArea } from "./plain-area";
import { plainShown, withoutTables } from "./plain-tables";
import { leads } from "./preview";
import { texts } from "./texts";
import { withKeys } from "./tip";
import { offerUndo } from "./undo";

type Tell = {
  records: () => Named[];
  openRecord: (id: string) => void;
  /** Runs a change, then shows everything anew. */
  change: (work: () => Promise<unknown>) => void;
  onError: (error: unknown) => void;
};

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });
/** Enough of a note to know it by. */
const start = (note: string) => {
  const text = withoutTables(note);
  return text.length > 40 ? `${text.slice(0, 40).trimEnd()}…` : text;
};
const close = () => $<HTMLDialogElement>("ask").close();

/** Where the next note is being written. */
let writing: PlainArea | undefined;

/** A place to write at once, and below it the notes that wait. `typed` is not kept yet. */
export async function showNotes(tell: Tell, typed = "") {
  const notes = await backend.notes();
  const again = () => void showNotes(tell).catch(tell.onError);
  const then = (work: () => Promise<unknown>) =>
    tell.change(async () => {
      await work();
      again();
    });
  const form = make("form");
  const text = new PlainArea(typed, texts.quickNote, { hint: texts.noteHelp, lines: 4 });
  text.element.id = "note";
  writing = text;
  form.append(text.element, withKeys(make("button", texts.keepNote, "main"), KEYS.keepNote));
  const keep = () => {
    if (text.value.trim()) then(() => backend.addNote(text.value));
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    keep();
  };
  text.onkeydown = (event) => {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    event.stopPropagation();
    keep();
  };
  const remove = (id: string, words: string) =>
    tell.change(async () => {
      await backend.deleteNote(id);
      await showNotes(tell, text.value);
      const undo = async () => {
        await backend.bringBack(id);
        // The notes may have been closed meanwhile.
        if ($<HTMLDialogElement>("ask").open && writing?.element.isConnected) await showNotes(tell, writing.value);
      };
      offerUndo(texts.isDeleted(words), () => tell.change(undo));
    });
  const rows = notes.map((note) => {
    const row = make("div", "", "row version");
    const what = make("div", "", "what");
    what.append(...plainShown(note.text), make("small", date.format(note.at)));
    row.append(
      what,
      button(texts.file, () => file(note, tell)),
      bin(texts.deleteThis(start(note.text)), () => remove(note.id, start(note.text))),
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
  ask(texts.fileNote, withoutTables(note.text).slice(0, 200), [label, picker, button(texts.cancel, close)]);
  picker.querySelector("input")!.focus();
}

/** More than this nobody reads at once. */
const SHOWN = 200;

/** What is not decided or empty, record by record. */
export async function gapsPage(overview: Overview, filter: Filter, openRecord: (id: string) => void): Promise<HTMLElement[]> {
  const all = await backend.gaps();
  const { allGaps, gaps: kinds } = texts.filter;
  const missing = Object.entries(kinds).map(([id, name]) => ({
    id: `gap ${id}`,
    name,
    items: all.filter((g) => (id === "only_a_name" ? g.only_a_name : g[id as "undecided" | "empty"].length)).map((g) => g.record),
  }));
  filter.show(backend.openPlace() ?? "", [byHeading(overview, all.map((g) => [g.record, g.record])), { id: "gaps", name: allGaps, choices: missing }]);
  const gaps = all.filter((g) => filter.passes(g.record));
  const list = make("ul", "", "results");
  for (const gap of gaps.slice(0, SHOWN)) {
    const entry = paint(leads(gap.record, button("", () => openRecord(gap.record))), lookOf(gap.record));
    entry.append(make("strong", gap.name));
    if (gap.undecided.length) entry.append(make("span", texts.gapUndecided(gap.undecided.join(", ")), "undecided"));
    if (gap.empty.length) entry.append(make("span", texts.gapEmpty(gap.empty.join(", "))));
    if (gap.only_a_name) entry.append(make("span", texts.onlyAName));
    const item = make("li");
    item.append(entry);
    list.append(item);
  }
  const text = gaps.length > SHOWN ? texts.gapsSome(SHOWN, gaps.length) : gaps.length ? texts.gapsText : all.length ? texts.filter.nothing : texts.noGaps;
  return [make("h1", texts.gaps), make("p", text), filterLine(filter), list];
}
