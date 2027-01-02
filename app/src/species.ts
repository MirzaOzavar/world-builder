// The species of characters: the list of a world, what was typed by hand before there was
// one, and the field on the page of a character.
import { backend, type Overview, type Species } from "./backend";
import { $, ask, askName, button, bin, make } from "./dom";
import { byKind, type About, type Group } from "./filter";
import { lookOf, paint } from "./look";
import { leads } from "./preview";
import { texts } from "./texts";
import { offerUndo, say } from "./undo";

type Options = {
  overview: () => Overview;
  openRecord: (id: string) => void;
  /** Runs a change, then draws this page anew. */
  change: (work: () => Promise<unknown>) => void;
  takeBack: () => void;
};

const t = texts.species;
const SHOWN = 12;
/** What can be chosen in place of a name. No species can be called so. */
const [KEEP, LIST] = ["keep\n", "list\n"];

const order = new Intl.Collator("tr").compare;
const linesOf = (text: string) => text.split(/[\n;,]/).map((line) => line.replace(/^\s*[-*•–]\s+/, "").trim()).filter(Boolean);

/** What the user decided on the page for something that is not on the list, until it is
 * applied. The page is drawn anew after each change. */
const decided = new Map<string, string>();

export async function speciesPage(options: Options): Promise<HTMLElement[]> {
  const { field, listed, written, pages } = await backend.speciesPage();
  const title = make("h1", t.title);
  if (!field) return [title, make("p", t.noField)];
  const { campaign } = options.overview();
  const area = make("section", "", "species");
  area.append(make("p", t.text));
  if (written.length) area.append(...byHand(written, listed, options));

  area.append(make("h2", t.list(listed.length)));
  const add = make("form", "", "add-species");
  const input = make("input");
  input.id = "new-species";
  input.placeholder = t.add;
  input.setAttribute("aria-label", t.add);
  add.append(input, make("button", texts.add, "main"), button(t.several, () => askSeveral(options)));
  add.onsubmit = (event) => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    options.change(async () => {
      await backend.changeSpecies([name]);
      // The next one can be typed at once.
      setTimeout(() => document.getElementById("new-species")?.focus());
    });
  };
  area.append(add);
  if (pages.length) {
    const offered = make("p", "", "species-pages");
    offered.append(t.fromPages, ...pages.map((name) => button(`+ ${name}`, () => options.change(() => backend.changeSpecies([name])))));
    area.append(offered);
  }
  if (!listed.length) area.append(make("p", t.empty, "empty"));
  const list = make("ul", "", "told-dates");
  list.append(...listed.map((one) => row(one, options, rename(one, options), remove(one, options))));
  area.append(list);
  if (campaign) area.append(make("p", t.inCampaign(campaign.world.name), "compared"));
  return [title, area];
}

/** A species with the characters that have it, and what can be done with it. */
function row({ name, records }: Species, options: Options, ...more: HTMLElement[]): HTMLElement {
  const item = make("li");
  item.dataset.species = name;
  const says = make("span", "", "says");
  says.append(make("b", name));
  if (records.length) {
    const who = make("details");
    who.append(make("summary", t.characters(records.length)));
    // Most species have few, and a common one would only fill the page.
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

const rename = ({ name }: Species, options: Options) =>
  button(texts.rename, () =>
    askName(texts.newNameFor(name), texts.rename, name, (to) => options.change(() => apply([to], [name], [[name, to]], options))),
  );

const remove = ({ name }: Species, options: Options) =>
  bin(t.remove(name), () => options.change(() => apply([], [name], [], options, t.removed(name))));

async function apply(add: string[], gone: string[], changes: [string, string][], options: Options, told?: string) {
  const count = await backend.changeSpecies(add, gone, changes);
  const then = await backend.stepsNow();
  // The line stays for a while, and the last change may be another one by then.
  const back = async () => ((await backend.stepsNow()) === then ? options.takeBack() : say(texts.contradicting.told.changedSince));
  offerUndo(told ?? t.applied(count, new Set(add).size), () => void back(), texts.contradicting.told.takeBack);
}

/** What was typed on pages and is not on the list, each with what could be done about it. */
function byHand(written: Species[], listed: Species[], options: Options): HTMLElement[] {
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
  go.id = "apply-species";
  const onList = new Set(listed.map((l) => l.name));
  const known = new Set([KEEP, LIST, ...onList, ...written.map((w) => w.name)]);
  const choice = (name: string) => {
    const to = decided.get(name) ?? written.find((w) => w.name === name)!.like ?? LIST;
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
  list.id = "species-by-hand";
  for (const one of written) {
    const select = make("select");
    select.setAttribute("aria-label", t.whatWith(one.name));
    const same = make("optgroup");
    same.label = t.changeTo;
    same.append(...[...onList, ...written.map((w) => w.name)].filter((name) => name !== one.name).sort(order).map((name) => new Option(name, name)));
    select.append(new Option(t.putOnList, LIST), new Option(t.keep, KEEP), ...(same.childElementCount ? [same] : []));
    select.value = choice(one.name);
    select.onchange = () => {
      decided.set(one.name, select.value);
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

/** Chooses one of the list, or of what other pages say. A new one can be put on the list. */
export function speciesField(
  text: string,
  overview: Overview,
  tell: { save: (name: string) => void; add: (name: string) => void; openList: () => void },
): HTMLSelectElement {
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
  const [fresh, list] = [new Option(t.newOne, KEEP), new Option(t.openList, LIST)];
  more.append(fresh, list);
  select.append(new Option(texts.notChosen, ""), ...group(t.ofWorld, listed), ...group(t.onPages, others), more);
  select.value = now;
  let kept = now;
  select.onchange = () => {
    const chosen = select.value;
    if (chosen !== KEEP && chosen !== LIST) return tell.save((kept = chosen));
    select.value = kept;
    if (chosen === LIST) tell.openList();
    else askName(t.newOneTitle, texts.add, "", tell.add);
  };
  return select;
}

/** For the filters. What is no character passes, whatever is ticked. */
export function bySpecies({ records, species, templates }: Pick<Overview, "records" | "species" | "templates">, about: About): Group {
  const people = templates.find((one) => one.key === "character")?.id;
  const of = new Map(records.filter((r) => r.species || (people && r.template === people)).map((r) => [r.id, r.species ?? ""]));
  const names = [...new Set([...(species?.listed ?? []), ...of.values()])].filter(Boolean).sort(order);
  const items = [...about].flatMap(([item, record]) => (record && of.has(record) ? [[item, of.get(record)!] as const] : []));
  return byKind("species", t.all, [...names.map((name) => [name, name] as const), ["", t.none]], items);
}
