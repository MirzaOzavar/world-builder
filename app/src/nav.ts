// The list on the left: all records, or the tree of categories one level at a
// time. It decides only what is shown; the rest is told to `main`.
import { backend, type Category, type Overview, type RecordRow } from "./backend";
import { $, ask, askName, button, make } from "./dom";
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
  private byCategory = false;
  /** The category shown, or [`NONE`], or nothing at the top of the tree. */
  private category: string | undefined;
  /** What the lists show now, and their records. */
  private drawn = "";
  private entries = new Map<string, HTMLElement>();

  constructor(private readonly tell: Tell) {
    const show = (byCategory: boolean) => () => {
      this.byCategory = byCategory;
      this.category = undefined;
      this.draw();
    };
    $("all-records").textContent = texts.allRecords;
    $("all-records").onclick = show(false);
    $("by-category").textContent = texts.categories;
    $("by-category").onclick = show(true);
  }

  /** Another world begins at the top. */
  reset() {
    this.category = undefined;
  }

  /** The category that new records are put in. */
  get newRecordsGoTo(): string | undefined {
    return this.shown()?.id;
  }

  show(overview: Overview, openPage: string | undefined) {
    this.overview = overview;
    this.openPage = openPage;
    this.draw();
  }

  private shown(): Category | undefined {
    return this.overview?.categories.find((c) => c.id === this.category);
  }

  private go(category: string | undefined) {
    this.category = category;
    this.draw();
  }

  private draw() {
    const overview = this.overview;
    if (!overview) return;
    const { records, categories } = overview;
    const toDraw = JSON.stringify([this.byCategory, this.category, records, categories]);
    // Opening a page changes only which one is marked.
    if (toDraw !== this.drawn) this.drawAll(overview);
    this.drawn = toDraw;
    for (const entry of $("records").querySelectorAll('[aria-current="true"]')) entry.setAttribute("aria-current", "false");
    this.entries.get(this.openPage ?? "")?.setAttribute("aria-current", "true");
  }

  private drawAll(overview: Overview) {
    this.entries.clear();
    $("all-records").setAttribute("aria-pressed", String(!this.byCategory));
    $("by-category").setAttribute("aria-pressed", String(this.byCategory));
    const here = this.shown();
    // It may have been deleted, here or on the other computer.
    if (!here && this.category !== NONE) this.category = undefined;
    $("category").replaceChildren(...(this.category ? this.head(here) : []));
    $("categories").replaceChildren(...(this.byCategory ? this.rows(overview, here) : []));
    $("records").replaceChildren(
      ...this.records(overview, here).map((record) => {
        const item = make("li");
        const entry = button(record.name, () => this.tell.openRecord(record.id));
        if (record.standing) {
          entry.append(make("small", texts.standingShort[record.standing]));
          entry.title = texts.standing[record.standing];
        }
        this.entries.set(record.id, entry);
        item.append(entry);
        return item;
      }),
    );
  }

  private records(overview: Overview, here: Category | undefined): RecordRow[] {
    if (!this.byCategory) return overview.records;
    if (this.category === NONE) return without(overview);
    if (!here) return [];
    const inside = new Set(here.records);
    return overview.records.filter((r) => inside.has(r.id));
  }

  private head(here: Category | undefined): HTMLElement[] {
    const back = button(`‹ ${this.nameOf(here?.parent) ?? texts.categories}`, () => this.go(here?.parent ?? undefined));
    const title = make("h2", here?.name ?? texts.withoutCategory);
    if (!here || !this.mayArrange(here)) return [back, title];
    return [back, title, button(texts.edit, () => this.edit(here))];
  }

  /** The structure of the world is changed in the world, not in a campaign. */
  private mayArrange(category: Category) {
    return !this.overview?.campaign || category.own;
  }

  private nameOf(id: string | null | undefined) {
    return this.overview?.categories.find((c) => c.id === id)?.name;
  }

  private rows(overview: Overview, here: Category | undefined): HTMLElement[] {
    if (this.category === NONE) return [];
    const row = (name: string, count: number, open: () => void) => {
      const item = make("li");
      const entry = button(name, open);
      if (count) entry.append(make("small", String(count)));
      item.append(entry);
      return item;
    };
    const inside = overview.categories.filter((c) => c.parent === (here?.id ?? null));
    const draw = (c: Category) => row(c.name, countIn(overview, c), () => this.go(c.id));
    const own = inside.filter((c) => c.own).map(draw);
    const rows = inside.filter((c) => !c.own).map(draw);
    // At the top of a campaign its own come first, then those of the world.
    if (!here && overview.campaign) rows.unshift(make("li", overview.campaign.world.name, "part"));
    const missing = without(overview).length;
    if (!here && missing) rows.push(row(texts.withoutCategory, missing, () => this.go(NONE)));
    if (here && !this.mayArrange(here)) return [...own, ...rows];
    const add = make("li");
    const parent = here?.id ?? null;
    add.append(
      button(here ? texts.newSubcategory : texts.newCategory, () =>
        askName(texts.newCategoryName, texts.add, "", (name) =>
          this.tell.change(() => backend.addCategory(parent, name)),
        ),
      ),
    );
    add.className = "add";
    return overview.campaign ? [...own, add, ...rows] : [...rows, add];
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
          this.category = category.parent ?? undefined;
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
