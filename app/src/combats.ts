// The fights of a campaign: a list of them, and the tracker in which one is played.
// The core decides about order, hit points and turns; this draws what it answers.
import { backend, type Combat, type CombatRow, type CombatStep, type Creature, type Fighter, type FighterChange, type Named, type RecordRow } from "./backend";
import "./combats.css";
import { askLink } from "./creature-link";
import { asKnown, askCreature, closeBeside, Creatures, finder, nothingYet, showBeside, shownBeside, signed } from "./creatures";
import { $, ask, askName, bin, button, make, menu, withIcon } from "./dom";
import { recordPicker } from "./fields";
import { icon } from "./look";
import { setting } from "./settings";
import { texts } from "./texts";
import { asOne, offerUndo } from "./undo";

type Tell = {
  records: () => RecordRow[];
  openRecord: (id: string) => void;
  /** Shows the list, or one fight. */
  show: (combat?: string) => void;
  run: (work: Promise<unknown>) => void;
  /** Asks which day it is in the campaign. */
  askDay: () => void;
  /** Says that something was saved. */
  saved: () => void;
};

const EXHAUSTION = "Exhaustion";
const MOST_LEVELS = 6;
const MOST_ENEMIES = 20;
/** How near the edge a dragged fighter scrolls the list, and how fast. */
const EDGE = 60;
const SCROLL = 12;

// ---- the list -------------------------------------------------------------------------

export function combatsPage(combats: CombatRow[], tell: Tell): HTMLElement[] {
  const list = make("ul", "", "combats");
  for (const combat of combats) {
    const entry = button("", () => tell.show(combat.id), "name");
    entry.append(
      make("strong", combat.name),
      make("small", `${texts.combatHas(combat.players, combat.enemies)} · ${texts.roundNow(combat.round)}`),
    );
    const rename = () =>
      askName(texts.newNameFor(combat.name), texts.rename, combat.name, (name) =>
        tell.run(backend.stepCombat(combat.id, { do: "rename", name }).then(() => tell.show())),
      );
    const row = make("li");
    row.append(icon("battle"), entry, button(texts.rename, rename), bin(texts.deleteThis(combat.name), () => deleteCombat(combat, tell)));
    list.append(row);
  }
  const add = button(
    texts.addCombat,
    () => askName(texts.combatName, texts.addCombat, "", (name) => tell.run(backend.addCombat(name).then(tell.show))),
    "main",
  );
  return [
    make("h1", texts.combats),
    ...(combats.length ? [] : [make("p", texts.noCombats)]),
    add,
    list,
  ];
}

/** Without a question, since it can be undone. */
function deleteCombat({ id, name }: Named, tell: Tell) {
  tell.run(
    backend.deleteCombat(id).then(() => {
      tell.show();
      offerUndo(texts.combatDeleted(name), () => tell.run(backend.bringBack(id).then(() => tell.show())));
    }),
  );
}

// ---- one fight --------------------------------------------------------------------------

type Cell = { input: HTMLInputElement; shown: string };
type Column = "initiative" | "name" | "armor" | "hp" | "max_hp" | "temp_hp";

const number = (n: number | null) => (n === null ? "" : String(n));
/** A whole number, nothing for an empty text, or `undefined` for anything else. */
const parse = (text: string): number | null | undefined => {
  if (!text) return null;
  return /^[+-]?\d{1,5}$/.test(text) ? Number(text) : undefined;
};

/** The fight that is open. Its rows stay the same elements, so that a word that is
 * being typed is not disturbed by what happens in another row. */
export class Tracker {
  readonly element = make("div", "", "tracker");
  private readonly rows = new Map<string, Row>();
  private readonly title = make("h1");
  private readonly list = make("ol", "", "fighters");
  private readonly round = make("span", "", "round");
  private readonly acting = make("span", "", "acting");
  private readonly next = button(texts.nextTurn, () => this.step({ do: "next_turn" }), "main");
  /** Puts the fight on the timeline, or opens it there. */
  private readonly told = withIcon(button("", () => this.tellOrOpen(), "told"), "timeline", texts.combatToTimeline);
  private readonly nobody = make("p", texts.emptyCombat, "nobody");
  private readonly adding = make("div", "", "adding");
  private readonly addAll = button(texts.addAllPlayers, () => this.addPlayers(this.combat.players.map((p) => p.id)));
  private readonly creatures = new Creatures();
  /** Shows anew what the search finds. */
  private found = () => {};
  private last: Promise<unknown> = Promise.resolve();
  /** While rows change places, a field that loses the cursor is not finished. */
  moving = false;

  constructor(
    private combat: Combat,
    private readonly tell: Tell,
  ) {
    const back = button("", () => tell.show(), "back");
    back.append(texts.toCombats);
    const head = make("div", "", "head");
    head.append(
      this.title,
      bin(texts.deleteThis(combat.name), () => deleteCombat(this.combat, tell)),
      menu([
        button(texts.rename, () =>
          askName(texts.newNameFor(this.combat.name), texts.rename, this.combat.name, (name) => this.step({ do: "rename", name })),
        ),
        button(texts.previousTurn, () => this.step({ do: "previous_turn" })),
        button(texts.startOver, () => this.askStartOver()),
        button(texts.delete, () => deleteCombat(this.combat, tell)),
      ]),
    );
    const add = withIcon(button("", () => this.toggleAdding(), "main add"), "plus", texts.addFighter);
    const bar = make("div", "", "bar");
    bar.append(add, this.addAll);
    this.adding.hidden = true;
    const { columns } = texts;
    const heads = make("div", "", "columns");
    heads.append(
      ...Object.entries(columns).map(([key, text]) => make("span", text, key)),
    );
    const turn = make("div", "", "turn");
    this.next.id = "next-turn";
    turn.append(this.round, this.acting, this.told, this.next);
    this.element.append(back, head, bar, this.adding, heads, this.list, this.nobody, turn);
    this.draw(combat);
    tell.run(this.learn());
  }

  /** Reads what the enemies can be, and shows it where it is needed. */
  private async learn() {
    await this.creatures.load();
    this.found();
    this.draw(this.combat);
    const open = shownBeside();
    if (!open) return;
    const now = this.creatures.get(open);
    if (now) this.look(now);
    else closeBeside();
  }

  /** The page shows something else now. */
  leave() {
    closeBeside();
  }

  get name() {
    return this.combat.name;
  }
  get id() {
    return this.combat.id;
  }

  /** One after the other, so that an earlier answer never replaces a later one. */
  step(step: CombatStep, then?: (now: Combat) => void) {
    const before = this.combat.turn;
    const work = this.last.then(async () => {
      const now = await backend.stepCombat(this.combat.id, step, setting("tellCombats") === "on");
      this.draw(now);
      if (step.do === "next_turn") this.follow();
      if (now.turn !== before && now.turn) this.rows.get(now.turn)?.element.scrollIntoView({ block: "nearest" });
      this.tell.saved();
      if (now.told) this.offerTold(now);
      then?.(now);
    });
    // What was refused is shown as it is, and does not stop what comes after it.
    this.last = work.catch(() => this.draw(this.combat));
    return this.tell.run(work);
  }

  private offerTold({ event, name }: Combat) {
    const undo = async () => {
      await backend.deleteRecords([event!]);
      await this.receive();
      this.tell.saved();
    };
    offerUndo(texts.nowOnTimeline(name), () => this.tell.run(undo()));
  }

  private tellOrOpen() {
    const { event } = this.combat;
    if (event) return this.tell.openRecord(event);
    this.step({ do: "tell" }, (now) => {
      if (now.event) this.offerTold(now);
      else this.tell.askDay();
    });
  }

  /** Finishes the field that is being written, and waits for everything to be saved. */
  async save() {
    for (const row of this.rows.values()) row.finish();
    await this.last;
  }

  /** Shows what another computer changed. Tells whether the fight is still there. */
  receive(): Promise<boolean> {
    const work = this.last.then(async () => {
      this.draw(await backend.stepCombat(this.combat.id, { do: "look" }));
      await this.learn();
    });
    this.last = work.catch(() => {});
    return work.then(
      () => true,
      () => false,
    );
  }

  // ---- adding ----------------------------------------------------------------------

  private toggleAdding(open = this.adding.hidden) {
    this.adding.hidden = !open;
    if (open) this.drawAdding();
  }

  private addPlayers(records: string[]) {
    this.toggleAdding(false);
    this.step({ do: "add_players", records });
  }

  private drawAdding() {
    const players = make("div", "", "group");
    const { fighters, players: free } = this.combat;
    const none = fighters.some((f) => f.part === "player") ? texts.allPlayersIn : texts.noPlayers;
    players.append(make("h3", texts.playersOf));
    if (free.length) players.append(...free.map((p) => button(p.name, () => this.addPlayers([p.id]), "player")));
    else players.append(make("p", none));
    const there = fighters.flatMap((f) => f.record ?? []);
    const other = recordPicker(texts.someoneElse, [...there, ...free.map((p) => p.id)], async (to) => this.addPlayers([to]), {
      records: this.tell.records,
      change: (work) => this.tell.run(work()),
    });
    other.querySelector("input")!.placeholder = texts.someoneElse;
    players.append(other);

    const others = make("div", "", "group");
    const count = make("input");
    count.type = "number";
    count.min = "1";
    count.max = String(MOST_ENEMIES);
    count.value = "1";
    count.setAttribute("aria-label", texts.howMany);
    count.title = texts.howMany;
    const enemies = make("form", "", "enemies");
    enemies.append(make("button", texts.enemy, "enemy"), make("span", "×"), count);
    enemies.onsubmit = (event) => {
      event.preventDefault();
      const wanted = Math.min(Math.max(Math.round(Number(count.value)) || 1, 1), MOST_ENEMIES);
      this.toggleAdding(false);
      // The first of them gets its name now.
      const known = new Set(this.combat.fighters.map((f) => f.id));
      this.step({ do: "add_enemies", count: wanted }, (now) => {
        const added = now.fighters.find((f) => !known.has(f.id));
        if (added) this.rows.get(added.id)?.write("name");
      });
    };
    const lair = button(texts.lairAction, () => {
      this.toggleAdding(false);
      this.step({ do: "add_lair", name: texts.lairAction });
    });
    others.append(make("h3", texts.blankEnemy), enemies, lair);

    const creatures = make("div", "", "group creatures");
    const find = finder(this.creatures, {
      most: MOST_ENEMIES,
      // It stays open, because one kind seldom comes alone.
      add: (creature, count) => this.step({ do: "add_known", known: asKnown(creature), count }),
      look: (creature) => this.look(creature),
      remove: (creature) => this.removeCreature(creature),
      read: (link) => this.readLink(link),
    });
    this.found = find.draw;
    const write = withIcon(button("", () => this.write()), "plus", texts.writeCreature);
    const read = withIcon(button("", () => this.readLink()), "link", texts.creatureFromLink);
    creatures.append(make("h3", texts.enemy), ...find.elements, write, read);
    this.adding.replaceChildren(creatures, players, others);
    find.input.focus();
  }

  // ---- creatures ------------------------------------------------------------------

  creatureOf(fighter: Fighter) {
    return this.creatures.get(fighter.creature);
  }

  private look(creature: Creature) {
    showBeside(creature, {
      change: (now) => this.write(now),
      copy: ({ id: _, ...now }) => this.write(undefined, now),
      remove: (gone) => this.removeCreature(gone),
      closed: () => this.draw(this.combat),
    });
    this.draw(this.combat);
  }

  /** Opens what a fighter is, closes it again, or asks for it. */
  async lookAt(id: string) {
    // What was just typed belongs to it.
    await this.last;
    const fighter = this.combat.fighters.find((f) => f.id === id);
    if (!fighter) return;
    const creature = this.creatureOf(fighter);
    if (creature && shownBeside() === creature.id) {
      closeBeside();
      return this.draw(this.combat);
    }
    if (creature) return this.look(creature);
    // Its number is not part of what it is.
    const { number, armor, max_hp: hp } = fighter;
    const name = number === null ? fighter.name : fighter.name.replace(/[ .]\d+$/, "");
    this.write(undefined, { ...nothingYet, name, armor, hp }, fighter);
  }

  /** While a creature is open, the next one whose turn it is takes its place. */
  private follow() {
    const acts = this.combat.fighters.find((f) => f.id === this.combat.turn);
    const creature = acts && this.creatureOf(acts);
    if (creature && shownBeside() && shownBeside() !== creature.id) this.look(creature);
  }

  /** A new creature, filled in from a page. It is kept once the user saves it. */
  private readLink(link?: string) {
    askLink((found) => this.write(undefined, found), link);
  }

  /** Writes one of the user's creatures anew, or a new one, which `of` becomes. */
  private write(creature?: Creature, now: Omit<Creature, "id"> = creature ?? nothingYet, of?: Fighter) {
    const title = creature ? texts.openCreature(creature.name) : texts.writeCreature;
    askCreature(title, creature?.id ?? `new ${of?.id ?? now.name}`, now, (written) =>
      this.tell.run(
        asOne(async () => {
          const id = await backend.saveCreature(creature?.id ?? null, written);
          this.tell.saved();
          await this.creatures.load();
          this.found();
          const saved = this.creatures.get(id);
          if (saved) this.look(saved);
          if (!of) return;
          this.change(of.id, { what: "creature", to: id });
          if (!of.name) this.change(of.id, { what: "name", to: written.name });
          if (of.armor === null && written.armor !== null) this.change(of.id, { what: "armor", to: written.armor });
          if (of.max_hp === null && written.hp !== null) this.change(of.id, { what: "max_hp", to: written.hp });
          await this.last;
        }),
      ),
    );
  }

  /** Without a question, since it can be undone. */
  private removeCreature(creature: Creature) {
    this.tell.run(
      backend.deleteCreature(creature.id).then(async () => {
        this.tell.saved();
        await this.learn();
        offerUndo(texts.creatureDeleted(creature.name), () =>
          this.tell.run(backend.bringBack(creature.id).then(() => this.learn())),
        );
      }),
    );
  }

  private askStartOver() {
    const dialog = $<HTMLDialogElement>("ask");
    const start = () => {
      dialog.close();
      this.step({ do: "start_over" });
    };
    ask(texts.startOver, texts.startOverText, [
      button(texts.startOver, start, "main"),
      button(texts.cancel, () => dialog.close()),
    ]);
  }

  // ---- drawing ------------------------------------------------------------------------

  private draw(combat: Combat) {
    this.combat = combat;
    const { fighters, players, round, turn } = combat;
    this.title.textContent = combat.name;
    this.addAll.disabled = !players.length;
    this.nobody.hidden = fighters.length > 0;
    this.element.classList.toggle("empty", !fighters.length);
    this.next.disabled = !fighters.length;
    this.told.hidden = !fighters.length;
    const label = combat.event ? texts.combatOnTimeline : texts.combatToTimeline;
    withIcon(this.told, "timeline", label);
    this.told.title = combat.event ? "" : texts.combatToTimelineHelp;
    this.round.textContent = texts.roundNow(round);
    const acts = fighters.find((f) => f.id === turn);
    this.acting.textContent = acts ? nameOf(acts) : "";

    const there = new Set(fighters.map((f) => f.id));
    for (const [id, row] of this.rows) {
      if (there.has(id)) continue;
      row.element.remove();
      this.rows.delete(id);
    }
    const writing = document.activeElement as HTMLInputElement | null;
    const inside = !!writing && this.list.contains(writing);
    this.moving = true;
    fighters.forEach((fighter, place) => {
      let row = this.rows.get(fighter.id);
      if (!row) this.rows.set(fighter.id, (row = new Row(fighter, this)));
      if (this.list.children[place] !== row.element) this.list.insertBefore(row.element, this.list.children[place] ?? null);
      row.draw(fighter, fighter.id === turn);
    });
    if (inside && document.activeElement !== writing) writing.focus({ preventScroll: true });
    this.moving = false;
  }

  change(fighter: string, change: FighterChange) {
    this.step({ do: "change", fighter, change });
  }

  remove(fighter: Fighter) {
    this.step({ do: "remove", fighter: fighter.id }, () =>
      offerUndo(texts.fighterRemoved(nameOf(fighter)), () => this.step({ do: "bring_back", fighter: fighter.id })),
    );
  }

  open(record: string) {
    this.tell.openRecord(record);
  }

  /** Moves a fighter up or down by one. */
  nudge(fighter: string, by: 1 | -1) {
    const order = this.combat.fighters.map((f) => f.id);
    const to = order.indexOf(fighter) + by;
    if (to < 0 || to >= order.length) return;
    this.moveTo(fighter, to);
  }

  private moveTo(fighter: string, place: number) {
    const others = this.combat.fighters.map((f) => f.id).filter((id) => id !== fighter);
    if (this.combat.fighters[place]?.id === fighter) return;
    this.step({ do: "move", fighter, after: others[place - 1] ?? null });
  }

  /** Follows the pointer until it is let go. The row is put where a line shows. */
  drag(fighter: string, handle: HTMLElement, down: PointerEvent) {
    const row = this.rows.get(fighter)!.element;
    const scrolled = $("page-area");
    const others = () => [...this.list.children].filter((other) => other !== row);
    let y = down.clientY;
    let going = true;
    let place = -1;
    handle.setPointerCapture(down.pointerId);
    row.classList.add("dragged");
    const look = () => {
      const beside = others();
      const at = beside.findIndex((other) => {
        const { top, height } = other.getBoundingClientRect();
        return y < top + height / 2;
      });
      place = at < 0 ? beside.length : at;
      beside.forEach((other, i) => {
        other.classList.toggle("before", i === place);
        other.classList.toggle("after", i === beside.length - 1 && place === beside.length);
      });
    };
    const scroll = () => {
      if (!going) return;
      const { top, bottom } = scrolled.getBoundingClientRect();
      if (y < top + EDGE) scrolled.scrollTop -= SCROLL;
      else if (y > bottom - EDGE) scrolled.scrollTop += SCROLL;
      look();
      requestAnimationFrame(scroll);
    };
    const end = (event: PointerEvent) => {
      going = false;
      handle.onpointermove = handle.onpointerup = handle.onpointercancel = null;
      row.classList.remove("dragged");
      for (const other of others()) other.classList.remove("before", "after");
      if (event.type === "pointerup" && place >= 0) this.moveTo(fighter, place);
    };
    handle.onpointermove = (event) => {
      y = event.clientY;
      look();
    };
    handle.onpointerup = handle.onpointercancel = end;
    requestAnimationFrame(scroll);
  }
}

const nameOf = (fighter: Fighter) => fighter.name || texts.someone;
/** What a new enemy could be called, in the way that several of a kind are. */
const exampleName = ({ number }: Fighter) => (number ? `Monster1.${number}` : "Monster1");

class Row {
  readonly element = make("li");
  private readonly cells = new Map<Column, Cell>();
  private readonly states = make("div", "", "conditions");
  private readonly handle: HTMLButtonElement;
  private readonly out: HTMLButtonElement;
  private readonly page: HTMLButtonElement;
  private readonly kind: HTMLButtonElement;
  private readonly amount = make("input");
  private readonly hurt: HTMLButtonElement;
  private readonly heal: HTMLButtonElement;
  /** What the conditions were drawn from. */
  private drawn = "";

  constructor(
    private fighter: Fighter,
    private readonly tracker: Tracker,
  ) {
    const { element } = this;
    element.classList.add(fighter.part);
    this.handle = button("", () => {}, "handle");
    this.handle.append(icon("more"));
    this.handle.onpointerdown = (event) => {
      if (event.button) return;
      event.preventDefault();
      this.handle.focus();
      tracker.drag(this.fighter.id, this.handle, event);
    };
    this.handle.onkeydown = (event) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      tracker.nudge(this.fighter.id, event.key === "ArrowUp" ? -1 : 1);
    };
    this.page = button("", () => this.fighter.record && tracker.open(this.fighter.record), "open");
    this.page.append(icon("page"));
    this.out = bin("", () => tracker.remove(this.fighter));
    this.kind = button("", () => void tracker.lookAt(this.fighter.id), "open kind");
    this.kind.append(icon("book"));
    const name = make("div", "", "name");
    name.append(this.cell("name"), this.page, ...(fighter.part === "enemy" ? [this.kind] : []));
    this.hurt = button("−", () => this.count("hurt"), "hurt");
    this.heal = button("+", () => this.count("heal"), "heal");
    if (fighter.part === "lair") {
      element.append(this.handle, this.cell("initiative"), name, this.out);
      return;
    }
    const hp = make("div", "", "hp");
    this.amount.inputMode = "numeric";
    this.amount.className = "amount";
    this.amount.placeholder = "1";
    this.amount.maxLength = 5;
    this.hurt.title = texts.hurt;
    this.heal.title = texts.heal;
    this.cell("hp").title = texts.hpHelp;
    hp.append(this.cell("hp"), make("span", "/"), this.cell("max_hp"), this.hurt, this.amount, this.heal);
    element.append(this.handle, this.cell("initiative"), name, this.cell("armor"), hp, this.cell("temp_hp"), this.states, this.out);
  }

  // ---- fields ---------------------------------------------------------------------------

  private cell(column: Column): HTMLInputElement {
    const known = this.cells.get(column);
    if (known) return known.input;
    const input = make("input", "", column);
    input.dataset.cell = column;
    if (column !== "name") {
      input.inputMode = "numeric";
      input.maxLength = 6;
    }
    const enemy = this.fighter.part === "enemy";
    const examples = { initiative: "20", name: exampleName(this.fighter), armor: "16", hp: "50", max_hp: "50", temp_hp: "–" };
    input.placeholder = enemy || column === "temp_hp" ? examples[column] : "–";
    input.onfocus = () => input.select();
    input.onblur = () => {
      if (!this.tracker.moving) this.commit(column);
    };
    input.onkeydown = (event) => {
      if (event.key === "Enter") this.commit(column);
      if (event.key === "Escape") input.value = this.cells.get(column)!.shown;
    };
    this.cells.set(column, { input, shown: "" });
    return input;
  }

  /** Saves a field if it was changed. */
  private commit(column: Column) {
    const cell = this.cells.get(column)!;
    const text = cell.input.value.trim();
    if (text === cell.shown) return;
    // What the core answers decides what is shown.
    cell.shown = text;
    const { id } = this.fighter;
    if (column === "name") return this.tracker.change(id, { what: "name", to: text });
    const to = parse(text);
    if (to === undefined) {
      cell.shown = "";
      cell.input.value = "";
      return this.draw(this.fighter, this.element.classList.contains("acts"));
    }
    if (column === "hp" && this.fighter.hp !== null && /^[+-]/.test(text)) {
      return this.tracker.change(id, { what: text[0] === "-" ? "hurt" : "heal", to: Math.abs(to ?? 0) });
    }
    if (column === "temp_hp") return this.tracker.change(id, { what: column, to: to ?? 0 });
    this.tracker.change(id, { what: column, to });
  }

  finish() {
    for (const column of this.cells.keys()) this.commit(column);
  }

  write(column: Column) {
    this.cells.get(column)?.input.focus();
  }

  private count(what: "hurt" | "heal") {
    const by = parse(this.amount.value.trim()) ?? 1;
    this.amount.value = "";
    this.tracker.change(this.fighter.id, { what, to: Math.abs(by) });
  }

  // ---- drawing ---------------------------------------------------------------------------

  draw(fighter: Fighter, acts: boolean) {
    this.fighter = fighter;
    const { element } = this;
    const name = nameOf(fighter);
    element.classList.toggle("acts", acts);
    element.classList.toggle("fallen", fighter.hp === 0);
    if (acts) element.setAttribute("aria-current", "step");
    else element.removeAttribute("aria-current");
    const values: Record<Column, string> = {
      initiative: number(fighter.initiative),
      name: fighter.name,
      armor: number(fighter.armor),
      hp: number(fighter.hp),
      max_hp: number(fighter.max_hp),
      temp_hp: fighter.temp_hp ? String(fighter.temp_hp) : "",
    };
    const labels: Record<Column, string> = {
      initiative: texts.columns.initiative,
      name: texts.columns.name,
      armor: texts.columns.armor,
      hp: texts.columns.hp,
      max_hp: texts.mostHp,
      temp_hp: texts.columns.temp,
    };
    for (const [column, cell] of this.cells) {
      const typing = cell.input === document.activeElement && cell.input.value.trim() !== cell.shown;
      if (!typing && cell.input.value !== values[column]) cell.input.value = values[column];
      cell.shown = values[column];
      cell.input.setAttribute("aria-label", texts.cell(labels[column], name));
    }
    this.hurt.disabled = this.heal.disabled = fighter.hp === null;
    this.amount.setAttribute("aria-label", texts.cell(texts.amount, name));
    this.hurt.setAttribute("aria-label", `${texts.hurt} ${name}`);
    this.heal.setAttribute("aria-label", `${texts.heal} ${name}`);
    this.handle.title = texts.dragFighter(name);
    this.handle.setAttribute("aria-label", this.handle.title);
    this.out.title = texts.removeFighter(name);
    this.out.setAttribute("aria-label", this.out.title);
    this.page.hidden = !fighter.record;
    this.page.title = texts.openFighter(name);
    this.page.setAttribute("aria-label", this.page.title);
    const creature = this.tracker.creatureOf(fighter);
    this.kind.classList.toggle("known", !!creature);
    this.kind.title = creature ? texts.openCreature(creature.name) : texts.writeDetailsOf(name);
    this.kind.setAttribute("aria-label", this.kind.title);
    this.kind.setAttribute("aria-pressed", String(!!creature && shownBeside() === creature.id));
    // What to add to the die is seen until the number is written.
    if (creature && creature.initiative !== null) {
      const { input } = this.cells.get("initiative")!;
      input.placeholder = signed(creature.initiative);
      input.title = texts.initiativeHelp(input.placeholder);
    }
    const drawn = JSON.stringify([fighter.conditions, name]);
    if (drawn !== this.drawn) this.drawConditions(name);
    this.drawn = drawn;
  }

  private drawConditions(name: string) {
    const { id, conditions } = this.fighter;
    const change = (change: FighterChange) => this.tracker.change(id, change);
    const chips = conditions.map((condition) => {
      const chip = make("span", "", "condition");
      const what = make("span");
      what.append(make("strong", condition.name), make("small", texts.sinceRound(condition.round)));
      chip.append(what);
      if (condition.name === EXHAUSTION) {
        const level = make("select");
        level.setAttribute("aria-label", texts.levelOf(condition.name));
        for (let n = 1; n <= MOST_LEVELS; n++) level.append(new Option(String(n), String(n), false, n === (condition.level ?? 1)));
        level.onchange = () => change({ what: "level", to: [condition.name, Number(level.value)] });
        chip.append(level);
      }
      const gone = button("", () => change({ what: "remove_condition", to: condition.name }));
      gone.append(icon("close"));
      gone.title = texts.removeCondition(condition.name);
      gone.setAttribute("aria-label", gone.title);
      chip.append(gone);
      return chip;
    });
    const add = button("", () => this.askConditions(), "add");
    add.append(icon("plus"));
    add.title = texts.conditionsOf(name);
    add.setAttribute("aria-label", add.title);
    this.states.replaceChildren(...chips, add);
  }

  /** Several at once, because one often comes with another. */
  private askConditions() {
    const dialog = $<HTMLDialogElement>("ask");
    const { id } = this.fighter;
    const has = (name: string) => this.fighter.conditions.some((c) => c.name.toLowerCase() === name.toLowerCase());
    const choices = make("div", "", "all-conditions");
    const choice = (name: string) => {
      const element = button(name, () => {
        const there = element.getAttribute("aria-pressed") === "true";
        element.setAttribute("aria-pressed", String(!there));
        this.tracker.change(id, { what: there ? "remove_condition" : "add_condition", to: name });
      });
      element.setAttribute("aria-pressed", String(has(name)));
      return element;
    };
    const own = this.fighter.conditions.map((c) => c.name).filter((name) => !texts.conditions.includes(name));
    choices.append(...[...texts.conditions, ...own].map(choice));
    const form = make("form");
    const input = make("input");
    input.placeholder = texts.ownCondition;
    input.maxLength = 60;
    input.setAttribute("aria-label", texts.ownCondition);
    form.append(input, make("button", texts.add));
    form.onsubmit = (event) => {
      event.preventDefault();
      const name = input.value.trim();
      if (name && !has(name)) {
        this.tracker.change(id, { what: "add_condition", to: name });
        const added = choice(name);
        added.setAttribute("aria-pressed", "true");
        choices.append(added);
      }
      input.value = "";
    };
    ask(texts.conditionsOf(nameOf(this.fighter)), texts.conditionsText, [
      choices,
      form,
      button(texts.done, () => dialog.close(), "main"),
    ]);
  }
}
