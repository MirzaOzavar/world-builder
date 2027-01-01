// The plan of a session and playing it: its steps on the left, the open one on the page,
// and what happened on the right. All of it belongs to the session alone. A name that
// exists is linked, and any other is a card that no record knows.
import { AtNames, type AtOptions } from "./at-names";
import { linkNamesButton } from "./linking";
import { backend, smallImageUrl, type CardKind, type CombatRow, type Happening, type Overview, type Plan, type PlanAct, type PlanCard, type PlanStep, type Progress } from "./backend";
import "./session.css";
import { $, ask, askName, bin, button, make, menu } from "./dom";
import { SectionEditor } from "./editor";
import { recordChoices, type FieldsOptions } from "./fields";
import { plainText } from "./history";
import { icon, lookOf, paint, type Look } from "./look";
import { enlarge } from "./pictures";
import { roman, stepsIn, type NewStep } from "./plan-text";
import { leads } from "./preview";
import { partsOf } from "./record-links";
import { wordsIn } from "./results";
import { secretsOfSession } from "./secrets";
import { texts } from "./texts";
import { offerUndo } from "./undo";

type Tell = {
  overview: () => Overview;
  openRecord: (id: string) => void;
  openCombat: (id: string) => void;
  print: (session: string) => void;
  /** Shows a session, or a step of it. */
  show: (session?: string, step?: string) => void;
  newSession: () => void;
  run: (work: Promise<unknown>) => void;
  /** Runs a change of something else, then shows everything anew. */
  change: (work: () => Promise<unknown>) => void;
  onState: (state: "saving" | "saved") => void;
  /** Finds names of records in texts that could be links. */
  linkNames: (editors: SectionEditor[]) => void;
  onError: (error: unknown) => void;
};

type Session = NonNullable<Overview["campaign"]>["sessions"][number];

const LOOKS: Record<CardKind, Look> = {
  person: { color: "people", sign: "person" },
  place: { color: "place", sign: "village" },
  item: { color: "economy", sign: "treasure" },
  encounter: { color: "war", sign: "swords" },
  clue: { color: "cosmos", sign: "search" },
  other: { color: "plain", sign: "page" },
};
const KINDS = Object.keys(LOOKS) as CardKind[];
type Group = keyof typeof texts.cardGroups;
const GROUP: Record<CardKind, Group> = {
  person: "people",
  place: "places",
  encounter: "encounters",
  clue: "encounters",
  item: "others",
  other: "others",
};
const DEEPEST = 2;
/** So far to the side a step is dragged to stand one level deeper or higher. */
const SIDEWAYS = 26;
/** How near the edge a dragged step scrolls the list, and how fast. */
const EDGE = 40;
const SCROLL = 9;

const letters = (text: string) => text.trim().toLocaleLowerCase("tr");

// ---- which session is shown -----------------------------------------------------------

const lastSession = () => `session of ${backend.openPlace()}`;
const lastStep = (session: string) => `step of ${session}`;

/** The one that was asked for or shown last, else the next that is planned, else the
 * latest. */
export function chooseSession(overview: Overview, wanted?: string): string | undefined {
  // The latest first.
  const sessions = overview.campaign?.sessions ?? [];
  const known = (id: string | null | undefined) => sessions.find((s) => s.record === id)?.record;
  const planned = sessions.filter((s) => s.progress === "planned").at(-1);
  return known(wanted) ?? known(localStorage.getItem(lastSession())) ?? planned?.record ?? sessions[0]?.record;
}

/** What stands on the left and on the page while a campaign has no session. */
export function noSession(newSession: () => void) {
  const page = [make("h1", texts.sessionSide), make("p", texts.noSessionYet), button(texts.newSession, newSession, "main")];
  $("plan").replaceChildren(make("p", texts.noSessions, "hint"), button(texts.newSession, newSession));
  return page;
}

// ---- one session -----------------------------------------------------------------------

/** The session that is open. What stays on the screen stays the same elements, so that
 * a word that is being typed is not disturbed by what happens elsewhere. */
export class Table {
  /** The step that is open, or none for the whole session. */
  private step: string | undefined;
  private combats: CombatRow[] = [];
  private last: Promise<unknown> = Promise.resolve();

  // On the left.
  private readonly list = make("ol", "", "steps-of-plan");
  private readonly choice = make("select");
  private readonly title = make("h2");
  private readonly whole = button(texts.wholeSession, () => tellStep(this, undefined), "whole");
  private readonly left: HTMLElement[];
  private readonly rows = new Map<string, Row>();

  // On the page.
  private editor: SectionEditor | undefined;
  private readonly head = make("div", "", "head");
  private readonly where = make("p", "", "where");
  private readonly groups = make("div", "", "groups");
  private readonly secrets = make("div");
  private readonly adding = make("form", "", "add-card");
  private readonly known = make("datalist");
  private readonly cards = new Map<string, Card>();

  // On the right.
  private readonly lines = make("ol", "", "lines");
  private readonly at = make("p", "", "at");
  private readonly right: HTMLElement[];

  constructor(
    private plan: Plan,
    readonly tell: Tell,
  ) {
    this.choice.setAttribute("aria-label", texts.chooseSession);
    this.choice.onchange = () => {
      const to = this.choice.value;
      this.choice.value = this.id;
      if (to) tell.show(to);
      else tell.newSession();
    };
    const add = make("input", "", "add-step");
    add.placeholder = texts.addStep;
    add.title = texts.addStepHelp;
    add.setAttribute("aria-label", texts.addStep);
    const at = new AtNames(add, this.linking);
    const addAll = (text: string, atEnd = true) => {
      const steps = stepsIn(text).map(([name, level]): NewStep => [at.written(name), level]);
      if (!steps.length) return;
      // A single line with a dash goes under the last one.
      if (atEnd && steps.length === 1 && /^\s*[-–—]\s/.test(text)) steps[0][1] = Math.max(1, this.plan.steps.at(-1)?.level ?? 0);
      this.act({ do: "add_steps", after: null, steps }, (ids) => {
        this.rows.get(ids.at(-1)!)?.element.scrollIntoView({ block: "nearest" });
      });
    };
    const form = make("form");
    form.append(add);
    form.onsubmit = (event) => {
      event.preventDefault();
      addAll(add.value);
      at.clear();
    };
    add.onpaste = (event) => {
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!text.trim().includes("\n")) return;
      event.preventDefault();
      addAll(text, false);
    };
    const page = button("", () => tell.openRecord(this.id), "page");
    page.append(icon("page"));
    page.title = texts.sessionPage;
    page.setAttribute("aria-label", texts.sessionPage);
    const name = make("div", "", "name");
    name.append(this.title, page);
    this.left = [this.choice, name, this.whole, this.list, form, make("p", texts.planHelp, "hint")];

    this.setUpAdding();

    const line = make("input");
    line.placeholder = texts.writeLine;
    line.setAttribute("aria-label", texts.writeLine);
    const write = make("form");
    write.append(line);
    write.onsubmit = (event) => {
      event.preventDefault();
      const text = line.value.trim();
      if (!text) return;
      line.value = "";
      this.act({ do: "add_happening", step: this.open?.id ?? null, text }, () => {
        this.lines.scrollTop = this.lines.scrollHeight;
      });
    };
    this.right = [write, this.at, this.lines];
  }

  private get linking(): AtOptions {
    const { tell } = this;
    return { records: () => tell.overview().records, recordAdded: () => tell.change(async () => {}), onError: tell.onError };
  }

  /** The record of the session. */
  get id() {
    return this.plan.session;
  }
  get name() {
    return this.session?.name ?? texts.sessionSide;
  }
  private get session(): Session | undefined {
    return this.tell.overview().campaign?.sessions.find((s) => s.record === this.id);
  }
  private get open(): PlanStep | undefined {
    return this.plan.steps.find((s) => s.id === this.step);
  }
  get openStep() {
    return this.open?.id;
  }
  get editors() {
    return this.editor ? [this.editor] : [];
  }

  // ---- changes ----------------------------------------------------------------------

  /** One after the other, so that an earlier answer never replaces a later one. */
  act(act: PlanAct, then?: (ids: string[]) => void) {
    this.tell.onState("saving");
    const work = this.last.then(async () => {
      const { plan, ids } = await backend.actInSession(this.id, act);
      this.plan = plan;
      this.draw();
      this.tell.onState("saved");
      then?.(ids);
    });
    // What was refused is shown as it is, and does not stop what comes after it.
    this.last = work.catch(() => this.draw());
    return this.tell.run(work);
  }

  /** Finishes the notes that are being written, and waits for everything to be saved. */
  async save() {
    for (const card of this.cards.values()) card.finish();
    await this.last;
  }

  /** Shows what was changed elsewhere. Tells whether the session is still there. */
  receive(): Promise<boolean> {
    const work = this.last.then(async () => {
      const [{ plan }, combats] = await Promise.all([backend.actInSession(this.id, { do: "look" }), backend.combats()]);
      this.plan = plan;
      this.combats = combats;
      this.draw();
    });
    this.last = work.catch(() => {});
    return work.then(
      () => true,
      () => false,
    );
  }

  // ---- what is shown ------------------------------------------------------------------

  /** Opens a step, the one that was open last, or the first that was not played yet.
   * Null is the whole session. Gives back the page. */
  choose(step: string | null | undefined): HTMLElement[] {
    const { steps } = this.plan;
    const known = (id: string | null) => steps.find((s) => s.id === id)?.id;
    const last = localStorage.getItem(lastStep(this.id));
    const next = steps.find((s) => s.progress === "planned") ?? steps.at(-1);
    this.step = step === null ? undefined : (known(step ?? null) ?? (last === "" ? undefined : (known(last) ?? next?.id)));
    localStorage.setItem(lastStep(this.id), this.step ?? "");
    localStorage.setItem(lastSession(), this.id);
    const { open, tell } = this;
    this.cards.clear();
    this.groups.replaceChildren();
    this.editor =
      open &&
      new SectionEditor(
        { id: open.id, title: texts.stepText, text: open.text },
        {
          records: () => tell.overview().records,
          openRecord: tell.openRecord,
          recordAdded: () => tell.change(async () => {}),
          onState: tell.onState,
          onError: tell.onError,
        },
        {
          save: async (text) => {
            // In line with the rest, so that no earlier answer brings an earlier text.
            const work = this.last.then(async () => {
              const change = { what: "text", to: text } as const;
              ({ plan: this.plan } = await backend.actInSession(this.id, { do: "change_step", step: open.id, change }));
            });
            this.last = work.catch(() => {});
            await work;
            return open.id;
          },
        },
      );
    this.draw();
    const page = make("div", "", "step-page");
    page.append(
      this.where,
      this.head,
      ...(this.editor ? [this.editor.element, this.linkNames(this.editor)] : steps.length ? [] : [make("p", texts.noSteps, "hint")]),
      this.groups,
      this.adding,
      this.known,
      this.secrets,
    );
    return [page];
  }

  private linkNames(editor: SectionEditor): HTMLElement {
    const adds = make("div", "", "adds");
    adds.append(linkNamesButton(() => this.tell.linkNames([editor])));
    return adds;
  }

  /** What stands beside the page. */
  get beside() {
    return this.right;
  }

  /** The step under which another one stands, with its number. */
  private topOf(step: PlanStep): { number: string; step: PlanStep } {
    const { steps } = this.plan;
    let number = 0;
    let top = step;
    for (const one of steps) {
      if (!one.level) {
        number++;
        top = one;
      }
      if (one.id === step.id) break;
    }
    return { number: roman(number), step: top };
  }

  private draw() {
    this.drawLeft();
    this.drawPage();
    this.drawLines();
  }

  private drawLeft() {
    const sessions = this.tell.overview().campaign?.sessions ?? [];
    this.choice.replaceChildren(
      ...sessions.map((s) => new Option(`${texts.session(s.number)}, ${texts.progress[s.progress]}: ${s.name}`, s.record, false, s.record === this.id)),
      new Option(`${texts.newSession}…`, ""),
    );
    this.title.textContent = this.name;
    this.whole.setAttribute("aria-current", String(!this.step));
    const { steps } = this.plan;
    keep(this.rows, steps);
    let number = 0;
    const rows = steps.map((step) => {
      if (!step.level) number++;
      let row = this.rows.get(step.id);
      if (!row) this.rows.set(step.id, (row = new Row(step, this)));
      row.draw(step, step.level ? "" : roman(number), step.id === this.step);
      return row.element;
    });
    arrange(this.list, rows);
    const area = $("plan");
    if (this.left.some((part) => part.parentElement !== area)) area.replaceChildren(...this.left);
  }

  private drawPage() {
    const { open, tell } = this;
    if (!open) {
      const session = this.session;
      const state = session ? [texts.session(session.number), texts.progress[session.progress]].join(" · ") : "";
      this.where.textContent = state;
      this.head.replaceChildren(make("h1", this.name), menu([this.printing()]));
    } else {
      this.editor?.receive(open.text);
      const top = this.topOf(open);
      this.where.textContent = open.level ? `${top.number}. ${top.step.name}` : texts.step(top.number);
      const played = button(texts.played, () => this.tick(open), "played");
      played.prepend(icon("check"));
      played.setAttribute("aria-pressed", String(open.progress === "happened"));
      const rename = () => {
        const input = askName(texts.newNameFor(open.name), texts.rename, "", (name) => {
          const to = names.written(name);
          if (to !== open.written) this.act({ do: "change_step", step: open.id, change: { what: "name", to } });
        });
        const names = new AtNames(input, this.linking);
        names.show(open.written);
        input.select();
      };
      const under = () => {
        const input = askName(texts.addStepUnder, texts.add, "", (name) => {
          const [step] = stepsIn(name);
          this.act({ do: "add_steps", after: open.id, steps: [[names.written(step?.[0] ?? name), Math.min(open.level + 1, DEEPEST)]] });
        });
        const names = new AtNames(input, this.linking);
      };
      const at = this.plan.steps.indexOf(open);
      const deeper = button(texts.stepUnder, () => this.setLevel(open.id, open.level + 1));
      deeper.disabled = !this.mayStand(at, open.level + 1);
      const out = button(texts.stepOut, () => this.setLevel(open.id, open.level - 1));
      out.disabled = !open.level;
      const heading = make("h1");
      heading.append(
        ...this.nameOfStep(open, (record, words) => button(words, () => tell.openRecord(record), "leads")),
      );
      this.head.replaceChildren(
        heading,
        played,
        bin(texts.deleteThis(open.name), () => this.remove(open)),
        menu([button(texts.rename, rename), button(texts.addStepUnder, under), deeper, out, this.printing(), button(texts.delete, () => this.remove(open))]),
      );
    }
    this.drawCards();
    const input = this.adding.querySelector("input")!;
    input.placeholder = texts.addCard;
    const { records } = tell.overview();
    const names = new Set([...records.map((r) => r.name), ...this.combats.map((c) => c.name)]);
    const offered = JSON.stringify([...names]);
    // With a large world this is a long list.
    if (this.known.dataset.of !== offered) {
      this.known.replaceChildren(...[...names].map((name) => new Option(name, name)));
      this.known.dataset.of = offered;
    }
    const linked = this.plan.cards.filter((c) => !c.step || c.step === this.step || !open).flatMap((c) => c.record ?? []);
    const options = { overview: tell.overview, openRecord: tell.openRecord, change: tell.change } as FieldsOptions;
    this.secrets.replaceChildren(...secretsOfSession(this.id, linked, options));
  }

  private printing = () => button(texts.printing.session, () => this.tell.print(this.id));

  private drawCards() {
    const { step } = this;
    // On the page of a step, what is for the whole session comes after its own.
    const shown = this.plan.cards.filter((c) => (step ? !c.step || c.step === step : !c.step));
    keep(this.cards, shown);
    const own = shown.filter((c) => c.step === (step ?? null));
    const parts: HTMLElement[] = [];
    const part = (key: string, title: string, cards: PlanCard[]) => {
      if (!cards.length) return;
      let area = [...this.groups.children].find((g) => (g as HTMLElement).dataset.group === key) as HTMLElement | undefined;
      if (!area) {
        area = make("section");
        area.dataset.group = key;
        area.append(make("h2", title), make("div", "", "cards"));
      }
      const elements = cards.map((card) => {
        let now = this.cards.get(card.id);
        if (!now) this.cards.set(card.id, (now = new Card(card, this)));
        now.draw(card);
        return now.element;
      });
      arrange(area.lastElementChild as HTMLElement, elements);
      parts.push(area);
    };
    for (const [group, title] of Object.entries(texts.cardGroups)) {
      part(group, title, own.filter((c) => GROUP[c.what] === group));
    }
    if (step) part("whole", texts.forWholeSession, shown.filter((c) => !c.step));
    arrange(this.groups, parts);
  }

  private drawLines() {
    const { happenings, cards, steps } = this.plan;
    this.at.textContent = happenings.length ? "" : texts.noLines;
    this.at.hidden = !!happenings.length;
    const byName = new Map(cards.map((c) => [letters(c.name), c]));
    const find = wordsIn(cards.map((c) => c.name));
    const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
    const day = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });
    let before = "";
    const rows = happenings.flatMap((line) => {
      const step = steps.find((s) => s.id === line.step);
      const row = this.line(line, find, byName);
      const top = step && this.topOf(step);
      const when = make("small", [time.format(line.written), step && (step.level ? `${top!.number}, ${step.name}` : `${top!.number}`)].filter(Boolean).join(", "));
      if (step) when.title = step.level ? `${top!.step.name} › ${step.name}` : step.name;
      row.append(when);
      const now = day.format(line.written);
      const heads = now === before ? [] : [make("li", now, "day")];
      before = now;
      return [...heads, row];
    });
    const atEnd = this.lines.scrollTop + this.lines.clientHeight >= this.lines.scrollHeight - 4;
    this.lines.replaceChildren(...rows);
    if (atEnd) this.lines.scrollTop = this.lines.scrollHeight;
  }

  /** A line with the names of cards in it, which lead to their pages. */
  private line(line: Happening, find: RegExp | undefined, byName: Map<string, PlanCard>): HTMLElement {
    const row = make("li");
    const said = make("p");
    let end = 0;
    for (const { 0: word, index } of find ? line.text.matchAll(find) : []) {
      const card = byName.get(letters(word));
      if (!card) continue;
      said.append(line.text.slice(end, index), this.nameOf(card, word));
      end = index + word.length;
    }
    said.append(line.text.slice(end));
    const edit = button("", () => {
      askName(texts.editLine, texts.change, line.text, (text) => this.act({ do: "change_happening", happening: line.id, text }));
    }, "edit");
    edit.append(icon("note"));
    edit.title = texts.editLine;
    edit.setAttribute("aria-label", texts.editLine);
    const gone = bin(texts.deleteThis(line.text), () =>
      this.act({ do: "remove", id: line.id }, (ids) => offerUndo(texts.lineDeleted, () => this.act({ do: "bring_back", ids }))),
    );
    row.append(said, edit, gone);
    return row;
  }

  /** The name of a card: a way to its page if it has one. */
  nameOf(card: PlanCard, text = card.name): HTMLElement {
    const { record, combat } = card;
    if (record) return paint(leads(record, button(text, () => this.tell.openRecord(record), "leads")), lookOf(record));
    if (combat) return paint(button(text, () => this.tell.openCombat(combat.id), "leads"), LOOKS.encounter);
    return make("span", text, "light");
  }

  /** The name of a step, with what leads to the records in it. Of one that was deleted
   * only the words are left. */
  nameOfStep(step: PlanStep, link: (record: string, words: string) => HTMLElement): (Node | string)[] {
    const known = new Set(this.tell.overview().records.map((r) => r.id));
    return partsOf(step.written).map(({ words, record }) =>
      record && known.has(record) ? paint(leads(record, link(record, words)), lookOf(record)) : words,
    );
  }

  // ---- steps ----------------------------------------------------------------------------

  tick(step: PlanStep) {
    const to: Progress = step.progress === "happened" ? "planned" : "happened";
    this.act({ do: "change_step", step: step.id, change: { what: "progress", to } });
  }

  remove(step: PlanStep) {
    const wasOpen = this.step;
    this.act({ do: "delete_step", step: step.id }, (ids) => {
      const back = () =>
        this.act({ do: "bring_back", ids }, () => {
          if (wasOpen && ids.includes(wasOpen)) this.tell.show(this.id, wasOpen);
        });
      offerUndo(texts.stepDeleted(step.name, ids.length - 1), back);
      if (wasOpen && ids.includes(wasOpen)) {
        localStorage.removeItem(lastStep(this.id));
        this.tell.show(this.id);
      }
    });
  }

  /** The place after a step and all that stands under it. */
  private endOf(at: number) {
    const { steps } = this.plan;
    let end = at + 1;
    while (end < steps.length && steps[end].level > steps[at].level) end++;
    return end;
  }

  private mayStand(at: number, level: number) {
    const before = this.plan.steps[at - 1];
    return level >= 0 && level <= DEEPEST && (!level || (!!before && level <= before.level + 1));
  }

  setLevel(step: string, level: number) {
    const at = this.plan.steps.findIndex((s) => s.id === step);
    if (this.mayStand(at, level)) this.act({ do: "set_level", step, level });
  }

  /** Moves a step over the one before it, or under the next one, with all under it. */
  nudge(step: string, by: 1 | -1) {
    const { steps } = this.plan;
    const at = steps.findIndex((s) => s.id === step);
    const { level } = steps[at];
    const end = this.endOf(at);
    if (by > 0) {
      if (end >= steps.length) return;
      // Over all that stands under that one, unless it is where this one goes deeper.
      const to = steps[end].level === level ? this.endOf(end) - 1 : end;
      return this.act({ do: "move_step", step, after: steps[to].id });
    }
    if (!at) return;
    let to = at - 1;
    while (to > 0 && steps[to].level > level) to--;
    this.act({ do: "move_step", step, after: steps[to - 1]?.id ?? null });
  }

  /** Follows the pointer until it is let go. A line shows where the step will stand. */
  drag(step: PlanStep, handle: HTMLElement, down: PointerEvent) {
    const { list } = this;
    const { steps } = this.plan;
    const at = steps.indexOf(step);
    const moved = new Set(steps.slice(at, this.endOf(at)).map((s) => s.id));
    const others = steps.filter((s) => !moved.has(s.id));
    const rowOf = (s: PlanStep) => this.rows.get(s.id)!.element;
    let { clientX: x, clientY: y } = down;
    let going = true;
    let place = -1;
    let far = false;
    handle.setPointerCapture(down.pointerId);
    for (const id of moved) this.rows.get(id)!.element.classList.add("dragged");
    const level = () => {
      const wanted = step.level + Math.trunc((x - down.clientX) / SIDEWAYS);
      const most = place > 0 ? others[place - 1].level + 1 : 0;
      return Math.max(0, Math.min(wanted, most, DEEPEST));
    };
    const look = () => {
      const found = others.findIndex((s) => {
        const { top, height } = rowOf(s).getBoundingClientRect();
        return y < top + height / 2;
      });
      place = found < 0 ? others.length : found;
      list.style.setProperty("--to", String(level()));
      others.forEach((s, i) => {
        rowOf(s).classList.toggle("before", i === place);
        rowOf(s).classList.toggle("after", i === others.length - 1 && place === others.length);
      });
    };
    const scroll = () => {
      if (!going) return;
      const { top, bottom } = list.getBoundingClientRect();
      if (y < top + EDGE) list.scrollTop -= SCROLL;
      else if (y > bottom - EDGE) list.scrollTop += SCROLL;
      if (far) look();
      requestAnimationFrame(scroll);
    };
    const end = (event: PointerEvent) => {
      going = false;
      handle.onpointermove = handle.onpointerup = handle.onpointercancel = null;
      for (const s of steps) this.rows.get(s.id)?.element.classList.remove("dragged", "before", "after");
      if (event.type !== "pointerup" || !far) return;
      const after = others[place - 1]?.id ?? null;
      const to = level();
      if (after !== (steps[at - 1]?.id ?? null)) this.act({ do: "move_step", step: step.id, after });
      if (to !== step.level) this.act({ do: "set_level", step: step.id, level: to });
    };
    handle.onpointermove = (event) => {
      ({ clientX: x, clientY: y } = event);
      // A hand that trembles moves nothing.
      far ||= Math.hypot(x - down.clientX, y - down.clientY) > 5;
      if (far) look();
    };
    handle.onpointerup = handle.onpointercancel = end;
    requestAnimationFrame(scroll);
  }

  // ---- cards ----------------------------------------------------------------------------

  private setUpAdding() {
    const input = make("input");
    input.setAttribute("aria-label", texts.addCard);
    input.title = texts.addCard;
    this.known.id = `names-${crypto.randomUUID()}`;
    input.setAttribute("list", this.known.id);
    const kind = make("select");
    kind.title = texts.newCardIs;
    kind.setAttribute("aria-label", texts.newCardIs);
    kind.append(...KINDS.map((k) => new Option(texts.cardKinds[k], k)));
    this.adding.append(input, kind, make("button", texts.add, "main"));
    this.adding.onsubmit = (event) => {
      event.preventDefault();
      const name = input.value.trim();
      if (!name) return;
      input.value = "";
      this.tell.run(this.add(name, kind.value as CardKind));
    };
  }

  private async add(name: string, kind: CardKind) {
    const step = this.open?.id ?? null;
    const records = this.tell.overview().records.filter((r) => letters(r.name) === letters(name) && r.id !== this.id);
    const combats = this.combats.filter((c) => letters(c.name) === letters(name));
    const add = (card: Extract<PlanAct, { do: "add_card" }>["card"]) => {
      $<HTMLDialogElement>("ask").close();
      this.act({ do: "add_card", step, card }, ([id]) => this.cards.get(id)?.element.scrollIntoView({ block: "nearest" }));
    };
    if (!records.length && !combats.length) return add({ add: "named", to: [kind, name] });
    if (records.length + combats.length === 1) {
      return add(records.length ? { add: "record", to: records[0].id } : { add: "combat", to: combats[0].id });
    }
    ask(texts.whichRecordHere(name), "", [
      ...(await recordChoices(records, (to) => add({ add: "record", to }))),
      ...combats.map((c) => {
        const option = button("", () => add({ add: "combat", to: c.id }), "option");
        option.append(make("strong", c.name), make("span", `${texts.foundKinds.combat}: ${texts.combatHas(c.players, c.enemies)}`));
        return option;
      }),
      button(texts.cancel, () => $<HTMLDialogElement>("ask").close()),
    ]);
  }

  /** What can be done with a card now and then. */
  menuOf(card: PlanCard): HTMLElement[] {
    const change = (change: Extract<PlanAct, { do: "change_card" }>["change"]) => () => this.act({ do: "change_card", card: card.id, change });
    const light = !card.record && !card.combat;
    const same = light ? this.tell.overview().records.find((r) => letters(r.name) === letters(card.name)) : undefined;
    const { step } = this;
    return [
      ...(same ? [button(texts.linkCard(same.name), change({ what: "record", to: same.id }))] : []),
      ...(light
        ? [button(texts.rename, () => askName(texts.newNameFor(card.name), texts.rename, card.name, (to) => change({ what: "name", to })()))]
        : []),
      ...(card.combat ? [] : KINDS.filter((k) => k !== card.what).map((k) => button(texts.cardIs(texts.cardKinds[k]), change({ what: "kind", to: k })))),
      ...(card.step ? [button(texts.cardForSession, change({ what: "step", to: null }))] : step ? [button(texts.cardForStep, change({ what: "step", to: step }))] : []),
    ];
  }

  removeCard(card: PlanCard) {
    this.act({ do: "remove", id: card.id }, (ids) => offerUndo(texts.cardRemoved(card.name), () => this.act({ do: "bring_back", ids })));
  }

  /** The first picture on the page of a linked record. */
  pictureOf(card: PlanCard): string | null {
    return this.tell.overview().records.find((r) => r.id === card.record)?.picture ?? null;
  }

  /** Whether a linked record is of the campaign alone. */
  chipOf(card: PlanCard): string {
    if (card.combat) return card.combat.round > 1 ? texts.combatRuns(card.combat.round) : texts.combatReady;
    if (!card.record) return texts.onlyHere;
    const standing = this.tell.overview().records.find((r) => r.id === card.record)?.standing;
    return standing === "own" || standing === "not_yet" ? texts.ofCampaign : texts.ofWorld;
  }
}

function tellStep(table: Table, step: string | undefined) {
  table.tell.show(table.id, step ?? "");
}

/** Forgets what is there no more. */
function keep<T extends { element: HTMLElement }>(shown: Map<string, T>, now: { id: string }[]) {
  const there = new Set(now.map((one) => one.id));
  for (const [id, one] of shown) {
    if (there.has(id)) continue;
    one.element.remove();
    shown.delete(id);
  }
}

/** Puts elements in this order, and touches only those that stand elsewhere, so that
 * none loses the cursor without need. */
function arrange(area: HTMLElement, elements: HTMLElement[]) {
  const there = new Set<Element>(elements);
  for (const old of [...area.children]) if (!there.has(old)) old.remove();
  elements.forEach((element, i) => {
    if (area.children[i] !== element) area.insertBefore(element, area.children[i] ?? null);
  });
}

/** A step in the list on the left. */
class Row {
  readonly element = make("li");
  private readonly tick = button("", () => this.table.tick(this.step), "tick");
  private readonly name = button("", () => {}, "name");
  private readonly handle = button("", () => {}, "handle");
  private readonly out = bin("", () => this.table.remove(this.step));

  constructor(
    private step: PlanStep,
    private readonly table: Table,
  ) {
    const { handle, name } = this;
    // A button in a button is not allowed, so a link in it is told by where the click is.
    name.onclick = (event) => {
      const record = (event.target as HTMLElement).closest<HTMLElement>("[data-leads]")?.dataset.leads;
      if (record) table.tell.openRecord(record);
      else tellStep(table, this.step.id);
    };
    this.tick.setAttribute("role", "checkbox");
    handle.append(icon("more"));
    handle.onpointerdown = (event) => {
      if (event.button) return;
      event.preventDefault();
      handle.focus();
      table.drag(this.step, handle, event);
    };
    handle.onkeydown = (event) => {
      const { id, level } = this.step;
      const does: Record<string, () => void> = {
        ArrowUp: () => table.nudge(id, -1),
        ArrowDown: () => table.nudge(id, 1),
        ArrowRight: () => table.setLevel(id, level + 1),
        ArrowLeft: () => table.setLevel(id, level - 1),
      };
      if (!does[event.key] || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      does[event.key]();
    };
    this.element.append(this.tick, this.name, handle, this.out);
  }

  draw(step: PlanStep, number: string, open: boolean) {
    this.step = step;
    const { element, tick, name, handle, out } = this;
    element.style.setProperty("--depth", String(step.level));
    element.classList.toggle("open", open);
    element.classList.toggle("played", step.progress === "happened");
    tick.setAttribute("aria-checked", String(step.progress === "happened"));
    tick.title = texts.tickStep(step.name);
    tick.setAttribute("aria-label", tick.title);
    const now = make("span");
    now.append(number ? `${number}. ` : "", ...this.table.nameOfStep(step, (_, words) => make("span", words, "link")));
    // A link that is the same stays, or its preview would come back after the click.
    if (now.innerHTML !== name.innerHTML) name.replaceChildren(...now.childNodes);
    // On a link its preview appears.
    name.title = name.querySelector(".link") ? "" : name.textContent!;
    name.setAttribute("aria-current", String(open));
    handle.title = texts.dragStep(step.name);
    handle.setAttribute("aria-label", handle.title);
    out.title = texts.deleteThis(step.name);
    out.setAttribute("aria-label", out.title);
  }
}

/** Somebody or something in the open step. */
class Card {
  readonly element = make("article", "", "plan-card");
  private readonly head = make("div", "", "of-card");
  private readonly says = make("p");
  private readonly about = make("textarea");
  private drawn = "";
  private stored = "";

  constructor(
    private card: PlanCard,
    private readonly table: Table,
  ) {
    const { about } = this;
    about.rows = 1;
    about.placeholder = texts.aboutCardHint;
    about.onblur = () => this.finish();
    about.oninput = () => this.fit();
    about.onkeydown = (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        about.blur();
      }
      if (event.key === "Escape") {
        about.value = this.stored;
        about.blur();
      }
    };
    this.element.append(this.head, this.says, about);
  }

  /** Stands at the left like a portrait, and opens large to be shown to the players. */
  private showPicture(picture: string | null, name: string) {
    const { element } = this;
    element.querySelector(".portrait")?.remove();
    element.classList.toggle("pictured", !!picture);
    if (!picture) return;
    const open = button("", () => enlarge({ image: picture, caption: name }), "portrait");
    open.title = texts.enlargePicture(name);
    open.setAttribute("aria-label", open.title);
    const image = make("img");
    image.src = smallImageUrl(picture);
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    // One that has not arrived on this computer yet leaves the card as it was.
    image.onerror = () => {
      open.remove();
      element.classList.remove("pictured");
    };
    open.append(image);
    element.prepend(open);
  }

  /** As high as what is written in it. */
  private fit() {
    const { about } = this;
    about.rows = Math.max(1, about.value.split("\n").length);
    if (!about.isConnected || !about.value) return;
    about.style.height = "auto";
    about.style.height = `${about.scrollHeight}px`;
  }

  finish() {
    const text = this.about.value.trim();
    if (text === this.stored) return;
    this.stored = text;
    this.table.act({ do: "change_card", card: this.card.id, change: { what: "about", to: text } });
  }

  draw(card: PlanCard) {
    this.card = card;
    const { element, about, table } = this;
    const typing = about === document.activeElement && about.value.trim() !== this.stored;
    if (!typing && about.value !== card.about) {
      about.value = card.about;
      requestAnimationFrame(() => this.fit());
    }
    this.stored = card.about;
    const chip = table.chipOf(card);
    const picture = table.pictureOf(card);
    const drawn = JSON.stringify([{ ...card, about: "" }, chip, picture, table.openStep, table.menuOf(card).length]);
    if (drawn === this.drawn) return;
    this.drawn = drawn;
    const light = !card.record && !card.combat;
    const look = card.record ? lookOf(card.record) : LOOKS[card.what];
    paint(element, look);
    element.classList.toggle("light", light);
    this.showPicture(picture, card.name);
    const { combat } = card;
    const name = make("div", "", "name");
    name.append(table.nameOf(card), make("small", chip, "chip"));
    this.head.replaceChildren(
      icon(light || combat ? LOOKS[card.what].sign : look.sign),
      name,
      menu(table.menuOf(card)),
      bin(texts.removeCard(card.name), () => table.removeCard(card)),
    );
    const says = combat ? texts.combatHas(combat.players, combat.enemies) : plainText(card.says).replace(/\s+/g, " ").trim();
    this.says.textContent = says;
    this.says.hidden = !says;
    about.setAttribute("aria-label", texts.aboutCard(card.name));
  }
}
