// Links made from words that are written already: from the selected ones, and from all
// names of records that stand in some texts. The words themselves never change.
import { type Editor, getMarkRange } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { backend, type Named } from "./backend";
import { $, ask, button, make, withIcon } from "./dom";
import { icon, lookOf, paint } from "./look";
import { linkTo, recordOf } from "./record-links";
import { texts } from "./texts";
import { offerUndo } from "./undo";

/** Same letters as the search in the core: no accents, one kind of i. */
export const plain = (text: string) =>
  text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/\p{M}/gu, "").replaceAll("ı", "i");

export type LinkingOptions = {
  records: () => Named[];
  /** The record whose page it is. Its own name is no link there. */
  own?: string;
  /** Called when a record was created from the editor. */
  recordAdded: () => void;
  onError: (error: unknown) => void;
};

type Place = { from: number; to: number };

const APOSTROPHE = /['’‘ʼ`´]/;
const LETTER = /[\p{L}\p{N}\p{M}]/u;

/** Makes links of parts of a text. Gives back what takes them out again, as long as the
 * editor lives, wherever the places have moved to by then. */
function makeLinks(editor: Editor, links: (Place & { record: Named })[]): () => void {
  const { state, view } = editor;
  const type = state.schema.marks.link;
  const change = state.tr;
  let made = links.map(({ from, to, record }) => {
    // A link that goes over bold and other letters is stored in parts, and each would
    // show the whole name.
    let parts = 0;
    state.doc.nodesBetween(from, to, (node) => void (parts += Number(node.isText)));
    const words = parts > 1 ? "" : state.doc.textBetween(from, to);
    const mark = type.create({ href: linkTo(record, words) });
    change.removeMark(from, to, type).addMark(from, to, mark);
    return { from, to, mark };
  });
  view.dispatch(change);
  const follow = ({ transaction }: { transaction: Transaction }) => {
    const { mapping } = transaction;
    made = made.map((m) => ({ ...m, from: mapping.map(m.from, 1), to: mapping.map(m.to, -1) })).filter((m) => m.from < m.to);
  };
  editor.on("transaction", follow);
  return () => {
    editor.off("transaction", follow);
    if (editor.isDestroyed) return;
    const back = editor.state.tr;
    for (const { from, to, mark } of made) back.removeMark(from, to, mark);
    editor.view.dispatch(back);
  };
}

// ---- the selected words ------------------------------------------------------------------

/** The selected words, the link under the cursor, or else the word there. */
function chosenPlace({ state }: Editor): (Place & { linked: boolean }) | undefined {
  const { $from, $to, empty } = state.selection;
  const type = state.schema.marks.link;
  if (empty) {
    const link = getMarkRange($from, type);
    if (link) return { ...link, linked: true };
  }
  if (!$from.parent.isTextblock) return undefined;
  const start = $from.start();
  // Anything but text counts as one letter, so that places and letters agree.
  const text = $from.parent.textBetween(0, $from.parent.content.size, undefined, "\ufffc");
  let from = $from.pos - start;
  // A link stays in one paragraph.
  let to = $to.sameParent($from) ? $to.pos - start : text.length;
  if (empty) {
    while (from > 0 && LETTER.test(text[from - 1])) from--;
    while (to < text.length && LETTER.test(text[to])) to++;
  }
  // A double click also takes the space behind a word.
  while (from < to && /\s/.test(text[from])) from++;
  while (from < to && /\s/.test(text[to - 1])) to--;
  if (from >= to) return undefined;
  const place = { from: start + from, to: start + to };
  return { ...place, linked: state.doc.rangeHasMark(place.from, place.to, type) };
}

/** How well a record fits what is typed: the smaller, the better. */
export function fit(name: string, wanted: string): number | undefined {
  const own = plain(name);
  if (own === wanted) return 0;
  if (own.startsWith(wanted)) return 1;
  if (own.includes(` ${wanted}`)) return 2;
  return own.includes(wanted) ? 3 : undefined;
}

/** The most that are offered. */
const OFFERED = 8;

/** A small window at the words, in which a record is chosen for them. */
export function chooseRecord(editor: Editor, options: LinkingOptions) {
  document.querySelector(".link-chooser")?.remove();
  const place = chosenPlace(editor);
  const { doc } = editor.state;
  const chooser = make("div", "", "link-chooser");
  chooser.setAttribute("role", "dialog");
  chooser.setAttribute("aria-label", texts.linkTo);
  let left = false;
  const leave = (toText = true) => {
    if (left) return;
    left = true;
    chooser.remove();
    if (toText && !editor.isDestroyed) editor.view.focus();
  };
  const at = editor.view.coordsAtPos(place?.from ?? editor.state.selection.from);
  const show = () => {
    (editor.view.dom.closest("dialog") ?? document.body).append(chooser);
    const { width, height } = chooser.getBoundingClientRect();
    const below = at.bottom + 4 + height <= innerHeight || at.top < height + 4;
    chooser.style.left = `${Math.max(8, Math.min(at.left, innerWidth - width - 8))}px`;
    chooser.style.top = `${below ? at.bottom + 4 : at.top - 4 - height}px`;
  };
  if (!place) {
    // Says how it is done, until anything else happens.
    chooser.append(make("p", texts.linkNothing));
    show();
    const end = () => {
      leave(false);
      for (const type of ["pointerdown", "keydown"]) document.removeEventListener(type, end, true);
    };
    for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, end, true);
    return;
  }

  const words = doc.textBetween(place.from, place.to);
  const input = make("input");
  input.setAttribute("aria-label", texts.linkTo);
  input.placeholder = texts.linkTo;
  // "Ada'nın" means Ada.
  input.value = words.split(APOSTROPHE)[0].trim().slice(0, 60);
  const list = make("ul", "", "choices-of-link");
  type Entry = { text: string; note?: string; record?: Named; run: () => void };
  let entries: Entry[] = [];
  let chosen = 0;
  let others: [string, string][] = [];

  const link = (record: Named) => {
    // The other computer may have changed the text meanwhile.
    if (editor.isDestroyed || !editor.state.doc.eq(doc)) return leave();
    let { from, to } = place;
    // The ending of a name stays outside.
    if (words.startsWith(record.name) && APOSTROPHE.test(words[record.name.length] ?? "")) to = from + record.name.length;
    makeLinks(editor, [{ from, to, record }]);
    editor.commands.setTextSelection(to);
    leave();
  };
  const unlink = () => {
    if (!editor.isDestroyed && editor.state.doc.eq(doc)) {
      editor.view.dispatch(editor.state.tr.removeMark(place.from, place.to, editor.schema.marks.link));
    }
    leave();
  };
  const create = (name: string) =>
    backend
      .addRecord(name)
      .then((id) => {
        link({ id, name });
        options.recordAdded();
      })
      .catch(options.onError);

  const draw = () => {
    list.replaceChildren(
      ...entries.map(({ text, note, record, run }, i) => {
        const item = make("li");
        if (record) paint(item, lookOf(record.id)).append(icon(lookOf(record.id).sign));
        item.append(make("span", text), ...(note ? [make("small", note)] : []));
        item.classList.toggle("chosen", i === chosen);
        item.addEventListener("mousedown", (event) => {
          event.preventDefault();
          run();
        });
        return item;
      }),
    );
  };
  const look = () => {
    const typed = input.value.trim();
    const wanted = plain(typed);
    const records = options.records();
    const best = new Map<string, { record: Named; fit: number; note?: string }>();
    if (wanted) {
      for (const record of records) {
        const now = fit(record.name, wanted);
        if (now !== undefined) best.set(record.id, { record, fit: now });
      }
      for (const [id, name] of others) {
        const now = fit(name, wanted);
        const record = now !== undefined && records.find((r) => r.id === id);
        if (record && now! < (best.get(id)?.fit ?? 9)) best.set(id, { record, fit: now!, note: name });
      }
    }
    const found = [...best.values()].sort((a, b) => a.fit - b.fit).slice(0, OFFERED);
    entries = found.map(({ record, note }) => ({ text: record.name, note, record, run: () => link(record) }));
    if (typed && !records.some((r) => plain(r.name) === wanted)) entries.push({ text: texts.create(typed), run: () => void create(typed) });
    if (place.linked) entries.push({ text: texts.removeFromText, run: unlink });
    chosen = 0;
    draw();
  };
  input.oninput = look;
  input.onkeydown = (event) => {
    // The keys are for this window, not for the page.
    event.stopPropagation();
    if (event.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && entries.length) {
      chosen = (chosen + step + entries.length) % entries.length;
      draw();
    } else if (event.key === "Enter") entries[chosen]?.run();
    else if (event.key === "Escape") leave();
    else return;
    event.preventDefault();
  };
  input.onblur = () => leave(false);
  chooser.append(input, list);
  look();
  show();
  input.focus();
  input.select();
  backend.otherNames().then((names) => {
    others = names;
    if (!left) look();
  }, options.onError);
}

// ---- all names in some texts ----------------------------------------------------------------

/** Letters by which names are compared. As many as the text has, so that places stay. */
const alike = (text: string) => text.replace(/[Iİı]/g, "i").replace(/\p{Lu}/gu, (c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c));

type Known = { name: string; records: Set<string>; sure: boolean };

/** All ways in which records are called. */
class Dictionary {
  private readonly byStart = new Map<string, Known[]>();

  /** `people` are those who are also called by a part of their name. */
  constructor(records: Named[], others: [string, string][], people: Set<string>) {
    const known = new Map<string, Known>();
    const put = (name: string, id: string, sure: boolean) => {
      const key = alike(name);
      if (key.length < 2 || !LETTER.test(key[0])) return;
      const there = known.get(key);
      if (!there || (sure && !there.sure)) known.set(key, { name, records: new Set([id]), sure });
      else if (there.sure === sure) there.records.add(id);
    };
    const names = [...records.map((r): [string, string] => [r.id, r.name]), ...others].map(([id, name]) => [id, name.trim().normalize("NFC")]);
    for (const [id, name] of names) {
      put(name, id, true);
      if (/^The \p{Lu}.../u.test(name)) put(name.slice(4), id, false);
      if (!people.has(id)) continue;
      const parts = name.split(/\s+/);
      if (parts.length > 1) for (const part of parts) if (/^\p{Lu}[\p{L}\p{N}'’-]{2,}$/u.test(part)) put(part, id, false);
    }
    for (const [key, one] of known) {
      const start = key.slice(0, 2);
      if (!this.byStart.has(start)) this.byStart.set(start, []);
      this.byStart.get(start)!.push(one);
    }
    for (const list of this.byStart.values()) list.sort((a, b) => b.name.length - a.name.length || Number(b.sure) - Number(a.sure));
  }

  /** The names in a text, the longest first where two begin together. */
  in(text: string): { at: number; words: string; known: Known }[] {
    const found = [];
    const letters = alike(text);
    for (let at = 0; at < text.length; at++) {
      if (!LETTER.test(text[at]) || (at && LETTER.test(text[at - 1]))) continue;
      const known = this.byStart.get(letters.slice(at, at + 2))?.find(({ name }) => {
        const end = at + name.length;
        if (!letters.startsWith(alike(name), at) || (end < text.length && LETTER.test(text[end]))) return false;
        // "will" is not Will.
        return !/^\p{Lu}/u.test(name) || /^\p{Lu}/u.test(text[at]);
      });
      if (!known) continue;
      const words = text.slice(at, at + known.name.length);
      found.push({ at, words, known });
      at += words.length - 1;
    }
    return found;
  }
}

type Mention = Place & { editor: Editor; before: string; after: string };
/** The same words, which mean the same. */
type Group = { words: string; records: Named[]; record: Named; mentions: Mention[]; on: boolean };

const AROUND = 45;

/** Every piece of a text that is not a link or code already. */
function eachFreeText(doc: Node, work: (text: string, from: number) => void) {
  doc.descendants((node, from) => {
    const taken = node.marks.some((m) => m.type.name === "link" || m.type.name === "code");
    if (node.type.name === "codeBlock") return false;
    if (node.isText && !taken) work(node.text!, from);
    return true;
  });
}

function linkedIn(doc: Node): Set<string> {
  const linked = new Set<string>();
  doc.descendants((node) => {
    for (const mark of node.marks) {
      const record = mark.type.name === "link" && recordOf(String(mark.attrs.href));
      if (record) linked.add(record);
    }
  });
  return linked;
}

/** The names in some texts that could be links, sure ones first. */
function namesIn(editors: Editor[], dictionary: Dictionary, records: Named[], own?: string): Group[] {
  const byId = new Map(records.map((r) => [r.id, r]));
  const groups = new Map<string, Group>();
  const small = new Set<string>();
  for (const editor of editors) {
    const { doc } = editor.state;
    eachFreeText(doc, (text, start) => {
      for (const [word] of text.matchAll(/[\p{L}\p{M}]+/gu)) if (/^\p{Ll}/u.test(word)) small.add(alike(word));
      for (const { at, words, known } of dictionary.in(text)) {
        if (own && known.records.has(own)) continue;
        const fits = [...known.records].flatMap((id) => byId.get(id) ?? []);
        if (!fits.length) continue;
        const from = start + at;
        // What stands around it, also beyond bold letters.
        const paragraph = doc.resolve(from);
        const [begins, ends] = [paragraph.start(), paragraph.end()];
        const mention = {
          editor,
          from,
          to: from + words.length,
          before: doc.textBetween(Math.max(begins, from - AROUND), from, undefined, " "),
          after: doc.textBetween(from + words.length, Math.min(ends, from + words.length + AROUND), undefined, " "),
        };
        const group = groups.get(words);
        if (group) group.mentions.push(mention);
        else {
          const sure = known.sure && fits.length === 1 && words === known.name;
          groups.set(words, { words, records: fits, record: fits[0], mentions: [mention], on: sure });
        }
      }
    });
  }
  const all = [...groups.values()];
  // A word that is also written small, such as "Winter", may only begin a sentence.
  for (const group of all) if (small.has(alike(group.words))) group.on = false;
  return [...all.filter((g) => g.on), ...all.filter((g) => !g.on)];
}

export type LinkNamesOptions = LinkingOptions & {
  /** Those who are also called by a part of their name. */
  people: () => Set<string>;
};

export function linkNamesButton(run: () => void): HTMLButtonElement {
  const names = withIcon(button("", run, "link-names"), "link", texts.linkNames);
  names.title = texts.linkNamesHelp;
  return names;
}

/** Shows the names in the texts, and makes links of the chosen ones. */
export async function linkNames(editors: Editor[], options: LinkNamesOptions) {
  const dialog = $<HTMLDialogElement>("ask");
  const dictionary = new Dictionary(options.records(), await backend.otherNames(), options.people());
  const living = () => editors.filter((e) => !e.isDestroyed);
  const groups = namesIn(living(), dictionary, options.records(), options.own);
  const docs = new Map(living().map((e) => [e, e.state.doc]));
  const close = button(groups.length ? texts.cancel : texts.close, () => dialog.close());
  if (!groups.length) return ask(texts.linkNames, texts.noNamesFound, [close]);

  const chosen = () => {
    const seen = new Map(living().map((e) => [e, linkedIn(e.state.doc)]));
    const places = groups
      .filter((g) => g.on)
      .flatMap((g) => g.mentions.map((mention) => ({ ...mention, record: g.record })))
      .sort((a, b) => a.from - b.from);
    if (!first.checked) return places;
    return places.filter(({ editor, record }) => {
      const linked = seen.get(editor)!;
      return !linked.has(record.id) && !!linked.add(record.id);
    });
  };
  const tick = (text: string) => {
    const box = make("input");
    box.type = "checkbox";
    const label = make("label", "", "tick");
    label.append(box, make("span", text));
    return { box, label };
  };
  const { box: every, label: everything } = tick(texts.tickAll);
  const { box: first, label: onlyFirst } = tick(texts.onlyFirst);
  const boxes: HTMLInputElement[] = [];
  const makeThem = button("", () => {
    dialog.close();
    // The other computer may have changed a text while the list was open.
    if (living().length !== docs.size || living().some((e) => !e.state.doc.eq(docs.get(e)!))) return void linkNames(editors, options).catch(options.onError);
    const places = chosen();
    const undo = [...docs.keys()].map((editor) => makeLinks(editor, places.filter((p) => p.editor === editor)));
    const forget = offerUndo(texts.linked(places.length), () => undo.forEach((back) => back()), texts.undo, true);
    // With the page the texts go, and then nothing is left to undo here.
    for (const editor of docs.keys()) editor.on("destroy", forget);
  }, "main");
  const count = () => {
    const number = chosen().length;
    makeThem.textContent = texts.makeLinks(number);
    makeThem.disabled = !number;
    boxes.forEach((box, i) => (box.checked = groups[i].on));
    const on = groups.filter((g) => g.on).length;
    every.checked = on === groups.length;
    every.indeterminate = on > 0 && on < groups.length;
  };
  every.onchange = () => {
    for (const group of groups) group.on = every.checked;
    count();
  };
  first.onchange = count;

  const list = make("ul", "", "names-found");
  for (const group of groups) {
    const { words, records, mentions } = group;
    const row = make("li");
    const { box, label } = tick("");
    box.setAttribute("aria-label", words);
    box.onchange = () => {
      group.on = box.checked;
      count();
    };
    boxes.push(box);
    const what = label.querySelector("span")!;
    const draw = () => paint(row, lookOf(group.record.id));
    const head = make("span", "", "who");
    head.append(icon(lookOf(group.record.id).sign), make("strong", words));
    if (records.length === 1 && group.record.name !== words) head.append(make("small", `→ ${group.record.name}`));
    if (mentions.length > 1) head.append(make("small", texts.times(mentions.length)));
    const [{ before, after }] = mentions;
    const around = make("span", "", "around");
    around.append(before.length < AROUND ? before : `…${before.slice(before.indexOf(" ") + 1)}`, make("mark", words), after.length < AROUND ? after : `${after.slice(0, after.lastIndexOf(" "))}…`);
    what.append(head, around);
    row.append(label);
    if (records.length > 1) {
      const which = make("select");
      which.setAttribute("aria-label", texts.whichRecordHere(words));
      which.append(...records.map((r, i) => new Option(r.name === words ? `${r.name} (${i + 1})` : r.name, r.id)));
      which.onchange = () => {
        group.record = records.find((r) => r.id === which.value)!;
        group.on = true;
        draw();
        count();
      };
      row.append(which);
    }
    draw();
    list.append(row);
  }
  const tools = make("div", "", "ticks");
  tools.append(everything, onlyFirst);
  const buttons = make("div", "", "buttons");
  buttons.append(makeThem, close);
  count();
  ask(texts.linkNames, texts.linkNamesText, [tools, list, buttons]);
  makeThem.focus();
}
