// A checklist that leaves things out of a list, of the map or of the network: one row for
// each heading, with all of them on top, as players are chosen in “Show to players”. Who
// shows something says what is there and under which headings; the filter says what passes.
import "./filter.css";
import type { Overview } from "./backend";
import { button, make } from "./dom";
import { icon, lookOfCategory, paint, type Look } from "./look";
import { texts } from "./texts";

/** A row of the list. `items` are only those that are in no row `inside` it. */
export type Choice = { id: string; name: string; look?: Look; items: string[]; inside?: Choice[]; /** Stands above it. */ head?: string };
/** What is in several groups has to pass in each of them, and what is in none of the rows
 * of a group passes there. In several rows, one that is ticked is enough. */
export type Group = { id: string; /** Of the row for all. */ name: string; choices: Choice[] };

type State = "on" | "off" | "some";

const GAP = 6;

function itemsIn({ items, inside }: Choice, all = new Set<string>()): Set<string> {
  for (const item of items) all.add(item);
  for (const one of inside ?? []) itemsIn(one, all);
  return all;
}

export class Filter {
  readonly button = button("", () => (this.panel ? this.close() : this.open()), "filter");
  private place = "";
  private groups: Group[] = [];
  /** What the user ticked or not. It holds for all that is inside, unless that has a mark
   * of its own. Without any, all is shown. */
  private marks = new Map<string, boolean>();
  private readonly left = new Map<string, Map<string, boolean>>();
  private out = new Set<string>();
  private all = new Set<string>();
  private panel: HTMLElement | undefined;
  private unfolded = new Set<string>();

  /** With `kept` this computer remembers it, for each world and campaign. Else it is
   * forgotten when the window closes. `small` leaves out the word on the button. */
  constructor(private readonly changed: () => void, private readonly options: { kept?: string; small?: boolean } = {}) {
    this.button.setAttribute("aria-haspopup", "dialog");
    this.draw();
  }

  /** Says what there is now, in the world or campaign that is open. */
  show(place: string, groups: Group[]) {
    if (place !== this.place) {
      this.close();
      this.left.set(this.place, this.marks);
      this.place = place;
      this.marks = this.left.get(place) ?? this.read();
    }
    this.groups = groups;
    this.sift();
  }

  passes(item: string) {
    return !this.out.has(item);
  }

  /** How much of all is shown. */
  get shown() {
    return this.all.size - this.out.size;
  }
  get total() {
    return this.all.size;
  }

  /** Whether something is not ticked. */
  get isOn() {
    return this.rows().some(([, state]) => state !== "on");
  }

  /** Ticks everything again. */
  clear() {
    if (!this.marks.size) return;
    this.marks.clear();
    this.keep();
  }

  // ---- what passes ----------------------------------------------------------------------

  private get key() {
    return this.options.kept && `filter of ${this.options.kept} ${this.place}`;
  }

  private read(): Map<string, boolean> {
    try {
      return new Map(JSON.parse((this.key && localStorage.getItem(this.key)) || "[]"));
    } catch {
      return new Map();
    }
  }

  private keep() {
    if (this.key) {
      if (this.marks.size) localStorage.setItem(this.key, JSON.stringify([...this.marks]));
      else localStorage.removeItem(this.key);
    }
    this.sift();
  }

  private sift() {
    this.all = new Set();
    this.out = new Set();
    for (const group of this.groups) {
      const [known, passing] = [new Set<string>(), new Set<string>()];
      const look = ({ id, items, inside }: Choice, above: boolean) => {
        const now = this.marks.get(id) ?? above;
        for (const item of items) {
          known.add(item);
          if (now) passing.add(item);
        }
        for (const one of inside ?? []) look(one, now);
      };
      const all = this.marks.get(group.id) ?? true;
      for (const choice of group.choices) look(choice, all);
      for (const item of known) {
        this.all.add(item);
        if (!passing.has(item)) this.out.add(item);
      }
    }
    this.draw();
  }

  /** Each row that has something, and whether that is ticked. */
  private rows(): [Choice, State][] {
    const rows: [Choice, State][] = [];
    const look = (choice: Choice, above: boolean): Set<boolean> => {
      const now = this.marks.get(choice.id) ?? above;
      const found = new Set<boolean>(choice.items.length ? [now] : []);
      const at = rows.length;
      for (const one of choice.inside ?? []) for (const state of look(one, now)) found.add(state);
      if (found.size) rows.splice(at, 0, [choice, found.size > 1 ? "some" : found.has(true) ? "on" : "off"]);
      return found;
    };
    for (const group of this.groups) look(asChoice(group), true);
    return rows;
  }

  /** `path` leads from the group down to the row. */
  private tick(path: Choice[], to: boolean) {
    this.forget(path.at(-1)!);
    const above = path.slice(0, -1).reduce((now, { id }) => this.marks.get(id) ?? now, true);
    if (above !== to) this.marks.set(path.at(-1)!.id, to);
    this.tell();
  }

  private only(path: Choice[]) {
    this.forget(path[0]);
    this.marks.set(path[0].id, false);
    this.marks.set(path.at(-1)!.id, true);
    this.tell();
  }

  private forget({ id, inside }: Choice) {
    this.marks.delete(id);
    for (const one of inside ?? []) this.forget(one);
  }

  private tell() {
    this.keep();
    this.changed();
  }

  // ---- what is seen ------------------------------------------------------------------------

  private draw() {
    const { isOn } = this;
    const { filter: t } = texts;
    const words = isOn ? t.some(this.shown, this.total) : t.name;
    this.button.replaceChildren(icon("filter"), ...(this.options.small ? [] : [make("span", words)]));
    this.button.classList.toggle("on", isOn);
    this.button.title = isOn ? t.someHelp(this.shown, this.total) : t.help;
    this.button.setAttribute("aria-label", isOn ? `${t.name}: ${this.button.title}` : t.name);
    this.button.setAttribute("aria-expanded", String(!!this.panel));
    // With nothing to choose between, it would only be in the way.
    this.button.hidden = !isOn && !this.groups.some(isChoice);
    if (!this.panel) return;
    if (this.button.hidden) this.close();
    else this.fill(this.panel);
  }

  private open() {
    const panel = (this.panel = make("div", "", "filter-list"));
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", texts.filter.name);
    // What is ticked only in part is seen at once.
    for (const [{ id }, state] of this.rows()) if (state === "some") this.unfolded.add(id);
    this.draw();
    // What is open as a dialog lies over everything else.
    this.lay();
    this.stand();
    addEventListener("pointerdown", this.outside, true);
    addEventListener("keydown", this.keys, true);
    addEventListener("resize", this.close);
  }

  /** Puts the open list over the dialog or the window. A dialog that is filled anew, as the
   * trash is after each choice, has lost it. */
  lay() {
    const { panel } = this;
    if (!panel || panel.isConnected) return;
    (this.button.closest("dialog") ?? document.body).append(panel);
    panel.querySelector("input")?.focus({ preventScroll: true });
  }

  readonly close = () => {
    const { panel } = this;
    if (!panel) return;
    this.panel = undefined;
    const had = panel.contains(document.activeElement);
    panel.remove();
    removeEventListener("pointerdown", this.outside, true);
    removeEventListener("keydown", this.keys, true);
    removeEventListener("resize", this.close);
    this.button.setAttribute("aria-expanded", "false");
    if (had && this.button.isConnected) this.button.focus({ preventScroll: true });
  };

  private readonly outside = (event: Event) => {
    const at = event.target as Node;
    // The button closes it by itself.
    if (!this.panel?.contains(at) && !this.button.contains(at)) this.close();
  };
  private readonly keys = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };

  /** Under the button, and whole in the window. */
  private stand() {
    const { panel } = this;
    if (!panel) return;
    const { left, bottom } = this.button.getBoundingClientRect();
    const top = Math.min(bottom + GAP, innerHeight - 260);
    panel.style.top = `${top}px`;
    panel.style.maxHeight = `${innerHeight - top - 2 * GAP}px`;
    panel.style.left = `${Math.max(GAP, Math.min(left, innerWidth - panel.offsetWidth - GAP))}px`;
  }

  /** Draws the rows anew. Whoever works with the keyboard stays where they were. */
  private fill(panel: HTMLElement) {
    const focused = panel.contains(document.activeElement) ? (document.activeElement as HTMLElement) : undefined;
    const [at, what] = [focused?.closest<HTMLElement>("[data-choice]")?.dataset.choice, focused?.className];
    const top = panel.querySelector(".rows")?.scrollTop ?? 0;
    const states = new Map(this.rows().map(([{ id }, state]) => [id, state]));
    const rows = make("div", "", "rows");
    for (const group of this.groups.filter((g) => isChoice(g) || (states.get(g.id) ?? "on") !== "on")) {
      const area = make("fieldset");
      area.append(...this.rowsOf([asChoice(group)], states));
      rows.append(area);
    }
    const foot = make("div", "", "filter-foot");
    const reset = button(texts.filter.showAll, () => {
      this.marks.clear();
      this.tell();
    }, "reset");
    reset.disabled = !this.isOn;
    foot.append(make("small", texts.filter.shown(this.shown, this.total)), reset);
    panel.replaceChildren(rows, foot);
    rows.scrollTop = top;
    if (!focused) return;
    const row = at && panel.querySelector(`[data-choice="${CSS.escape(at)}"]`);
    const again = row && ([...row.querySelectorAll<HTMLElement>("input, button")].find((e) => e.className === what) ?? row.querySelector("input"));
    (again || panel.querySelector("input"))?.focus({ preventScroll: true });
  }

  private rowsOf(path: Choice[], states: Map<string, State>): HTMLElement[] {
    const choice = path.at(-1)!;
    const { id, name, look, inside = [], head } = choice;
    const state = states.get(id);
    if (!state) return [];
    const { filter: t } = texts;
    const depth = path.length - 1;
    const row = make("div", "", depth ? "row" : "row all");
    row.dataset.choice = id;
    row.style.setProperty("--depth", String(depth));
    if (look) paint(row, look);
    const label = make("label");
    const box = make("input");
    box.type = "checkbox";
    box.checked = state === "on";
    box.indeterminate = state === "some";
    box.onchange = () => this.tick(path, state !== "on");
    label.append(box, ...(look ? [icon(look.sign)] : []), make("span", name), make("small", String(itemsIn(choice).size)));
    const below = depth ? inside.filter((one) => states.has(one.id)) : [];
    const open = this.unfolded.has(id);
    if (below.length) {
      const fold = button("", () => {
        if (!this.unfolded.delete(id)) this.unfolded.add(id);
        this.draw();
      }, "unfold");
      fold.append(icon("forward"));
      fold.title = (open ? texts.fold : texts.unfold)(name);
      fold.setAttribute("aria-label", fold.title);
      fold.setAttribute("aria-expanded", String(open));
      row.append(fold);
    }
    row.append(label);
    if (depth) {
      const only = button(t.only, () => this.only(path), "only");
      only.title = t.onlyThis(name);
      only.setAttribute("aria-label", only.title);
      row.append(only);
    }
    const next = depth ? (open ? below : []) : inside;
    return [...(head ? [make("h4", head)] : []), row, ...next.flatMap((one) => this.rowsOf([...path, one], states))];
  }
}

const asChoice = ({ id, name, choices }: Group): Choice => ({ id, name, items: [], inside: choices });
/** Whether there is anything to choose between. */
const isChoice = ({ choices }: Group) => choices.filter((c) => itemsIn(c).size).length > 1 || choices.some((c) => (c.inside ?? []).some((i) => itemsIn(i).size));

// ---- by what -----------------------------------------------------------------------------------

/** Each thing with the record it is about, if it is about one. */
export type About = Iterable<readonly [item: string, record: string | null | undefined]>;

const PLAIN: Look = { color: "plain", sign: "page" };

/** By the categories of records: first those of the campaign, then those of its world. */
export function byHeading({ categories, campaign, name, records }: Pick<Overview, "categories" | "campaign" | "name" | "records">, about: About, more: Choice[] = []): Group {
  const known = new Set(records.map((r) => r.id));
  const of = new Map<string, string[]>();
  const [lost, without]: string[][] = [[], []];
  for (const [item, record] of about) {
    if (!record || !known.has(record)) lost.push(item);
    else of.set(record, [...(of.get(record) ?? []), item]);
  }
  const filed = new Set<string>();
  const inside = (parent: string | null): Choice[] =>
    categories
      .filter((c) => (c.parent ?? null) === parent)
      .map(({ id, name, records: held }) => {
        for (const record of held) filed.add(record);
        const look = lookOfCategory(id);
        return { id: `heading ${id}`, name, look: parent ? { ...look, sign: "folder" as const } : look, items: held.flatMap((r) => of.get(r) ?? []), inside: inside(id) };
      });
  const top = inside(null);
  const own = new Set(categories.filter((c) => c.own).map((c) => `heading ${c.id}`));
  const isUsed = (c: Choice) => itemsIn(c).size > 0;
  const mine = top.filter((c) => own.has(c.id));
  const worlds = top.filter((c) => !own.has(c.id));
  const heads = !!campaign && mine.some(isUsed) && worlds.some(isUsed);
  if (heads) {
    mine.find(isUsed)!.head = name;
    worlds.find(isUsed)!.head = texts.fromWorld(campaign.world.name);
  }
  for (const [record, items] of of) if (!filed.has(record)) without.push(...items);
  const t = texts.filter;
  const last: Choice[] = [
    { id: "no heading", name: texts.withoutCategory, look: PLAIN, items: without },
    { id: "no record", name: t.withoutPage, look: PLAIN, items: lost },
    ...more,
  ];
  if (heads) for (const one of last) if (isUsed(one) && !one.head) { one.head = t.others; break; }
  return { id: "headings", name: t.allHeadings, choices: [...mine, ...worlds, ...last] };
}

/** By something that each thing has only one of, in the order of `names`. */
export function byKind(id: string, all: string, names: Iterable<readonly [kind: string, name: string, look?: Look]>, items: Iterable<readonly [item: string, kind: string]>): Group {
  const of = new Map<string, string[]>();
  for (const [item, kind] of items) of.set(kind, [...(of.get(kind) ?? []), item]);
  return { id, name: all, choices: [...names].map(([kind, name, look]) => ({ id: `${id} ${kind}`, name, look, items: of.get(kind) ?? [] })) };
}

/** The button on a page, above what it leaves out. */
export function filterLine(filter: Filter): HTMLElement {
  const line = make("div", "", "filter-line");
  line.append(filter.button);
  return line;
}
