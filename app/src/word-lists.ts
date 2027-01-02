// The species and languages of characters: the lists of a world, what was typed by hand
// before there was a list, and the fields on the page of a character.
import { backend, type Field, type ListWord, type Overview, type Page, type WordList } from "./backend";
import { $, ask, askName, button, bin, make } from "./dom";
import { byKind, type About, type Group } from "./filter";
import { lookOf, paint } from "./look";
import { eyeOf } from "./marks";
import { leads } from "./preview";
import { READY } from "./ready-words";
import { texts } from "./texts";
import { offerUndo, say } from "./undo";
import { foundWords } from "./word-finds";

type Options = {
  list: WordList;
  overview: () => Overview;
  openRecord: (id: string) => void;
  /** Runs a change, then draws this page anew. */
  change: (work: () => Promise<unknown>) => void;
  takeBack: () => void;
};

const SHOWN = 12;
/** What can be chosen in place of a name. No word of a list can be so. */
const [KEEP, LIST, TAKE] = ["keep\n", "list\n", "take\n"];

const order = new Intl.Collator("tr").compare;
const linesOf = (text: string) => text.split(/[\n;,]/).map((line) => line.replace(/^\s*[-*•–]\s+/, "").trim()).filter(Boolean);

/** What the user decided on the page for something that is not on the list, until it is
 * applied. The page is drawn anew after each change. */
const decided = new Map<string, string>();
const keyOf = ({ list }: Options, name: string) => `${list} ${name}`;

export async function wordListPage(options: Options): Promise<HTMLElement[]> {
  const { list: which } = options;
  const t = texts.wordLists[which];
  const [{ field, listed, written, pages }, found] = await Promise.all([backend.wordListPage(which), foundWords(which, options)]);
  const title = make("h1", t.title);
  if (!field) return [title, make("p", t.noField)];
  const { campaign } = options.overview();
  const area = make("section", "", "word-list");
  area.append(make("p", t.text), ...found);
  if (written.length) area.append(...byHand(written, listed, options));

  area.append(make("h2", texts.wordLists.list(listed.length)));
  const add = make("form", "", "add-word");
  const input = make("input");
  input.id = "new-word";
  input.placeholder = t.add;
  input.setAttribute("aria-label", t.add);
  add.append(input, make("button", texts.add, "main"), button(texts.wordLists.several, () => askSeveral(options)));
  add.onsubmit = (event) => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    options.change(async () => {
      await backend.changeWordList(which, [name]);
      // The next one can be typed at once.
      setTimeout(() => document.getElementById("new-word")?.focus());
    });
  };
  area.append(add);
  if (pages.length) {
    const offered = make("p", "", "word-pages");
    offered.append(texts.wordLists.fromPages, ...pages.map((name) => button(`+ ${name}`, () => options.change(() => backend.changeWordList(which, [name])))));
    area.append(offered);
  }
  const ready = missing(READY[which], listed);
  if (ready.length) {
    const offer = make("p", "", "word-pages");
    const take = button(t.ready(ready.length), () => options.change(() => apply(ready, [], [], options)));
    take.id = "ready-words";
    offer.append(take, make("small", t.readyText));
    area.append(offer);
  }
  if (!listed.length) area.append(make("p", t.empty, "empty"));
  const list = make("ul", "", "told-dates");
  list.append(...listed.map((one) => row(one, options, rename(one, options), remove(one, options))));
  area.append(list);
  if (campaign) area.append(make("p", texts.wordLists.inCampaign(campaign.world.name), "compared"));
  return [title, area];
}

/** Those that are not on the list, in whatever spelling. */
function missing(names: string[], listed: ListWord[]) {
  const plain = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "");
  const there = new Set(listed.map((l) => plain(l.name)));
  return names.filter((name) => !there.has(plain(name)));
}

/** A word with the characters that have it, and what can be done with it. */
function row({ name, records }: ListWord, options: Options, ...more: HTMLElement[]): HTMLElement {
  const item = make("li");
  item.dataset.word = name;
  const says = make("span", "", "says");
  says.append(make("b", name));
  if (records.length) {
    const who = make("details");
    who.append(make("summary", texts.wordLists.characters(records.length)));
    // Most words have few, and a common one would only fill the page.
    who.ontoggle = () => {
      if (who.childElementCount > 1) return;
      let drawn = 0;
      const next = button("", () => {
        next.before(...records.slice(drawn, (drawn += SHOWN * 4)).map((r) => paint(leads(r.id, button(r.name, () => options.openRecord(r.id), "named")), lookOf(r.id))));
        next.hidden = drawn >= records.length;
        next.textContent = texts.contradicting.told.more(records.length - drawn);
      });
      who.append(next);
      next.click();
    };
    says.append(who);
  }
  item.append(says, ...more);
  return item;
}

const rename = ({ name }: ListWord, options: Options) =>
  button(texts.rename, () =>
    askName(texts.newNameFor(name), texts.rename, name, (to) => options.change(() => apply([to], [name], [[name, to]], options))),
  );

const remove = ({ name }: ListWord, options: Options) =>
  bin(texts.wordLists.remove(name), () => options.change(() => apply([], [name], [], options, texts.wordLists.removed(name))));

async function apply(add: string[], gone: string[], changes: [string, string][], options: Options, told?: string) {
  const count = await backend.changeWordList(options.list, add, gone, changes);
  const then = await backend.stepsNow();
  // The line stays for a while, and the last change may be another one by then.
  const back = async () => ((await backend.stepsNow()) === then ? options.takeBack() : say(texts.contradicting.told.changedSince));
  offerUndo(told ?? texts.wordLists.applied(count, new Set(add).size), () => void back(), texts.contradicting.told.takeBack);
}

/** What was typed on pages and is not on the list, each with what could be done about it. */
function byHand(written: ListWord[], listed: ListWord[], options: Options): HTMLElement[] {
  const t = texts.wordLists;
  const go = button("", () => {
    const [add, changes]: [string[], [string, string][]] = [[], []];
    for (const { name } of written) {
      const to = meant(name);
      if (to === KEEP) continue;
      if (to !== name) changes.push([name, to]);
      if (!onList.has(to)) add.push(to);
    }
    options.change(() => apply(add, [], changes, options));
  }, "main");
  go.id = "apply-words";
  const onList = new Set(listed.map((l) => l.name));
  const known = new Set([KEEP, LIST, ...onList, ...written.map((w) => w.name)]);
  const choice = (name: string) => {
    const to = decided.get(keyOf(options, name)) ?? written.find((w) => w.name === name)!.like ?? LIST;
    return known.has(to) ? to : LIST;
  };
  /** The name it gets, its own if that goes on the list. One that is the same as another
   * follows it, unless they lead in a circle. */
  const meant = (name: string) => {
    for (const passed = new Set<string>(); !passed.has(name); ) {
      const to = choice(name);
      if (to === LIST || (to === KEEP && passed.size)) return name;
      if (to === KEEP || onList.has(to)) return to;
      passed.add(name);
      name = to;
    }
    return name;
  };
  const count = () => {
    const chosen = written.filter((w) => choice(w.name) !== KEEP).length;
    go.textContent = t.apply(chosen);
    go.disabled = !chosen;
  };
  const list = make("ul", "", "told-dates");
  list.id = "by-hand";
  for (const one of written) {
    const select = make("select");
    select.setAttribute("aria-label", t.whatWith(one.name));
    const same = make("optgroup");
    same.label = t.changeTo;
    same.append(...[...onList, ...written.map((w) => w.name)].filter((name) => name !== one.name).sort(order).map((name) => new Option(name, name)));
    select.append(new Option(t.putOnList, LIST), new Option(t.keep, KEEP), ...(same.childElementCount ? [same] : []));
    select.value = choice(one.name);
    select.onchange = () => {
      decided.set(keyOf(options, one.name), select.value);
      count();
    };
    list.append(row(one, options, select));
  }
  count();
  const bar = make("div", "", "replace-bar");
  bar.append(make("span", t.nothingYet, "counts"), go);
  return [make("h2", t.byHand), make("p", t.byHandText), bar, list];
}

function askSeveral(options: Options) {
  const t = texts.wordLists;
  const dialog = $<HTMLDialogElement>("ask");
  const area = make("textarea");
  area.rows = 12;
  area.setAttribute("aria-label", t.severalText);
  const form = make("form");
  form.append(area, make("button", texts.add, "main"), button(texts.cancel, () => dialog.close()));
  form.onsubmit = (event) => {
    event.preventDefault();
    const names = linesOf(area.value);
    if (!names.length) return;
    dialog.close();
    options.change(() => apply(names, [], [], options, t.listed));
  };
  ask(t.several, t.severalText, [form]);
  area.focus();
}

// ---- on the page of a character --------------------------------------------------------

/** The words of a link, and not where it leads. */
const readable = (text: string) => text.replace(/\[((?:[^\]\\]|\\.)*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();

/** While a list is empty, its field offers the ready one too. */
const readyOption = (list: WordList, listed: string[]) =>
  listed.length ? [] : [new Option(texts.wordLists[list].ready(READY[list].length), TAKE)];
export const takeReady = (list: WordList) => backend.changeWordList(list, READY[list]);

/** Chooses one of the list, or of what other pages say. A new one can be put on the list. */
export function speciesField(
  text: string,
  overview: Overview,
  tell: { save: (name: string) => void; add: (name: string) => void; take: () => void; openList: () => void },
): HTMLSelectElement {
  const t = texts.wordLists;
  const now = readable(text);
  const { listed } = overview.species!;
  const there = new Set(listed);
  const others = [...new Set([...overview.records.map((r) => r.species ?? ""), now])].filter((s) => s && !there.has(s)).sort(order);
  const select = make("select");
  const group = (label: string, names: string[]) => {
    if (!names.length) return [];
    const all = make("optgroup");
    all.label = label;
    all.append(...names.map((name) => new Option(name, name)));
    return [all];
  };
  const more = make("optgroup");
  more.label = t.more;
  const [fresh, list] = [new Option(t.species.newOne, KEEP), new Option(t.openList, LIST)];
  more.append(fresh, ...readyOption("species", listed), list);
  select.append(new Option(texts.notChosen, ""), ...group(t.ofWorld, listed), ...group(t.onPages, others), more);
  select.value = now;
  let kept = now;
  select.onchange = () => {
    const chosen = select.value;
    if (![KEEP, LIST, TAKE].includes(chosen)) return tell.save((kept = chosen));
    select.value = kept;
    if (chosen === LIST) tell.openList();
    else if (chosen === TAKE) tell.take();
    else askName(t.species.newOneTitle, texts.add, "", tell.add);
  };
  return select;
}

/** The record whose languages were changed last, so that the next one can be typed at once. */
let typing: string | undefined;

/** The languages of a character. One of the list is chosen, or a new one is typed. */
export function languagesField(
  page: Page,
  field: Field,
  options: Parameters<typeof eyeOf>[2] & { overview: () => Overview; change: (work: () => Promise<unknown>) => void; openList: (list: WordList) => void },
): HTMLElement[] {
  const t = texts.wordLists.languages;
  const known = field.values.flatMap((value) => {
    const name = value.content.type === "text" ? readable(value.content.value) : "";
    return name ? [{ name, value }] : [];
  });
  const line = make("div", "", "links languages");
  for (const { name, value } of known) {
    const chip = make("span", "", "chip");
    const off = button("×", () => options.change(() => backend.deletePart(value.id)));
    off.setAttribute("aria-label", t.forget(name));
    off.title = t.forget(name);
    chip.append(make("span", name), eyeOf(name, value, options), off);
    line.append(chip);
  }
  const has = new Set(known.map((k) => k.name));
  const add = (names: string[]) => {
    typing = page.id;
    options.change(() => backend.addLanguages(page.id, names));
  };
  const select = make("select");
  select.setAttribute("aria-label", t.add);
  const rest = options.overview().languages!.listed.filter((name) => !has.has(name));
  const more = make("optgroup");
  more.label = texts.wordLists.more;
  more.append(new Option(t.newOne, KEEP), ...readyOption("languages", options.overview().languages!.listed), new Option(texts.wordLists.openList, LIST));
  const there = make("optgroup");
  there.label = texts.wordLists.ofWorld;
  there.append(...rest.map((name) => new Option(name, name)));
  select.append(new Option(t.pick, ""), ...(rest.length ? [there] : []), more);
  select.onchange = () => {
    const chosen = select.value;
    select.value = "";
    if (chosen === LIST) options.openList("languages");
    else if (chosen === TAKE) options.change(() => takeReady("languages"));
    else if (chosen === KEEP) askName(t.newOneTitle, texts.add, "", (names) => add(linesOf(names)));
    else if (chosen) add([chosen]);
  };
  if (typing === page.id) requestAnimationFrame(() => select.focus({ preventScroll: true }));
  typing = undefined;
  line.append(select);
  return [line];
}

/** For the filters. What is no character passes, whatever is ticked. */
export function bySpecies({ records, species, templates }: Pick<Overview, "records" | "species" | "templates">, about: About): Group {
  const people = templates.find((one) => one.key === "character")?.id;
  const of = new Map(records.filter((r) => r.species || (people && r.template === people)).map((r) => [r.id, r.species ?? ""]));
  const names = [...new Set([...(species?.listed ?? []), ...of.values()])].filter(Boolean).sort(order);
  const items = [...about].flatMap(([item, record]) => (record && of.has(record) ? [[item, of.get(record)!] as const] : []));
  return byKind("species", texts.wordLists.species.all, [...names.map((name) => [name, name] as const), ["", texts.wordLists.species.none]], items);
}
