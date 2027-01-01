// The list on the left as players see it: what is open to them under general headings, as a
// tree or as boxes, with nothing to change. The owner's categories are not among what it
// is given. It knows nothing of the window around it.
import type { ForPlayers, Heading, RecordRow } from "./backend";
import { folderBox, moveInto, pathLine, recordBox, showBoxes, showsBoxes, viewButtons } from "./boxes";
import { button, make } from "./dom";
import { icon, lookOf, lookOfHeading, paint } from "./look";
import { texts } from "./texts";

export class PlayerList {
  readonly element = make("nav");
  private byHeading = true;
  /** The headings that are open in the tree. */
  private readonly expanded = new Set<Heading>();
  /** The one that is open in the boxes, and marked in the tree. */
  private here: Heading | undefined;
  private openPage: string | undefined;
  private readonly entries = new Map<string, HTMLElement>();

  private readonly all = button(texts.allRecordsShort, () => this.choose(false));
  private readonly sorted = button(texts.categories, () => this.choose(true));
  private readonly views = make("div", "", "views");
  private readonly path = make("div", "", "path");
  private readonly list = make("ul", "", "records");

  constructor(
    private readonly given: Pick<ForPlayers, "records" | "headings">,
    private readonly inCampaign: boolean,
    private readonly openRecord: (id: string) => void,
  ) {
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

  /** Marks the record whose page is open, and opens the heading it is under. */
  mark(record?: string) {
    this.openPage = record;
    if (record && this.byHeading && !this.entries.has(record)) {
      const holder = this.given.headings.find((h) => h.records.includes(record));
      if (holder) this.openHeading(holder.key);
    }
    this.showMark();
    if (record) this.entries.get(record)?.scrollIntoView({ block: "nearest" });
  }

  private showMark() {
    for (const [id, entry] of this.entries) entry.setAttribute("aria-current", String(id === this.openPage));
  }

  openHeading(key: Heading) {
    this.byHeading = true;
    this.expanded.add(key);
    this.here = key;
    this.draw();
    this.list.querySelector(".here")?.scrollIntoView({ block: "nearest" });
  }

  private choose(byHeading: boolean) {
    this.byHeading = byHeading;
    this.draw();
    if (this.openPage) this.mark(this.openPage);
  }

  private get boxes() {
    return this.byHeading && showsBoxes(this.inCampaign);
  }

  private draw() {
    const { boxes, byHeading, list } = this;
    const { records } = this.given;
    this.entries.clear();
    this.all.setAttribute("aria-pressed", String(!byHeading));
    this.sorted.setAttribute("aria-pressed", String(byHeading));
    this.views.hidden = !byHeading;
    this.views.replaceChildren(...viewButtons(boxes, (to) => this.showAs(to)));
    list.classList.toggle("boxes", boxes);
    const rows = boxes ? this.drawBoxes() : byHeading ? this.tree() : records.map((r) => this.row(r, 0));
    list.replaceChildren(...(records.length ? rows : [make("li", texts.nothingOpen, "none")]));
    this.drawPath();
    this.showMark();
  }

  private showAs(boxes: boolean) {
    if (boxes === this.boxes) return;
    showBoxes(this.inCampaign, boxes);
    // What is open in one is open in the other.
    if (this.here) this.openHeading(this.here);
    else this.draw();
  }

  /** In the order of all records. */
  private under(key: Heading): RecordRow[] {
    const filed = new Set(this.given.headings.find((h) => h.key === key)?.records);
    return this.given.records.filter((r) => filed.has(r.id));
  }

  // ---- as a list -----------------------------------------------------------------

  private tree(): HTMLElement[] {
    return this.given.headings.flatMap(({ key, records }) => [
      this.heading(key, records.length),
      ...(this.expanded.has(key) ? this.under(key).map((r) => this.row(r, 1)) : []),
    ]);
  }

  private heading(key: Heading, count: number): HTMLElement {
    const look = lookOfHeading(key);
    const item = paint(make("li", "", "category"), look);
    item.classList.toggle("here", key === this.here);
    item.style.setProperty("--depth", "0");
    const entry = button("", () => this.toggle(key));
    entry.setAttribute("aria-expanded", String(this.expanded.has(key)));
    entry.append(icon(look.sign), make("span", texts.headings[key]), make("small", String(count)));
    item.append(entry);
    return item;
  }

  private toggle(key: Heading) {
    const open = !this.expanded.delete(key);
    if (open) this.expanded.add(key);
    this.here = open ? key : undefined;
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

  private keep(id: string, entry: HTMLElement) {
    entry.dataset.record = id;
    this.entries.set(id, entry);
  }

  // ---- as boxes ------------------------------------------------------------------

  private drawBoxes(): HTMLElement[] {
    if (!this.here) {
      return this.given.headings.map(({ key, records }) =>
        folderBox({ id: key, name: texts.headings[key], count: records.length, look: lookOfHeading(key) }, () => this.walk(key)),
      );
    }
    return this.under(this.here).map((record) => {
      const { item, entry } = recordBox(record, () => this.openRecord(record.id));
      this.keep(record.id, entry);
      return item;
    });
  }

  private walk(to: Heading | undefined) {
    this.here = to;
    this.draw();
    this.list.scrollTop = 0;
    moveInto(this.list, !!to);
  }

  /** The line above the boxes, and nothing at the top. */
  private drawPath() {
    this.path.hidden = !this.boxes || !this.here;
    if (!this.here || this.path.hidden) return this.path.replaceChildren();
    const here = this.here;
    const places = [
      { name: this.inCampaign ? texts.campaignSide : texts.worldSide, open: () => this.walk(undefined) },
      { name: texts.headings[here], open: () => this.walk(here) },
    ];
    this.path.replaceChildren(...pathLine(places, []));
  }
}
