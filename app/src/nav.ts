// The list on the left: all records, or the tree of categories, which open in
// place. A world and its campaigns each have a sheet of their own. It decides only
// what is shown; the rest is told to `main`.
import { backend, type Category, type Named, type Overview, type RecordRow } from "./backend";
import { $, ask, askName, bin, button, make, withIcon } from "./dom";
import { icon, lookOf, lookOfCategory, paint, type Sign } from "./look";
import { changeSheets } from "./sheets";
import { texts } from "./texts";
import { deleteWithUndo } from "./undo";

type Tell = {
  openRecord: (id: string) => void;
  /** Runs a change, then shows everything anew. */
  change: (work: () => Promise<unknown>) => void;
  /** Those of the open world. */
  campaigns: () => Named[];
  /** Opens a campaign, or the world again. */
  enter: (place: string) => void;
  newCampaign: () => void;
  /** From a file. */
  addCampaign: () => void;
  renameCampaign: (id: string, name: string) => void;
  deleteRecord: (record: Named) => void;
  /** Asks first. */
  deleteCampaign: (campaign: Named) => void;
};

/** The list of records that are in no category. */
const NONE = "none";
/** In a campaign, what it has from its world, and what of that is in no category. */
const WORLD = "world";
const NONE_OF_WORLD = "none of world";

/** How a list was left. */
type Left = { expanded: Set<string>; here: string | undefined; top: number };

const lastCampaign = (world: string) => `last campaign ${world}`;

export class Navigation {
  private overview: Overview | undefined;
  private openPage: string | undefined;
  private byCategory = true;
  /** The categories that are open, and [`NONE`]. */
  private expanded = new Set<string>();
  /** The one opened last, where new records go. */
  private here: string | undefined;
  /** The world or campaign whose list is shown, and how those before were left. */
  private place = "";
  private left = new Map<string, Left>();
  /** Whether the campaigns are listed, to choose one. */
  private choosing = false;
  /** What the sheet in front shows: nothing yet, a world, a campaign, or the choice. */
  private sheet: { world: string; campaign: string | undefined } | undefined;
  /** What the lists show now, and their records. */
  private drawn = "";
  private entries = new Map<string, HTMLElement[]>();
  /** The same of those with a star, which stand above the list. */
  private stars = new Map<string, HTMLElement>();

  /** One trash can for the whole list, on the row under the pointer or with the cursor.
   * One on each would make a long list twice as heavy. */
  private readonly bin = bin("", () => this.deletes.get(this.bin.parentElement!)?.());
  private readonly deletes = new WeakMap<HTMLElement, () => void>();

  constructor(private readonly tell: Tell) {
    const list = $("records");
    list.onpointerover = (event) => this.offerBin(event.target as Element);
    list.addEventListener("focusin", (event) => this.offerBin(event.target as Element));
    list.onpointerleave = () => this.offerBin();
    const show = (byCategory: boolean) => () => {
      this.byCategory = byCategory;
      this.draw();
      if (byCategory && this.openPage) this.reveal(this.openPage);
    };
    $("all-records").textContent = texts.allRecords;
    $("all-records").onclick = show(false);
    $("by-category").textContent = texts.categories;
    $("by-category").onclick = show(true);
    withIcon($("world-side"), "globe", texts.worldSide).onclick = () => this.toWorld();
    withIcon($("campaign-side"), "book", texts.campaignSide).onclick = () => this.toCampaign();
    $("campaign-side").title = texts.campaignSideHelp;
    $("campaign-name").title = texts.otherCampaign;
    $("campaign-name").onclick = () => this.choose(!this.choosing);
  }

  private offerBin(at?: Element) {
    const row = at?.closest("li");
    if (row && row === this.bin.parentElement) return;
    this.bin.parentElement?.classList.remove("pointed");
    this.bin.remove();
    if (!row || !this.deletes.has(row)) return;
    this.bin.title = texts.deleteThis(row.querySelector("span")!.textContent!);
    this.bin.setAttribute("aria-label", this.bin.title);
    row.classList.add("pointed");
    row.append(this.bin);
  }

  /** Another world begins with everything closed, and one that was open before as it
   * was left. */
  enter(place: string) {
    this.left.set(this.place, { expanded: this.expanded, here: this.here, top: $("records").scrollTop });
    const { expanded, here } = this.left.get(place) ?? { expanded: new Set<string>(), here: undefined };
    this.expanded = expanded;
    this.here = here;
    this.place = place;
    this.choosing = false;
  }

  private get world() {
    return this.overview?.campaign?.world.id ?? this.place;
  }

  private toWorld() {
    if (this.overview?.campaign) this.tell.enter(this.world);
    else this.choose(false);
  }

  /** Opens the campaign that was open last. The first time, and if there is none, the
   * user chooses. */
  private toCampaign() {
    if (this.overview?.campaign || this.choosing) return;
    const campaigns = this.tell.campaigns();
    const last = localStorage.getItem(lastCampaign(this.world));
    const known = campaigns.length === 1 ? campaigns[0] : campaigns.find((c) => c.id === last);
    if (known) this.tell.enter(known.id);
    else this.choose(true);
  }

  private choose(choosing: boolean) {
    this.choosing = choosing;
    this.draw();
  }

  /** The category that new records are put in. */
  get newRecordsGoTo(): string | undefined {
    return this.byCategory && !this.choosing ? this.category(this.here)?.id : undefined;
  }

  show(overview: Overview, openPage: string | undefined) {
    const another = openPage !== this.openPage;
    this.overview = overview;
    this.openPage = openPage;
    if (overview.campaign) localStorage.setItem(lastCampaign(this.world), this.place);
    this.draw();
    if (openPage && another && this.byCategory) this.reveal(openPage);
  }

  private category(id: string | null | undefined): Category | undefined {
    return this.overview?.categories.find((c) => c.id === id);
  }

  /** Opens the categories down to a record that was opened from elsewhere. */
  private reveal(record: string) {
    if (!this.entries.has(record)) {
      const { campaign, categories, records } = this.overview!;
      const row = records.find((r) => r.id === record);
      if (!row) return;
      const holds = categories.filter((c) => c.records.includes(record));
      let above: Category | undefined = holds.find((c) => c.own) ?? holds[0];
      const ofWorld = !!campaign && (above ? !above.own : !isOwn(row));
      if (ofWorld) this.expanded.add(WORLD);
      if (!above) this.expanded.add(ofWorld ? NONE_OF_WORLD : NONE);
      for (; above; above = this.category(above.parent)) this.expanded.add(above.id);
      this.draw();
    }
    this.entries.get(record)?.[0].scrollIntoView({ block: "nearest" });
  }

  /** Opens a category that was found, and those above it. */
  openCategory(id: string) {
    this.byCategory = true;
    this.choosing = false;
    this.here = id;
    const ofWorld = !!this.overview?.campaign && !this.category(id)?.own;
    if (ofWorld) this.expanded.add(WORLD);
    for (let at = this.category(id); at; at = this.category(at.parent)) this.expanded.add(at.id);
    this.draw();
    $("records").querySelector(".here")?.scrollIntoView({ block: "nearest" });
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
    const { records, categories, campaign } = overview;
    const looks = records.map((r) => lookOf(r.id).sign);
    const list = this.choosing
      ? [this.place, this.tell.campaigns()]
      : [this.byCategory, this.here, [...this.expanded], records, looks, categories, overview.starred];
    const toDraw = JSON.stringify([this.choosing, overview.name, campaign?.world, ...list]);
    // Opening a page changes only which one is marked.
    if (toDraw !== this.drawn) this.turnSheet(overview);
    this.drawn = toDraw;
    for (const entry of $("sheet").querySelectorAll('.record[aria-current="true"]')) {
      entry.setAttribute("aria-current", "false");
    }
    for (const entry of this.entries.get(this.openPage ?? "") ?? []) entry.setAttribute("aria-current", "true");
    this.stars.get(this.openPage ?? "")?.setAttribute("aria-current", "true");
    const goTo = this.category(this.newRecordsGoTo);
    $("new-name").setAttribute("placeholder", goTo ? texts.newRecordIn(goTo.name) : texts.newRecord);
  }

  /** Writes the list, on the other sheet if it is that of the other side. */
  private turnSheet(overview: Overview) {
    const before = this.sheet;
    const now = { world: this.world, campaign: overview.campaign ? this.place : undefined };
    const onCampaigns = this.choosing || !!now.campaign;
    const were = $("sheets").classList.contains("campaign");
    const another = before?.campaign !== now.campaign;
    const turn = before?.world === now.world && (were !== onCampaigns || (another && !!before.campaign && !!now.campaign));
    const change = turn ? changeSheets(onCampaigns) : undefined;
    this.sheet = now;
    for (const id of ["sheet", "sheets"]) $(id).classList.toggle("campaign", onCampaigns);
    $("world-side").setAttribute("aria-pressed", String(!onCampaigns));
    $("campaign-side").setAttribute("aria-pressed", String(onCampaigns));
    $("campaign-name").hidden = !now.campaign;
    withIcon($("campaign-name"), "book", overview.name);
    $("campaign-name").setAttribute("aria-expanded", String(this.choosing));
    $("lists").hidden = this.choosing;
    this.drawAll(overview);
    if (before && (another || before.world !== now.world)) $("records").scrollTop = this.left.get(this.place)?.top ?? 0;
    change?.();
  }

  private drawAll(overview: Overview) {
    this.entries.clear();
    $("all-records").setAttribute("aria-pressed", String(!this.byCategory));
    $("by-category").setAttribute("aria-pressed", String(this.byCategory));
    const all = () => overview.records.map((r) => this.record(r, 0));
    const rows = this.choosing ? this.campaigns() : this.byCategory ? this.tree(overview) : all();
    $("records").replaceChildren(...rows);
    this.drawStars(overview);
  }

  /** Always in sight, whatever the list below shows. */
  private drawStars({ records, starred }: Overview) {
    this.stars.clear();
    const kept = new Set(starred);
    const rows = this.choosing ? [] : records.filter((r) => kept.has(r.id));
    const list = $("starred");
    list.hidden = !rows.length;
    list.setAttribute("aria-label", texts.starred);
    list.replaceChildren(
      ...rows.map(({ id, name }) => {
        const look = lookOf(id);
        const item = paint(make("li"), look);
        const entry = button("", () => this.tell.openRecord(id), "record");
        entry.append(icon(look.sign), make("span", name));
        this.stars.set(id, entry);
        item.append(entry, starButton({ id, name }, true, this.tell.change));
        return item;
      }),
    );
  }

  private campaigns(): HTMLElement[] {
    const campaigns = this.tell.campaigns();
    const rows = campaigns.map(({ id, name }) => {
      const item = paint(make("li"), { color: "campaign", sign: "book" });
      const here = id === this.place;
      const entry = button("", () => (here ? this.choose(false) : this.tell.enter(id)), "record");
      entry.append(icon("book"), make("span", name));
      entry.setAttribute("aria-current", String(here));
      const edit = button("", () => this.editCampaign({ id, name }), "edit");
      edit.append(icon("more"));
      edit.setAttribute("aria-label", `${texts.edit}: ${name}`);
      item.append(entry, edit, bin(texts.deleteThis(name), () => this.tell.deleteCampaign({ id, name })));
      return item;
    });
    const add = [
      button(texts.newCampaign, this.tell.newCampaign),
      button(texts.addCampaign, this.tell.addCampaign),
    ].map((way) => {
      const item = make("li", "", "add");
      item.append(way);
      return item;
    });
    return [...(rows.length ? rows : [make("li", texts.noCampaigns, "none")]), ...add];
  }

  private editCampaign(campaign: Named) {
    const { id, name } = campaign;
    const buttons = make("div", "", "buttons");
    buttons.append(
      button(texts.rename, () =>
        askName(texts.newNameFor(name), texts.rename, name, (now) => this.tell.renameCampaign(id, now)),
      ),
      button(texts.deleteCampaign, () => this.tell.deleteCampaign(campaign)),
      button(texts.cancel, () => $<HTMLDialogElement>("ask").close()),
    );
    ask(name, "", [buttons]);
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
    this.deletes.set(item, () => this.tell.deleteRecord(record));
    return item;
  }

  private tree(overview: Overview): HTMLElement[] {
    const byId = new Map(overview.records.map((r) => [r.id, r]));
    const order = new Map(overview.records.map((r, i) => [r.id, i]));
    const inCampaign = !!overview.campaign;
    const branch = (category: Category): HTMLElement[] => {
      const { id, name } = category;
      const depth = category.depth + (inCampaign && !category.own ? 1 : 0);
      const sign = category.parent ? "folder" : lookOfCategory(id).sign;
      const row = this.row(id, name, countIn(overview, category), depth, sign);
      paint(row, lookOfCategory(id));
      if (this.mayArrange(category)) this.deletes.set(row, () => this.deleteCategory(category));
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
    const missing = without(overview);
    const rest = (id: string, records: RecordRow[], depth: number) => {
      if (!records.length) return [];
      const row = this.row(id, texts.withoutCategory, records.length, depth, "page");
      return this.expanded.has(id) ? [row, ...records.map((r) => this.record(r, depth + 1))] : [row];
    };
    const add = make("li", "", "add");
    add.append(button(texts.newCategory, () => this.add(null)));
    if (!overview.campaign) return [...top.flatMap(branch), ...rest(NONE, missing, 0), add];
    // A campaign shows its own. What it has from its world opens below them.
    const own = top.filter((c) => c.own).flatMap(branch);
    const world = this.row(WORLD, texts.fromWorld(overview.campaign.world.name), 0, 0, "globe");
    world.classList.add("of-world");
    const below = this.expanded.has(WORLD)
      ? [...top.filter((c) => !c.own).flatMap(branch), ...rest(NONE_OF_WORLD, missing.filter((r) => !isOwn(r)), 1)]
      : [];
    return [...own, ...rest(NONE, missing.filter(isOwn), 0), add, world, ...below];
  }

  private row(id: string, name: string, count: number, depth: number, sign: Sign): HTMLElement {
    const open = this.expanded.has(id);
    const item = make("li", "", id === this.here ? "category here" : "category");
    item.style.setProperty("--depth", String(depth));
    const entry = button("", () => this.toggle(id));
    entry.setAttribute("aria-expanded", String(open));
    entry.append(icon(sign), make("span", name));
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

  /** Its records stay. */
  private deleteCategory({ id, name, parent }: Category) {
    const remove = async () => {
      await backend.deleteCategory(id);
      if (this.here === id) this.here = parent ?? undefined;
    };
    deleteWithUndo(id, texts.categoryDeleted(name), remove, this.tell.change);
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
        () => {
          dialog.close();
          this.deleteCategory(category);
        },
      ),
      button(texts.cancel, () => dialog.close()),
    );
    ask(category.name, texts.editCategoryText, [buttons]);
  }
}

/** Gives a record a star, or takes it away. */
export function starButton({ id, name }: Named, on: boolean, change: (work: () => Promise<unknown>) => void) {
  const element = button("", () => change(() => backend.setStar(id, !on)), "star");
  element.append(icon("star"));
  element.title = on ? texts.unstar(name) : texts.star(name);
  element.setAttribute("aria-label", element.title);
  element.setAttribute("aria-pressed", String(on));
  return element;
}

/** Whether a record is of the open campaign, and not of its world. */
const isOwn = ({ standing }: RecordRow) => standing === "own" || standing === "not_yet";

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
