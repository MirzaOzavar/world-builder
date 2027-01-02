// The page of the random generator: first what is made, then which kind of it, then a
// page made by chance, of which every part can be made anew. It is only on the screen
// until it is saved as a record.
import { backend, type Draft, type Overview, type RandomTable } from "../backend";
import { bin, button, labelled, make as element, withIcon } from "../dom";
import { icon, paint } from "../look";
import { texts } from "../texts";
import { offerUndo } from "../undo";
import { asDraft, canChange, categoryOf, GROUNDS, kindOf, KINDS, make, makeName, makePart, makePerson, readable, subOf, typePart, type Made, type Part } from "./kinds";
import { kept } from "./kept";
import type { Memory } from "./memory";
import { READY_PEOPLES, type Sex } from "./names";
import { lowered as lower } from "./same";
import { entriesOf, GIVES, givesOf, Own, READY, recordOf, type Gives, type Ready } from "./tables";
import { FromWorld } from "./world";
import { lines, Writer } from "./write";
import { LISTS, TONES, type Tone } from "./lists";
import "./random.css";

const t = texts.random;

type Tell = {
  overview: () => Overview;
  /** Adds it, opens the first record, and offers to undo. `again` brings this page back. */
  save: (draft: Draft, again: () => void) => void;
  run: (work: Promise<unknown>) => Promise<unknown>;
  /** Shows this page anew. */
  show: () => Promise<void>;
};
type Chosen = { country: string; people: string; sex: string; ground: string; names: string; tone: string };

/** What was chosen and made stays while another page is open. */
let place: string | undefined;
let kind: string | undefined;
let made: Made | undefined;
let where = "";
const chosen: Chosen = { country: "", people: "", sex: "", ground: "", names: "", tone: "" };
/** Whether names and texts take from the world. It is the same the next time. */
const fits = {
  key: "random-fits",
  get now() {
    return localStorage.getItem(this.key) !== "no";
  },
  set now(yes: boolean) {
    if (yes) localStorage.removeItem(this.key);
    else localStorage.setItem(this.key, "no");
  },
};
/** Names that were made since the window was opened, so that they do not come again. */
const shown = new Set<string>();

/** The table that is open: the id of one of the user's, or of a ready one. */
let table: string | undefined;
type Rolled = { text: string; people: string };
/** What came out of each table since the window was opened, the newest first. */
const rolled = new Map<string, Rolled[]>();
const MOST_ROLLED = 12;
/** What is being written. It stays while another page is open. */
let form: Omit<RandomTable, "id"> & { id: string | null } | undefined;

/** Opens a table of the user when the page is shown next. */
export function openTable(of: string, id: string) {
  [place, kind, made, form, where, table] = [of, undefined, undefined, undefined, "", id];
}

/** `of` is the world or campaign that is open. */
export async function randomPage(of: string, tell: Tell): Promise<HTMLElement[]> {
  if (place !== of) [place, made, form, table, where] = [of, undefined, undefined, undefined, ""];
  const overview = tell.overview();
  const [tables, { memory, folk }, ties] = await Promise.all([backend.randomTables(), kept(overview.campaign?.world.id ?? of), backend.network()]);
  // It can be deleted meanwhile, here or on the other computer.
  if (table && ![...tables, ...READY].some((t) => t.id === table)) table = undefined;
  const area = element("div");
  area.id = "random";
  new Page(area, tell, tables, memory, new FromWorld(overview, ties, folk)).draw();
  return [area];
}

class Page {
  constructor(
    private readonly area: HTMLElement,
    private readonly tell: Tell,
    private readonly tables: RandomTable[],
    private readonly memory: Memory,
    private readonly world: FromWorld,
  ) {
    this.own = new Own(tables, "", Math.random, memory, this.fitting);
    this.writer = new Writer(LISTS, Math.random, memory);
  }
  /** The world, if what is made has to fit it. */
  private get fitting() {
    return fits.now ? this.world : undefined;
  }
  /** Rolls the tables themselves. */
  private readonly own: Own;

  /** What had the focus keeps it, so that one can go on with the keyboard. */
  draw(focus = (document.activeElement as HTMLElement | null)?.dataset.key) {
    this.area.replaceChildren(...this.content());
    this.memory.keep();
    if (focus) this.area.querySelector<HTMLElement>(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }

  private content(): HTMLElement[] {
    if (form) return this.writing(form);
    if (table) return this.oneTable(table);
    return made ? this.result(made) : kind ? this.subs(kind) : this.kinds();
  }

  private go(to: { kind?: string; made?: Made; table?: string; form?: typeof form }) {
    ({ kind, made, table, form } = to);
    this.draw("");
    this.area.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    this.area.closest("#page-area")?.scrollTo({ top: 0 });
  }

  // ---- choosing ----------------------------------------------------------------------

  private kinds(): HTMLElement[] {
    const tiles = element("div", "", "tiles");
    for (const { id, name, sign, color, subs } of KINDS) {
      const tile = withIcon(button("", () => this.go({ kind: id })), sign, name);
      tile.append(element("small", subs.map((s) => s.name).join(", ")));
      tiles.append(paint(tile, { color, sign }));
    }
    return [element("h1", texts.randomGenerator), element("p", t.help), tiles, ...this.allTables()];
  }

  private subs(id: string): HTMLElement[] {
    const { name, color, subs, options } = kindOf(id);
    const tiles = element("div", "", "tiles small");
    for (const sub of subs) {
      const tile = withIcon(button("", () => this.make(id, sub.id)), sub.sign, sub.name);
      tiles.append(paint(tile, { color, sign: sub.sign }));
    }
    const area = element("div", "", "options");
    if (options.includes("country") && this.world.countries.length) area.append(this.country());
    if (options.includes("ground")) area.append(this.choice("ground", t.ground, GROUNDS));
    if (options.includes("people")) area.append(this.choice("people", id === "character" ? t.people : t.peopleThere, this.peoples()));
    if (options.includes("sex")) area.append(this.choice("sex", t.sex, t.sexes));
    const named = id === "settlement" ? this.own.of("places") : [];
    if (named.length) area.append(this.choice("names", t.namesFrom, { none: t.fromEa, ...Object.fromEntries(named.map((n) => [n.id, n.name])) }, t.fromEverywhere));
    area.append(this.choice("tone", t.tone, TONES));
    return [this.path([t.start, () => this.go({})]), element("h1", name), element("p", t.which), tiles, area, ...(this.world.some ? [this.fit()] : [])];
  }

  /** A country is also where it lies, as long as nothing else was written there. */
  private country(): HTMLElement {
    const { countries } = this.world;
    const nameOf = (id: string) => countries.find((c) => c.id === id)?.name ?? "";
    const before = chosen.country;
    const choice = this.choice("country", t.country, Object.fromEntries(countries.map((c) => [c.id, c.name])));
    const list = choice.querySelector("select")!;
    list.disabled = !fits.now;
    if (!fits.now || chosen.country !== before) this.leave(nameOf(before));
    if (!fits.now) chosen.country = list.value = "";
    list.onchange = () => {
      this.leave(nameOf(chosen.country));
      chosen.country = list.value;
      where ||= nameOf(list.value);
    };
    return choice;
  }
  private leave(country: string) {
    if (country && where === country) where = "";
  }

  private fit(): HTMLElement {
    const box = element("input");
    box.type = "checkbox";
    box.checked = fits.now;
    box.dataset.key = "fit";
    box.onchange = () => {
      fits.now = box.checked;
      this.lists = undefined;
      this.draw();
    };
    const label = element("label", "", "fit-world");
    const words = element("span", t.fit);
    words.append(element("small", t.fitHelp));
    label.append(box, words);
    return label;
  }

  private choice(key: keyof Chosen, label: string, values: Record<string, string>, any: string = t.any): HTMLElement {
    const list = element("select");
    list.append(new Option(any, ""), ...Object.entries(values).map(([value, name]) => new Option(name, value)));
    // What was chosen can be gone.
    if (!Object.hasOwn(values, chosen[key])) chosen[key] = "";
    list.value = chosen[key];
    list.onchange = () => (chosen[key] = list.value);
    return labelled(label, list);
  }

  private peoples = () => Object.fromEntries([...new Set([...READY_PEOPLES, ...this.own.peoples, ...(this.fitting?.peoples ?? [])])].map((p) => [p, p]));

  private path(...steps: [name: string, back: () => void][]): HTMLElement {
    const line = element("div", "", "back");
    for (const [name, back] of steps) line.append(withIcon(button("", back), "back", name));
    return line;
  }

  /** Kept as long as the same is chosen, so that entries do not come again. */
  private lists: { names: string; own: Own } | undefined;
  private forPages(): Own {
    const { names } = chosen;
    if (this.lists?.names !== names) this.lists = { names, own: new Own(this.tables, names, Math.random, this.memory, this.fitting) };
    return this.lists.own;
  }

  // ---- random tables -----------------------------------------------------------------

  private allTables(): HTMLElement[] {
    const tiles = element("div", "", "tiles tables");
    const add = (id: string, name: string, more: string) => {
      const tile = withIcon(button("", () => this.go({ table: id })), "die", name);
      tile.append(element("small", more));
      tiles.append(tile);
    };
    for (const { id, name, entries } of this.tables) add(id, name, `${t.yours}, ${t.entries(lines(entries).length)}`);
    for (const { id, name } of READY) add(id, name, t.ready);
    const head = element("div", "", "title");
    head.append(element("h2", t.tables), withIcon(button("", () => this.go({ form: { id: null, name: "", gives: "other", people: "", entries: "" } }), "new"), "plus", t.newTable));
    return [head, element("p", t.tablesHelp), tiles];
  }

  private oneTable(id: string): HTMLElement[] {
    const own = this.tables.find((one) => one.id === id);
    const ready = READY.find((one) => one.id === id);
    const one = (own ?? ready)!;
    const gives = own ? givesOf(own) : ready!.gives;
    const results = rolled.get(id) ?? [];

    const area = element("div", "", "foot");
    const roll = withIcon(button("", () => {
      rolled.set(id, [this.roll(own, ready), ...results].slice(0, MOST_ROLLED));
      this.draw();
    }, "main"), "die", t.roll);
    roll.dataset.key = "roll";
    const buttons = element("div", "", "buttons");
    buttons.append(roll);
    if (own) {
      const { id: _, ...now } = own;
      buttons.append(withIcon(button("", () => this.go({ form: { id, ...now } })), "pencil", t.edit), bin(t.deleteTable(own.name), () => this.remove(own)));
    } else {
      const people = gives === "people" ? chosen.people : "";
      buttons.append(withIcon(button("", () => this.go({ form: { id: null, name: t.copyOf(one.name), gives, people, entries: entriesOf(ready!, people) } })), "template", t.copy));
      if (gives === "people") area.append(this.choice("people", t.people, this.peoples()));
    }
    area.append(buttons);

    const list = element("ol", "", "rolled");
    list.append(...results.map((result) => this.rolled(result, gives)));
    const shown = results.length ? [list] : [element("p", t.nothingYet, "goes-to")];
    const what = own ? [element("h2", t.onTable), this.entries(own)] : [];
    return [this.path([t.start, () => this.go({})]), element("h1", one.name), area, element("h2", t.results), ...shown, ...what];
  }

  private roll(own?: RandomTable, ready?: Ready): Rolled {
    if (own) return { text: this.own.roll(own), people: own.gives === "people" ? own.people : "" };
    const people = ready!.gives === "people" ? chosen.people || this.writer.one(Object.keys(this.peoples())) : "";
    return { text: (people && this.own.person(people)) || ready!.roll(this.writer, people, this.fitting), people };
  }
  private readonly writer: Writer;

  private rolled({ text, people }: Rolled, gives: Gives): HTMLElement {
    const line = element("li");
    const what = element("div");
    what.append(...written(text));
    if (people) what.append(element("small", people));
    const id = table;
    line.append(what, button(t.keep, () => this.tell.save(recordOf(text, gives, people, this.place), () => ([kind, made, form, table] = [undefined, undefined, undefined, id]))));
    return line;
  }

  private entries({ entries }: RandomTable): HTMLElement {
    const list = element("ul", "", "entries");
    list.append(...lines(entries).map((entry) => element("li", entry)));
    return list;
  }

  private remove({ id, name }: RandomTable) {
    const work = async () => {
      await backend.deleteRandomTable(id);
      table = undefined;
      await this.tell.show();
      offerUndo(t.tableDeleted(name), () => {
        openTable(place!, id);
        return this.tell.run(backend.bringBack(id).then(this.tell.show));
      });
    };
    this.tell.run(work());
  }

  private writing(now: NonNullable<typeof form>): HTMLElement[] {
    const area = element("form", "", "table");
    const message = element("p", "", "message");
    message.setAttribute("role", "status");
    const field = <T extends HTMLInputElement | HTMLTextAreaElement>(input: T, key: "name" | "people" | "entries") => {
      input.value = now[key];
      input.dataset.key = key;
      input.oninput = () => {
        now[key] = input.value;
        message.textContent = "";
      };
      return input;
    };
    const name = field(element("input"), "name");
    const people = field(element("input"), "people");
    const entries = field(element("textarea"), "entries");
    entries.rows = 14;
    entries.placeholder = t.linesExample;
    const known = element("datalist");
    known.id = "random-peoples";
    known.append(...Object.keys(this.peoples()).map((p) => new Option(p, p)));
    people.setAttribute("list", known.id);
    const whose = labelled(t.whose, people);
    whose.append(known, element("small", t.whoseHelp));
    const gives = element("select");
    gives.append(...Object.entries(GIVES).map(([id, one]) => new Option(one.name, id)));
    gives.value = givesOf(now);
    whose.hidden = gives.value !== "people";
    gives.onchange = () => {
      now.gives = gives.value;
      whose.hidden = gives.value !== "people";
    };
    const written = labelled(t.lines, entries);
    written.append(element("small", t.linesHelp));
    const keep = button(t.saveTable, () => undefined, "main");
    keep.type = "submit";
    const buttons = element("div", "", "buttons");
    buttons.append(keep, button(t.cancel, () => this.go({ table: now.id ?? undefined })));
    area.append(labelled(t.tableName, name), labelled(t.gives, gives), whose, written, message, buttons);
    area.onsubmit = (event) => {
      event.preventDefault();
      const missing = !now.name.trim() ? name : !lines(now.entries).length ? entries : undefined;
      if (missing) {
        message.textContent = missing === name ? t.needsName : t.needsEntries;
        return missing.focus();
      }
      const { id, ...table } = now;
      this.tell.run(
        backend.saveRandomTable(id, { ...table, people: table.gives === "people" ? table.people : "" }).then((saved) => {
          openTable(place!, saved);
          return this.tell.show();
        }),
      );
    };
    return [this.path([t.start, () => this.go({})]), element("h1", now.id ? t.editTable : t.newTable), area];
  }

  // ---- what was made -----------------------------------------------------------------

  private make(kindId: string, subId: string) {
    // First names too, since these are what one remembers.
    const names = new Set(this.tell.overview().records.flatMap((r) => [lower(r.name), lower(r.name.split(" ")[0])]));
    const { grounds } = subOf(kindId, subId);
    const options = kindOf(kindId).options;
    const next = make(kindId, subId, {
      people: (options.includes("people") && chosen.people) || undefined,
      sex: ((options.includes("sex") && chosen.sex) as Sex) || undefined,
      // No port in the mountains.
      ground: (options.includes("ground") && (!grounds || grounds.includes(chosen.ground)) && chosen.ground) || undefined,
      country: (options.includes("country") && this.fitting && chosen.country) || undefined,
      tone: (chosen.tone as Tone) || undefined,
      memory: this.memory,
      world: this.fitting,
      user: this.forPages(),
      taken: (name) => names.has(lower(name)) || shown.has(name),
    });
    shown.add(next.name);
    this.go({ kind: kindId, made: next });
  }

  private again(what: string, work: () => void): HTMLButtonElement {
    const dice = button("", () => {
      work();
      this.draw();
    }, "dice");
    dice.append(icon("die"));
    dice.dataset.key = `again ${what}`;
    dice.title = t.another(what);
    dice.setAttribute("aria-label", dice.title);
    return dice;
  }

  private result(now: Made): HTMLElement[] {
    const { name, color, sign } = kindOf(now.kind);
    const sub = subOf(now.kind, now.sub);

    // What was typed shows everywhere at once. Nothing is drawn anew for it, or the
    // click that left the field would miss its button.
    const shows: (() => void)[] = [];
    const show = () => shows.forEach((one) => one());
    const nameField = <K extends string>(label: string, key: string, of: Record<K, string>, what: K) => {
      const input = element("input", "", "name");
      input.dataset.key = key;
      input.setAttribute("aria-label", label);
      input.onchange = () => {
        of[what] = (input.value.trim() || of[what]) as typeof of[K];
        show();
      };
      input.onkeydown = ({ key }) => key === "Enter" && input.blur();
      input.size = 1;
      const fit = element("span", "", "fit");
      input.oninput = () => (fit.dataset.value = input.value);
      shows.push(() => (input.value = fit.dataset.value = of[what]));
      fit.append(input);
      return fit;
    };
    const head = element("div", "", "called");
    head.append(nameField(t.name, "name", now, "name"), this.again(t.name, () => makeName(now)));

    const page = paint(element("div", "", "made"), { color, sign });
    page.append(head);
    if (now.person) page.append(this.person(
        now,
        nameField(t.nameOf(now.person.title), "person name", now.person, "name"),
        // Who gives a quest has no office that is saved.
        now.person.role === "giver" ? element("span", now.person.title) : nameField(t.office, "person title", now.person, "title"),
      ));
    const fields = element("dl");
    for (const part of now.parts.filter((p) => p.field)) {
      const line = element("div");
      const value = element("dd");
      const text = growing(value, part.title);
      text.dataset.key = `field ${part.title}`;
      if (part.number) text.inputMode = "numeric";
      text.onchange = () => {
        typePart(now, part, text.value.replace(/\s*\n\s*/g, " "));
        show();
      };
      text.onkeydown = (event) => {
        if (event.key !== "Enter" || event.isComposing) return;
        event.preventDefault();
        text.blur();
      };
      shows.push(() => text.fill(this.textOf(part, now)));
      line.append(element("dt", part.title), value);
      if (canChange(part)) line.append(this.again(part.title, () => makePart(now, part.title)));
      fields.append(line);
    }
    if (fields.childElementCount) page.append(fields);
    for (const part of now.parts.filter((p) => !p.field)) {
      const title = element("div", "", "title");
      const body = element("div", "", "text");
      const write = () => this.writeIn(body, part, now, show);
      const pencil = button("", write, "dice");
      pencil.append(icon("pencil"));
      pencil.title = t.write(part.title);
      pencil.setAttribute("aria-label", pencil.title);
      body.onclick = () => !body.querySelector("textarea") && !String(getSelection()) && write();
      title.append(element("h2", part.title), this.again(part.title, () => makePart(now, part.title)), pencil);
      // Not while it is being written.
      shows.push(() => {
        if (body.querySelector("textarea")) return;
        const text = this.textOf(part, now);
        body.replaceChildren(...(text ? written(text) : [element("p", t.noText, "goes-to")]));
      });
      page.append(title, body);
    }
    show();
    return [
      this.path([t.start, () => this.go({})], [name, () => this.go({ kind: now.kind })]),
      element("h1", sub.name),
      this.foot(now),
      page,
    ];
  }

  /** Puts a field in place of a text until it is left. Esc leaves it as it was. */
  private writeIn(body: HTMLElement, part: Part, now: Made, show: () => void) {
    const area = element("div");
    const text = growing(area, part.title);
    const { shown: before, read } = withoutSigns(this.textOf(part, now));
    text.fill(before);
    text.onkeydown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      text.fill(before);
      text.blur();
    };
    text.onblur = () => {
      if (text.value !== before) typePart(now, part, read(text.value));
      text.onblur = null;
      body.replaceChildren();
      show();
    };
    body.replaceChildren(area);
    text.focus();
  }

  private textOf(part: Part, now: Made): string {
    const text = readable(part.text, now);
    return part.number && text ? Number(text).toLocaleString("en") : text;
  }

  private person(now: Made, ...who: HTMLElement[]): HTMLElement {
    const person = now.person!;
    const line = element("div", "", "person");
    const box = element("input");
    box.type = "checkbox";
    box.checked = person.save;
    box.dataset.key = "person";
    box.onchange = () => (person.save = box.checked);
    const label = element("label");
    label.title = t.personHelp;
    label.append(box, element("span", t.savePerson));
    line.append(icon("person"), ...who, this.again(person.title, () => makePerson(now)), label);
    return line;
  }

  private foot(now: Made): HTMLElement {
    const { overview } = this.tell;
    const message = element("p", "", "message");
    message.setAttribute("role", "status");
    const input = element("input");
    const save = button(t.save, () => {
      const wanted = lower(where.trim());
      const found = overview().records.find((r) => lower(r.name) === wanted);
      if (wanted && !found) {
        message.textContent = t.noSuchRecord(where.trim());
        return input.focus();
      }
      const draft = asDraft(now, { ...this.place, where: found?.id });
      this.tell.save(draft, () => ([kind, made] = [now.kind, now]));
      made = undefined;
    }, "main");
    const area = element("div", "", "foot");
    const another = withIcon(button("", () => this.make(now.kind, now.sub)), "die", t.makeAnother);
    another.dataset.key = "another";
    const buttons = element("div", "", "buttons");
    buttons.append(save, another);
    area.append(buttons);
    const into = this.category(now);
    if (into) area.append(element("p", t.goesTo(into), "goes-to"));
    if (kindOf(now.kind).where) {
      input.value = where;
      input.placeholder = t.nowhere;
      input.oninput = () => {
        where = input.value;
        message.textContent = "";
      };
      const known = element("datalist");
      known.id = "random-places";
      known.append(...[...new Set(overview().records.map((r) => r.name))].map((name) => new Option(name, name)));
      input.setAttribute("list", known.id);
      const label = labelled(now.kind === "character" ? t.home : t.where, input);
      label.append(known);
      area.append(label);
    }
    area.append(message);
    return area;
  }

  private get place() {
    const { categories, campaign } = this.tell.overview();
    return { inCampaign: !!campaign, has: (key: string) => categories.some((c) => c.key === key) };
  }

  /** Where it goes, as the user calls it now. */
  private category(now: Made): string | undefined {
    const { categories } = this.tell.overview();
    const key = categoryOf(now, this.place);
    const found = key && categories.find((c) => c.key === key);
    if (!found) return undefined;
    const above = categories.find((c) => c.id === found.parent);
    return above ? `${above.name} › ${found.name}` : found.name;
  }
}

/** A text as one writes it, without the signs of lists and bold names, and how they
 * return: each line of a list is one of its points, and what was bold stays so. */
function withoutSigns(text: string): { shown: string; read: (typed: string) => string } {
  const list = text.startsWith("- ") && text.split("\n").every((line) => line.startsWith("- "));
  const bold = [...text.matchAll(/\*\*(.+?)\*\*/g)].map(([, words]) => words);
  const shown = (list ? text.replace(/^- /gm, "") : text).replace(/\*\*/g, "");
  const read = (typed: string) => {
    for (const words of new Set(bold)) typed = typed.replace(words, () => `**${words}**`);
    const lines = typed.split("\n").filter((line) => line.trim());
    return list ? lines.map((line) => `- ${line.trim().replace(/^[-•]\s*/, "")}`).join("\n") : typed;
  };
  return { shown, read };
}

/** A field as high as its text, which looks like the text until it is used. */
function growing(into: HTMLElement, label: string) {
  const text = Object.assign(element("textarea"), {
    fill: (value: string) => {
      text.value = into.dataset.value = value;
    },
  });
  text.rows = 1;
  text.setAttribute("aria-label", label);
  text.addEventListener("input", () => (into.dataset.value = text.value));
  into.classList.add("growing");
  into.append(text);
  return text;
}

/** Paragraphs and lists, with the names that are printed bold. */
function written(text: string): HTMLElement[] {
  const bold = (into: HTMLElement, line: string) => {
    line.split("**").forEach((piece, i) => into.append(i % 2 ? element("strong", piece) : piece));
    return into;
  };
  const blocks: HTMLElement[] = [];
  for (const line of text.split("\n").filter((l) => l.trim())) {
    if (!line.startsWith("- ")) {
      blocks.push(bold(element("p"), line));
      continue;
    }
    const last = blocks.at(-1);
    const list = last instanceof HTMLUListElement ? last : element("ul");
    if (list !== last) blocks.push(list);
    list.append(bold(element("li"), line.slice(2)));
  }
  return blocks;
}
