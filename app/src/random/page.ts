// The page of the random generator: first what is made, then which kind of it, then a
// page made by chance, of which every part can be made anew. It is only on the screen
// until it is saved as a record.
import type { Draft, Overview } from "../backend";
import { button, labelled, make as element, withIcon } from "../dom";
import { icon, paint } from "../look";
import { texts } from "../texts";
import { asDraft, canChange, categoryOf, GROUNDS, kindOf, KINDS, make, makeName, makePart, makePerson, readable, subOf, type Made, type Part } from "./kinds";
import { READY_PEOPLES, type Sex } from "./names";
import "./random.css";

const t = texts.random;

type Tell = {
  overview: () => Overview;
  /** Adds it, opens the first record, and offers to undo. `again` brings this page back. */
  save: (draft: Draft, again: () => void) => void;
};
type Chosen = { people: string; sex: string; ground: string };

/** What was chosen and made stays while another page is open. */
let place: string | undefined;
let kind: string | undefined;
let made: Made | undefined;
let where = "";
const chosen: Chosen = { people: "", sex: "", ground: "" };
/** Names that were made since the window was opened, so that they do not come again. */
const shown = new Set<string>();

/** "Inn" and "inn" are the same, and "IŞIK" and "ışık" as well. */
const lower = (name: string) => name.toLocaleLowerCase("tr").replace(/ı/g, "i");

/** `of` is the world or campaign that is open. */
export function randomPage(of: string, tell: Tell): HTMLElement[] {
  if (place !== of) [place, made, where] = [of, undefined, ""];
  const area = element("div");
  area.id = "random";
  new Page(area, tell).draw();
  return [area];
}

class Page {
  constructor(
    private readonly area: HTMLElement,
    private readonly tell: Tell,
  ) {}

  /** What had the focus keeps it, so that one can go on with the keyboard. */
  draw(focus = (document.activeElement as HTMLElement | null)?.dataset.key) {
    this.area.replaceChildren(...(made ? this.result(made) : kind ? this.subs(kind) : this.kinds()));
    if (focus) this.area.querySelector<HTMLElement>(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }

  private go(to: { kind?: string; made?: Made }) {
    ({ kind, made } = to);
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
    return [element("h1", texts.randomGenerator), element("p", t.help), tiles];
  }

  private subs(id: string): HTMLElement[] {
    const { name, color, subs, options } = kindOf(id);
    const tiles = element("div", "", "tiles small");
    for (const sub of subs) {
      const tile = withIcon(button("", () => this.make(id, sub.id)), sub.sign, sub.name);
      tiles.append(paint(tile, { color, sign: sub.sign }));
    }
    const area = element("div", "", "options");
    if (options.includes("ground")) area.append(this.choice("ground", t.ground, GROUNDS));
    if (options.includes("people")) area.append(this.choice("people", id === "character" ? t.people : t.peopleThere, Object.fromEntries(READY_PEOPLES.map((p) => [p, p]))));
    if (options.includes("sex")) area.append(this.choice("sex", t.sex, t.sexes));
    return [this.path([t.start, () => this.go({})]), element("h1", name), element("p", t.which), tiles, ...(area.childElementCount ? [area] : [])];
  }

  private choice(key: keyof Chosen, label: string, values: Record<string, string>): HTMLElement {
    const list = element("select");
    list.append(new Option(t.any, ""), ...Object.entries(values).map(([value, name]) => new Option(name, value)));
    list.value = chosen[key];
    list.onchange = () => (chosen[key] = list.value);
    return labelled(label, list);
  }

  private path(...steps: [name: string, back: () => void][]): HTMLElement {
    const line = element("div", "", "back");
    for (const [name, back] of steps) line.append(withIcon(button("", back), "back", name));
    return line;
  }

  // ---- what was made -----------------------------------------------------------------

  private make(kindId: string, subId: string) {
    const names = new Set(this.tell.overview().records.map((r) => lower(r.name)));
    const { grounds } = subOf(kindId, subId);
    const options = kindOf(kindId).options;
    const next = make(kindId, subId, {
      people: (options.includes("people") && chosen.people) || undefined,
      sex: ((options.includes("sex") && chosen.sex) as Sex) || undefined,
      // No port in the mountains.
      ground: (options.includes("ground") && (!grounds || grounds.includes(chosen.ground)) && chosen.ground) || undefined,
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

    const called = element("input", "", "name");
    called.value = now.name;
    called.dataset.key = "name";
    called.setAttribute("aria-label", t.name);
    called.onchange = () => {
      now.name = called.value.trim() || now.name;
      this.draw();
    };
    const head = element("div", "", "called");
    head.append(called, this.again(t.name, () => makeName(now)));

    const page = paint(element("div", "", "made"), { color, sign });
    page.append(head);
    if (now.person) page.append(this.person(now));
    const fields = element("dl");
    for (const part of now.parts.filter((p) => p.field)) {
      const line = element("div");
      line.append(element("dt", part.title), element("dd", this.textOf(part, now)));
      if (canChange(part)) line.append(this.again(part.title, () => makePart(now, part.title)));
      fields.append(line);
    }
    if (fields.childElementCount) page.append(fields);
    for (const part of now.parts.filter((p) => !p.field)) {
      const title = element("div", "", "title");
      title.append(element("h2", part.title), this.again(part.title, () => makePart(now, part.title)));
      page.append(title, ...written(this.textOf(part, now)));
    }
    return [
      this.path([t.start, () => this.go({})], [name, () => this.go({ kind: now.kind })]),
      element("h1", sub.name),
      this.foot(now),
      page,
    ];
  }

  private textOf(part: Part, now: Made): string {
    const text = readable(part.text, now);
    return part.number ? Number(text).toLocaleString("en") : text;
  }

  private person(now: Made): HTMLElement {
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
    line.append(icon("person"), element("span", `${person.name}, ${person.title}`), this.again(person.title, () => makePerson(now)), label);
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

/** Paragraphs and lists, with the names that are printed bold. */
function written(text: string): HTMLElement[] {
  const bold = (into: HTMLElement, line: string) => {
    line.split("**").forEach((piece, i) => into.append(i % 2 ? element("strong", piece) : piece));
    return into;
  };
  if (!text.startsWith("- ")) return [bold(element("p"), text)];
  const list = element("ul");
  list.append(...text.split("\n").map((line) => bold(element("li"), line.slice(2))));
  return [list];
}
