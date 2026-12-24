// The list on the left: all records, or the tree of categories, which open in
// place. It decides only what is shown; the rest is told to `main`.
import { backend, type Category, type Overview, type RecordRow } from "./backend";
import { $, ask, askName, button, make } from "./dom";
import { icon, lookOf, lookOfCategory, paint } from "./look";
import { texts } from "./texts";

type Tell = {
  openRecord: (id: string) => void;
  /** Runs a change, then shows everything anew. */
  change: (work: () => Promise<unknown>) => void;
};

/** The list of records that are in no category. */
const NONE = "none";

export class Navigation {
  private overview: Overview | undefined;
  private openPage: string | undefined;
  private byCategory = true;
  /** The categories that are open, and [`NONE`]. */
  private expanded = new Set<string>();
  /** The one opened last, where new records go. */
  private here: string | undefined;
  /** What the lists show now, and their records. */
  private drawn = "";
  private entries = new Map<string, HTMLElement[]>();

  constructor(private readonly tell: Tell) {
    const show = (byCategory: boolean) => () => {
      this.byCategory = byCategory;
      this.draw();
      if (byCategory && this.openPage) this.reveal(this.openPage);
    };
    $("all-records").textContent = texts.allRecords;
    $("all-records").onclick = show(false);
    $("by-category").textContent = texts.categories;
    $("by-category").onclick = show(true);
  }

  /** Another world begins with everything closed. */
  reset() {
    this.expanded.clear();
    this.here = undefined;
  }

  /** The category that new records are put in. */
  get newRecordsGoTo(): string | undefined {
    return this.byCategory ? this.category(this.here)?.id : undefined;
  }

  show(overview: Overview, openPage: string | undefined) {
    const another = openPage !== this.openPage;
    this.overview = overview;
    this.openPage = openPage;
    this.draw();
    if (openPage && another && this.byCategory) this.reveal(openPage);
  }

  private category(id: string | null | undefined): Category | undefined {
    return this.overview?.categories.find((c) => c.id === id);
  }

  /** Opens the categories down to a record that was opened from elsewhere. */
  private reveal(record: string) {
    if (!this.entries.has(record)) {
      const { categories, records } = this.overview!;
      if (!records.some((r) => r.id === record)) return;
      let above = categories.find((c) => c.records.includes(record));
      if (!above) this.expanded.add(NONE);
      for (; above; above = this.category(above.parent)) this.expanded.add(above.id);
      this.draw();
    }
    this.entries.get(record)?.[0].scrollIntoView({ block: "nearest" });
  }

  private toggle(id: string) {
    const open = !this.expanded.delete(id);
    if (open) this.expanded.add(id);
    this.here = open ? id : (this.category(id)?.parent ?? undefined);
    this.draw();
  }

  private draw() {
    const overview = this.overview;
    if (!overview) return;
    const { records, categories } = overview;
    const looks = records.map((r) => lookOf(r.id).sign);
    const toDraw = JSON.stringify([this.byCategory, this.here, [...this.expanded], records, looks, categories]);
    // Opening a page changes only which one is marked.
    if (toDraw !== this.drawn) this.drawAll(overview);
    this.drawn = toDraw;
    for (const entry of $("records").querySelectorAll('.record[aria-current="true"]')) {
      entry.setAttribute("aria-current", "false");
    }
    for (const entry of this.entries.get(this.openPage ?? "") ?? []) entry.setAttribute("aria-current", "true");
    const goTo = this.category(this.newRecordsGoTo);
    $("new-name").setAttribute("placeholder", goTo ? texts.newRecordIn(goTo.name) : texts.newRecord);
  }

  private drawAll(overview: Overview) {
    this.entries.clear();
    $("all-records").setAttribute("aria-pressed", String(!this.byCategory));
    $("by-category").setAttribute("aria-pressed", String(this.byCategory));
    const rows = this.byCategory ? this.tree(overview) : overview.records.map((r) => this.record(r, 0));
    $("records").replaceChildren(...rows);
  }

  private record(record: RecordRow, depth: number): HTMLElement {
    const look = lookOf(record.id);
    const item = paint(make("li"), look);
    item.style.setProperty("--depth", String(depth));
    const entry = button("", () => this.tell.openRecord(record.id), "record");
    entry.append(icon(look.sign), make("span", record.name));
    if (record.standing) {
      entry.append(make("small", texts.standingShort[record.standing]));
      entry.title = texts.standing[record.standing];
    }
    const others = this.entries.get(record.id);
    if (others) others.push(entry);
    else this.entries.set(record.id, [entry]);
    item.append(entry);
    return item;
  }

  private tree(overview: Overview): HTMLElement[] {
    const byId = new Map(overview.records.map((r) => [r.id, r]));
    const order = new Map(overview.records.map((r, i) => [r.id, i]));
    const branch = (category: Category): HTMLElement[] => {
      const { id, name, depth } = category;
      const row = this.row(id, name, countIn(overview, category), depth);
      paint(row, lookOfCategory(id));
      if (!this.expanded.has(id)) return [row];
      if (this.mayArrange(category)) {
        const edit = button("", () => this.edit(category), "edit");
        edit.append(icon("more"));
        edit.setAttribute("aria-label", `${texts.edit}: ${name}`);
        row.append(edit);
      }
      const inside = category.records
        .flatMap((r) => byId.get(r) ?? [])
        .sort((a, b) => order.get(a.id)! - order.get(b.id)!)
        .map((r) => this.record(r, depth + 1));
      const below = overview.categories.filter((c) => c.parent === id).flatMap(branch);
      return [row, ...below, ...inside];
    };
    const top = overview.categories.filter((c) => !c.parent);
    const own = top.filter((c) => c.own).flatMap(branch);
    const rows = top.filter((c) => !c.own).flatMap(branch);
    // In a campaign its own come first, then those of the world.
    if (overview.campaign) rows.unshift(make("li", overview.campaign.world.name, "part"));
    const missing = without(overview);
    if (missing.length) {
      rows.push(this.row(NONE, texts.withoutCategory, missing.length, 0));
      if (this.expanded.has(NONE)) rows.push(...missing.map((r) => this.record(r, 1)));
    }
    const add = make("li", "", "add");
    add.append(button(texts.newCategory, () => this.add(null)));
    return overview.campaign ? [...own, add, ...rows] : [...rows, add];
  }

  private row(id: string, name: string, count: number, depth: number): HTMLElement {
    const open = this.expanded.has(id);
    const item = make("li", "", id === this.here ? "category here" : "category");
    item.style.setProperty("--depth", String(depth));
    const entry = button("", () => this.toggle(id));
    entry.setAttribute("aria-expanded", String(open));
    entry.append(icon(id === NONE ? "page" : depth ? "folder" : lookOfCategory(id).sign), make("span", name));
    if (count) entry.append(make("small", String(count)));
    item.append(entry);
    return item;
  }

  /** The structure of the world is changed in the world, not in a campaign. */
  private mayArrange(category: Category) {
    return !this.overview?.campaign || category.own;
  }

  private add(parent: string | null) {
    askName(texts.newCategoryName, texts.add, "", (name) =>
      this.tell.change(() => backend.addCategory(parent, name)),
    );
  }

  private edit(category: Category) {
    const { tell } = this;
    const beside = this.overview!.categories.filter((c) => c.parent === category.parent && c.own === category.own);
    const place = beside.findIndex((c) => c.id === category.id);
    const dialog = $<HTMLDialogElement>("ask");
    const then = (work: () => Promise<unknown>) => () => {
      dialog.close();
      tell.change(work);
    };
    const up = button(
      texts.moveUp,
      then(() => backend.moveCategory(category.id, beside[place - 2]?.id ?? null)),
    );
    up.disabled = place === 0;
    const down = button(
      texts.moveDown,
      then(() => backend.moveCategory(category.id, beside[place + 1].id)),
    );
    down.disabled = place === beside.length - 1;
    const buttons = make("div", "", "buttons");
    buttons.append(
      button(texts.newSubcategory, () => this.add(category.id)),
      button(texts.rename, () =>
        askName(texts.newNameFor(category.name), texts.rename, category.name, (name) =>
          tell.change(() => backend.renameCategory(category.id, name)),
        ),
      ),
      up,
      down,
      button(
        texts.delete,
        then(async () => {
          await backend.deleteCategory(category.id);
          this.here = category.parent ?? undefined;
        }),
      ),
      button(texts.cancel, () => dialog.close()),
    );
    ask(category.name, texts.editCategoryText, [buttons]);
  }
}

/** A record in several of the subcategories counts once. */
function countIn(overview: Overview, category: Category): number {
  const start = overview.categories.indexOf(category);
  const found = new Set(category.records);
  for (const below of overview.categories.slice(start + 1)) {
    if (below.depth <= category.depth) break;
    below.records.forEach((r) => found.add(r));
  }
  return found.size;
}

function without(overview: Overview): RecordRow[] {
  const somewhere = new Set(overview.categories.flatMap((c) => c.records));
  return overview.records.filter((r) => !somewhere.has(r.id));
}
