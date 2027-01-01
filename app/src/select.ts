// Several records of the list on the left, to put them in a category, move them to one
// or delete them together.
import { backend, type Category, type Filed, type Named, type Overview, type RecordRow } from "./backend";
import type { Carried } from "./carry";
import type { Menu } from "./context-menu";
import { $, ask, bin, button, make } from "./dom";
import { ctrl, KEYS } from "./keys";
import { icon, lookOfCategory, paint } from "./look";
import { texts } from "./texts";
import { tells } from "./tip";
import { offerUndo } from "./undo";

type Tell = {
  overview: () => Overview;
  /** The records in the list, as it is shown. */
  shown: () => HTMLElement[];
  /** Runs a change, then shows everything anew. */
  change: (work: () => Promise<unknown>) => void;
  /** Asks first. `done` is called when they are gone. */
  remove: (records: Named[], done: () => void) => void;
  print: (records: Named[]) => void;
};

/** Whether all of these records may be put in a category, and taken out of it. A campaign
 * arranges what is of its world in its own categories only, unless it changes that world. */
export function mayHold({ campaign, records: all }: Overview, { own }: Category, records: Named[]): boolean {
  if (!campaign || own || campaign.mode === "change_world") return true;
  const ids = new Set(records.map((r) => r.id));
  return all.every((r) => !ids.has(r.id) || r.standing === "own" || r.standing === "not_yet");
}

export class Selection {
  private on = false;
  /** Each with the category in which it was chosen: null for none, and undefined
   * where the list shows all records. */
  private chosen = new Map<string, string | null | undefined>();
  /** The one that was clicked last. */
  private last: string | undefined;
  private readonly count = make("strong");
  private readonly needs: HTMLButtonElement[];

  constructor(private readonly tell: Tell) {
    const start = $("select-records");
    start.append(icon("tick"));
    tells(start, texts.selectSeveral, [ctrl, texts.shortcutWords.click]);
    start.onclick = () => (this.on ? this.stop() : this.start());
    const bar = $("chosen");
    bar.setAttribute("role", "toolbar");
    bar.setAttribute("aria-label", texts.selectSeveral);
    this.count.setAttribute("role", "status");
    const close = button("", () => this.stop(), "close");
    close.append(icon("close"));
    tells(close, texts.stopSelecting, KEYS.stop);
    const add = button(texts.addTo, () => this.askWhere(false));
    const move = button(texts.moveTo, () => this.askWhere(true));
    const remove = bin(texts.deleteChosen, () => this.tell.remove(this.records(), () => this.stop()));
    const print = button("", () => this.tell.print(this.records()), "print");
    print.append(icon("print"));
    print.title = texts.printing.chosen;
    print.setAttribute("aria-label", texts.printing.chosen);
    this.needs = [add, move, print, remove];
    const head = make("div");
    head.append(this.count, button(texts.selectAll, () => this.all()), close);
    const does = make("div");
    does.append(...this.needs);
    bar.replaceChildren(head, does);
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !this.on || document.querySelector("dialog[open]")) return;
      if (!(event.target as Element).closest("input, [contenteditable=true]")) this.stop();
    });
  }

  private start() {
    this.on = true;
    this.draw();
  }

  stop() {
    this.on = false;
    this.last = undefined;
    this.chosen.clear();
    this.draw();
  }

  /** Whether a click on a record chooses it, and does not open it. */
  click(event: MouseEvent, entry: HTMLElement, from: string | null | undefined): boolean {
    const id = entry.dataset.record!;
    const adds = event.ctrlKey || event.metaKey;
    if (!this.on && !adds && !event.shiftKey) return false;
    this.on = true;
    const all = this.tell.shown();
    const [here, before] = [all.indexOf(entry), all.findIndex((e) => e.dataset.record === this.last)];
    if (event.shiftKey && before >= 0) {
      for (const one of all.slice(Math.min(here, before), Math.max(here, before) + 1)) this.choose(one);
    } else if (!this.chosen.delete(id)) this.chosen.set(id, from);
    this.last = id;
    this.draw();
    return true;
  }

  private all() {
    this.tell.shown().forEach((entry) => this.choose(entry));
    this.draw();
  }

  private choose({ dataset: { record, from } }: HTMLElement) {
    if (!this.chosen.has(record!)) this.chosen.set(record!, from === "" ? null : from);
  }

  /** Marks those that are chosen, in a list that may have been drawn anew. */
  draw() {
    const known = new Set(this.tell.overview()?.records.map((r) => r.id));
    for (const id of this.chosen.keys()) if (!known.has(id)) this.chosen.delete(id);
    $("select-records").setAttribute("aria-pressed", String(this.on));
    $("records").classList.toggle("choosing", this.on);
    $("chosen").hidden = !this.on;
    for (const entry of this.tell.shown()) {
      if (this.on) entry.setAttribute("aria-pressed", String(this.chosen.has(entry.dataset.record!)));
      else entry.removeAttribute("aria-pressed");
    }
    this.count.textContent = this.chosen.size ? texts.chosen(this.chosen.size) : texts.chooseRecords;
    for (const one of this.needs) one.disabled = !this.chosen.size;
  }

  private records(): RecordRow[] {
    return this.tell.overview().records.filter((r) => this.chosen.has(r.id));
  }

  private mayFile(category: Category): boolean {
    return mayHold(this.tell.overview(), category, this.records());
  }

  /** Whether this one is chosen together with others. */
  has(record: string): boolean {
    return this.on && this.chosen.size > 1 && this.chosen.has(record);
  }

  carried(): Carried[] {
    return this.records().map(({ id, name }) => ({ id, name, from: this.chosen.get(id) ?? undefined }));
  }

  /** Begins with this one. */
  begin(record: string, from: string | undefined) {
    if (!this.on) this.start();
    if (!this.chosen.has(record)) this.chosen.set(record, from);
    this.last = record;
    this.draw();
  }

  /** What a right-click on one of several offers for all of them. */
  menu(): Menu {
    return {
      title: texts.chosen(this.chosen.size),
      groups: [
        [
          { text: texts.moveTo, sign: "folder", run: () => this.askWhere(true) },
          { text: texts.addTo, sign: "plus", run: () => this.askWhere(false) },
          { text: texts.printing.open, sign: "print", run: () => this.tell.print(this.records()) },
        ],
        [{ text: texts.stopSelecting, sign: "close", run: () => this.stop() }],
        [{ text: texts.deleteChosen, sign: "trash", deletes: true, run: () => this.tell.remove(this.records(), () => this.stop()) }],
      ],
    };
  }

  /** What they are taken out of when they move: the category in which they were
   * chosen, or all of theirs if they were chosen among all records. */
  private leaves(): { record: string; category: Category }[] {
    const { categories } = this.tell.overview();
    return [...this.chosen].flatMap(([record, from]) =>
      categories
        .filter((c) => c.records.includes(record) && (from === undefined || from === c.id) && this.mayFile(c))
        .map((category) => ({ record, category })),
    );
  }

  private askWhere(move: boolean) {
    const dialog = $<HTMLDialogElement>("ask");
    const records = this.records();
    const { categories } = this.tell.overview();
    const nameOf = (category: Category): string => {
      const above = categories.find((c) => c.id === category.parent);
      return above ? `${nameOf(above)} › ${category.name}` : category.name;
    };
    const leaves = move ? this.leaves() : [];
    const left = [...new Set(leaves.map((l) => l.category))].map(nameOf);
    const text = move ? (left.length ? texts.moveLeaves(left) : texts.moveLeavesNone) : texts.addToText;

    const file = (category: Category) => {
      dialog.close();
      const out = leaves.filter((l) => l.category.id !== category.id);
      const wanted: Filed[] = [
        ...records.map((r) => ({ record: r.id, category: category.id, member: true })),
        ...out.map((l) => ({ record: l.record, category: l.category.id, member: false })),
      ];
      this.tell.change(async () => {
        const before = await backend.fileRecords(wanted);
        this.stop();
        if (!before.length) return;
        const said = (move ? texts.movedTo : texts.addedTo)(records.length, category.name);
        offerUndo(said, () => this.tell.change(() => backend.fileRecords(before)));
      });
    };
    const rows = categories.filter((c) => this.mayFile(c)).map((category) => {
      const look = lookOfCategory(category.id);
      const entry = paint(button("", () => file(category)), look);
      entry.append(icon(category.parent ? "folder" : look.sign), make("span", category.name));
      entry.style.setProperty("--depth", String(category.depth));
      // Nothing would change.
      entry.disabled =
        records.every((r) => category.records.includes(r.id)) && !leaves.some((l) => l.category.id !== category.id);
      if (entry.disabled) entry.append(make("small", texts.allThere));
      return { entry, words: nameOf(category).toLocaleLowerCase("tr") };
    });
    const find = make("input");
    find.type = "search";
    find.placeholder = texts.findCategory;
    find.setAttribute("aria-label", texts.findCategory);
    find.oninput = () => {
      const word = find.value.trim().toLocaleLowerCase("tr");
      for (const { entry, words } of rows) entry.hidden = !words.includes(word);
    };
    find.onkeydown = (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const fit = rows.filter(({ entry }) => !entry.hidden && !entry.disabled);
      if (find.value.trim() && fit.length === 1) fit[0].entry.click();
    };
    const list = make("div", "", "pick");
    list.append(...rows.map((r) => r.entry));
    ask((move ? texts.moveTitle : texts.addTitle)(records.length), text, [
      find,
      list,
      button(texts.cancel, () => dialog.close()),
    ]);
    find.focus();
  }
}
