// The list on the left as players see it: the categories of the writing screen, as a tree
// or as boxes, with nothing to change. It shows only what it is given, and knows nothing
// of the window around it.
import type { Category, RecordRow } from "./backend";
import { folderBox, moveInto, pathLine, recordBox, showBoxes, showsBoxes, viewButtons } from "./boxes";
import { countIn, without, type Filing } from "./categories";
import { button, make } from "./dom";
import { icon, lookOf, lookOfCategory, paint, type Look } from "./look";
import { texts } from "./texts";

/** What is in no category, and in a campaign what its world has. */
const NONE = "none";
const WORLD = "world";

/** Something that holds records, as a row or as a box. */
type Holder = { id: string; name: string; count: number; look: Look; depth: number };

export class PlayerList {
  readonly element = make("nav");
  private byCategory = true;
  /** The categories that are open in the tree. The world of a campaign is at first. */
  private readonly expanded = new Set([WORLD]);
  /** The category that is open in the boxes, and marked in the tree. */
  private here: string | undefined;
  private openPage: string | undefined;
  private readonly entries = new Map<string, HTMLElement[]>();
  private readonly missing: RecordRow[];
  /** Whether the campaign has categories of its own, which stand before those of its world. */
  private readonly parted: boolean;

  private readonly all = button(texts.allRecordsShort, () => this.choose(false));
  private readonly sorted = button(texts.categories, () => this.choose(true));
  private readonly views = make("div", "", "views");
  private readonly path = make("div", "", "path");
  private readonly list = make("ul", "", "records");

  constructor(
    private readonly filing: Filing,
    private readonly inCampaign: boolean,
    private readonly openRecord: (id: string) => void,
  ) {
    const { categories } = filing;
    this.missing = without(filing);
    this.parted = categories.some((c) => c.own) && categories.some((c) => !c.own);
    this.all.title = texts.allRecords;
    this.views.setAttribute("role", "group");
    this.views.setAttribute("aria-label", texts.categories);
    const lists = make("div", "", "lists");
    lists.append(this.all, this.sorted, this.views);
    const sheet = make("div", "", inCampaign ? "sheet campaign" : "sheet");
    sheet.append(lists, this.path, this.list);
    this.element.append(sheet);
    this.draw();
  }

  /** Marks the record whose page is open, and opens the category it is in. */
  mark(record?: string) {
    this.openPage = record;
    if (record && this.byCategory && !this.entries.has(record)) this.reveal(record);
    this.showMark();
    if (record) this.entries.get(record)?.[0].scrollIntoView({ block: "nearest" });
  }

  private showMark() {
    for (const [id, entries] of this.entries) {
      for (const entry of entries) entry.setAttribute("aria-current", String(id === this.openPage));
    }
  }

  private reveal(record: string) {
    const holds = this.filing.categories.filter((c) => c.records.includes(record));
    const holder = (holds.find((c) => c.own) ?? holds[0])?.id ?? NONE;
    this.openCategory(holder);
  }

  /** Shows what is in a category, and opens those above it. */
  openCategory(id: string) {
    this.byCategory = true;
    for (let at: string | undefined = id; at; at = this.above(at)) this.expanded.add(at);
    this.here = id;
    this.draw();
    this.list.querySelector(".here")?.scrollIntoView({ block: "nearest" });
  }

  private choose(byCategory: boolean) {
    this.byCategory = byCategory;
    this.draw();
    if (this.openPage) this.mark(this.openPage);
  }

  private category(id: string | undefined): Category | undefined {
    return this.filing.categories.find((c) => c.id === id);
  }

  private above(id: string): string | undefined {
    const category = this.category(id);
    return category?.parent ?? (category && this.parted && !category.own ? WORLD : undefined);
  }

  private get boxes() {
    return this.byCategory && showsBoxes(this.inCampaign);
  }

  private draw() {
    const { boxes, byCategory, list } = this;
    this.entries.clear();
    this.all.setAttribute("aria-pressed", String(!byCategory));
    this.sorted.setAttribute("aria-pressed", String(byCategory));
    this.views.hidden = !byCategory;
    this.views.replaceChildren(...viewButtons(boxes, (to) => this.showAs(to)));
    list.classList.toggle("boxes", boxes);
    const { records } = this.filing;
    const rows = boxes ? this.drawBoxes() : byCategory ? this.tree(undefined) : records.map((r) => this.row(r, 0));
    list.replaceChildren(...(records.length ? rows : [make("li", texts.nothingOpen, "none")]));
    this.drawPath();
    this.showMark();
  }

  private showAs(boxes: boolean) {
    if (boxes === this.boxes) return;
    showBoxes(this.inCampaign, boxes);
    // What is open in one is open in the other.
    if (this.here) this.openCategory(this.here);
    else this.draw();
  }

  /** What is directly in a category, or at the top. */
  private inside(id: string | undefined): { holders: Holder[]; records: RecordRow[] } {
    const { categories, records } = this.filing;
    const holders = categories
      .filter((c) => this.above(c.id) === id)
      .map((c) => {
        const look = lookOfCategory(c.id);
        return {
          id: c.id,
          name: c.name,
          count: countIn(this.filing, c),
          look: c.parent ? { ...look, sign: "folder" as const } : look,
          depth: c.depth + (this.parted && !c.own ? 1 : 0),
        };
      });
    const filed = new Set(this.category(id)?.records);
    if (id) return { holders, records: id === NONE ? this.missing : records.filter((r) => filed.has(r.id)) };
    const more = (id: string, name: string, count: number, look: Look) => (count ? [{ id, name, count, look, depth: 0 }] : []);
    const ofWorld = new Set(categories.filter((c) => !c.own).flatMap((c) => c.records)).size;
    return {
      holders: [
        ...holders,
        ...more(NONE, texts.withoutCategory, this.missing.length, { color: "plain", sign: "page" }),
        ...more(WORLD, texts.worldSide, this.parted ? ofWorld : 0, { color: "plain", sign: "globe" }),
      ],
      records: [],
    };
  }

  private nameOf(id: string): string {
    if (id === WORLD) return texts.worldSide;
    return this.category(id)?.name ?? texts.withoutCategory;
  }

  // ---- as a list -----------------------------------------------------------------

  private tree(id: string | undefined, depth = 0): HTMLElement[] {
    const { holders, records } = this.inside(id);
    return [
      ...holders.flatMap((h) => [this.holder(h), ...(this.expanded.has(h.id) ? this.tree(h.id, h.depth + 1) : [])]),
      ...records.map((r) => this.row(r, depth)),
    ];
  }

  private holder({ id, name, count, look, depth }: Holder): HTMLElement {
    const item = paint(make("li", "", "category"), look);
    item.classList.toggle("here", id === this.here);
    item.classList.toggle("of-world", id === WORLD);
    item.style.setProperty("--depth", String(depth));
    const entry = button("", () => this.toggle(id));
    entry.setAttribute("aria-expanded", String(this.expanded.has(id)));
    entry.append(icon(look.sign), make("span", name), make("small", String(count)));
    item.append(entry);
    return item;
  }

  private toggle(id: string) {
    const open = !this.expanded.delete(id);
    if (open) this.expanded.add(id);
    this.here = open ? id : this.above(id);
    this.draw();
  }

  private row({ id, name }: RecordRow, depth: number): HTMLElement {
    const look = lookOf(id);
    const item = paint(make("li"), look);
    item.style.setProperty("--depth", String(depth));
    const entry = button("", () => this.openRecord(id), "record");
    entry.append(icon(look.sign), make("span", name));
    item.append(entry);
    this.keep(id, entry);
    return item;
  }

  /** A record in several categories has several entries. */
  private keep(id: string, entry: HTMLElement) {
    entry.dataset.record = id;
    this.entries.set(id, [...(this.entries.get(id) ?? []), entry]);
  }

  // ---- as boxes ------------------------------------------------------------------

  private drawBoxes(): HTMLElement[] {
    const { holders, records } = this.inside(this.here);
    return [
      ...holders.map((h) => folderBox(h, () => this.walk(h.id))),
      ...records.map((record) => {
        const { item, entry } = recordBox(record, () => this.openRecord(record.id));
        this.keep(record.id, entry);
        return item;
      }),
    ];
  }

  private walk(id: string | undefined) {
    let deeper = !this.here;
    for (let at = id; at; at = this.above(at)) deeper ||= at === this.here;
    this.here = id;
    this.draw();
    this.list.scrollTop = 0;
    moveInto(this.list, deeper);
  }

  /** The line above the boxes, and nothing at the top. */
  private drawPath() {
    this.path.hidden = !this.boxes || !this.here;
    if (this.path.hidden) return this.path.replaceChildren();
    const places: { name: string; open: () => void }[] = [];
    for (let at = this.here; at; at = this.above(at)) {
      const id = at;
      places.unshift({ name: this.nameOf(id), open: () => this.walk(id) });
    }
    places.unshift({ name: this.inCampaign ? texts.campaignSide : texts.worldSide, open: () => this.walk(undefined) });
    this.path.replaceChildren(...pathLine(places, []));
  }
}
