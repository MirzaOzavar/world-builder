// The list on the left: all records, or the categories, as a tree that opens in
// place or as boxes. A world and its campaigns each have a sheet of their own. It decides only
// what is shown; the rest is told to `main`.
import { backend, type Category, type Filed, type Named, type Overview, type RecordRow } from "./backend";
import { addBox, folderBox, moveInto, pathLine, recordBox, showBoxes, showsBoxes, viewButtons } from "./boxes";
import { countIn, without } from "./categories";
import { carries, type Cargo, type Carried, type Place } from "./carry";
import { offers, type Entry, type Menu } from "./context-menu";
import { $, ask, askName, bin, button, make, withIcon } from "./dom";
import { byHeading, byKind, Filter } from "./filter";
import { bySpecies } from "./word-lists";
import { icon, lookOf, lookOfCategory, paint, type Sign } from "./look";
import { mayHold, Selection } from "./select";
import { changeSheets } from "./sheets";
import { texts } from "./texts";
import { deleteWithUndo, offerUndo } from "./undo";

type Tell = {
  /** Another category is about to be opened in the boxes, with this name. */
  leaves: (folder: string) => void;
  openRecord: (id: string) => void;
  /** Makes a record in this category and opens it. */
  newRecord: (name: string, category: string) => void;
  /** Runs a change, then shows everything anew. */
  change: (work: () => Promise<unknown>) => void;
  /** Those of the open world. */
  campaigns: () => Named[];
  /** Opens a campaign, or the world again. */
  enter: (place: string) => void;
  /** Shows the session that is played, in the open campaign or in another one. */
  play: (campaign?: string) => void;
  newCampaign: () => void;
  /** From a file. */
  addCampaign: () => void;
  renameCampaign: (id: string, name: string) => void;
  deleteRecord: (record: Named) => void;
  /** What a right-click on a record offers. `from` is the category it is seen in. */
  recordMenu: (record: Named, from?: string, select?: () => void) => Menu;
  /** Several. Asks first. */
  deleteRecords: (records: Named[], done: () => void) => void;
  /** A category with what is below it, or some records. */
  print: (what: Category | Named[]) => void;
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
  /** How far down the boxes were in each category that was left. */
  private tops = new Map<string, number>();
  /** Whether the way back leads to a category, and not to where the page is filed. */
  private returned = false;
  /** Whether the campaigns are listed, to choose one. */
  private choosing = false;
  /** Whether the sheet of the session is in front, or will be when one is chosen. */
  private session = false;
  /** What the sheet in front shows: nothing yet, a world, a campaign, or the choice. */
  private sheet: { world: string; campaign: string | undefined; side: number } | undefined;
  /** What the lists show now, and their records. */
  private drawn = "";
  private entries = new Map<string, HTMLElement[]>();
  /** The same of those with a star, which stand above the list. */
  private stars = new Map<string, HTMLElement>();

  /** One trash can for the whole list, on the row under the pointer or with the cursor.
   * One on each would make a long list twice as heavy. */
  private readonly bin = bin("", () => this.deletes.get(this.bin.parentElement!)?.());
  private readonly deletes = new WeakMap<HTMLElement, () => void>();
  /** The categories that rows, boxes and the way above them stand for. A record stands for
   * the one it is seen in. */
  private readonly standsFor = new WeakMap<Element, string>();

  private readonly selection: Selection;
  /** What the list of all records leaves out. */
  private readonly filter = new Filter(() => this.draw(), { small: true });

  constructor(private readonly tell: Tell) {
    this.selection = new Selection({
      overview: () => this.overview!,
      shown: () => [...$("records").querySelectorAll<HTMLElement>(".record[data-record]")],
      change: tell.change,
      remove: tell.deleteRecords,
      print: tell.print,
    });
    this.filter.button.id = "list-filter";
    $("list-filter").replaceWith(this.filter.button);
    const list = $("records");
    list.onpointerover = (event) => this.offerBin(event.target as Element);
    list.addEventListener("focusin", (event) => this.offerBin(event.target as Element));
    list.onpointerleave = () => this.offerBin();
    offers($("sheet"), () => this.listMenu());
    const show = (byCategory: boolean) => () => {
      this.byCategory = byCategory;
      this.draw();
      // The boxes are still where they were left.
      if (byCategory && this.openPage && !this.boxes) this.reveal(this.openPage);
    };
    $("all-records").textContent = texts.allRecordsShort;
    $("all-records").title = texts.allRecords;
    $("all-records").onclick = show(false);
    $("by-category").textContent = texts.categories;
    $("by-category").onclick = show(true);
    withIcon($("world-side"), "globe", texts.worldSide).onclick = () => this.toWorld();
    withIcon($("campaign-side"), "book", texts.campaignSide).onclick = () => this.toCampaign();
    withIcon($("session-side"), "list", texts.sessionSide).onclick = () => this.toSession();
    $("session-side").title = texts.sessionSideHelp;
    $("views").setAttribute("aria-label", texts.categories);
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
    this.choosing = this.session = false;
    this.selection.stop();
  }

  /** Whether the plan of a session stands on the left. */
  get playing() {
    return this.session && !this.choosing;
  }

  /** Lays the sheet of the session on top. */
  play() {
    if (this.playing) return;
    this.session = true;
    this.choosing = false;
    this.draw();
  }

  private get world() {
    return this.overview?.campaign?.world.id ?? this.place;
  }

  private toWorld() {
    this.session = false;
    if (this.overview?.campaign) this.tell.enter(this.world);
    else this.choose(false);
  }

  /** Opens the campaign that was open last. The first time, and if there is none, the
   * user chooses. */
  private toCampaign() {
    const { session } = this;
    this.session = false;
    if (this.overview?.campaign || this.choosing) return void (session && this.draw());
    const known = this.lastCampaign();
    if (known) this.tell.enter(known.id);
    else this.choose(true);
  }

  /** The same, with the session that is played there. */
  private toSession() {
    if (this.playing || this.overview?.campaign) return this.tell.play();
    const known = this.lastCampaign();
    if (known) return this.tell.play(known.id);
    this.session = true;
    this.choose(true);
  }

  private lastCampaign(): Named | undefined {
    const campaigns = this.tell.campaigns();
    const last = localStorage.getItem(lastCampaign(this.world));
    return campaigns.length === 1 ? campaigns[0] : campaigns.find((c) => c.id === last);
  }

  private choose(choosing: boolean) {
    this.choosing = choosing;
    this.draw();
  }

  /** The category that new records are put in. */
  get newRecordsGoTo(): string | undefined {
    return this.byCategory && !this.choosing && !this.playing ? this.category(this.here)?.id : undefined;
  }

  show(overview: Overview, openPage: string | undefined) {
    const another = openPage !== this.openPage;
    this.overview = overview;
    this.openPage = openPage;
    if (overview.campaign) localStorage.setItem(lastCampaign(this.world), this.place);
    this.draw();
    if (openPage && another && this.byCategory && !this.returned && !this.playing) this.reveal(openPage);
    this.returned = false;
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
      const holder = (holds.find((c) => c.own) ?? holds[0])?.id;
      const into = holder ?? (campaign && !isOwn(row) ? NONE_OF_WORLD : NONE);
      if (this.boxes) this.goTo(into);
      else this.expandTo(into);
    }
    this.entries.get(record)?.[0].scrollIntoView({ block: "nearest" });
  }

  /** What a category is in: another one, or what a campaign has from its world. */
  private above(id: string): string | undefined {
    if (id === NONE_OF_WORLD) return WORLD;
    const category = this.category(id);
    return category?.parent ?? (category && this.overview?.campaign && !category.own ? WORLD : undefined);
  }

  /** Opens a category in the list, and those above it. */
  private expandTo(id: string | undefined) {
    for (let at = id; at; at = this.above(at)) this.expanded.add(at);
    this.draw();
  }

  // ---- as boxes ------------------------------------------------------------------

  /** Whether the categories are shown as boxes now. */
  private get boxes() {
    return this.byCategory && !this.choosing && !this.playing && showsBoxes(!!this.overview?.campaign);
  }

  /** The category that is open there, if it still is one. */
  private get open(): string | undefined {
    const { here } = this;
    const known = here === NONE || (this.overview?.campaign && (here === WORLD || here === NONE_OF_WORLD));
    return known ? here : this.category(here)?.id;
  }

  /** The same for the way back: null at the top, and nothing while there are no boxes. */
  get folder(): string | null | undefined {
    return this.boxes ? (this.open ?? null) : undefined;
  }

  /** `withPage` says that what was open beside it is opened after this. */
  returnTo(folder: string | null | undefined, withPage: boolean) {
    if (folder === undefined || !this.boxes) return;
    this.returned = withPage;
    this.goTo(folder ?? undefined);
  }

  /** Shows what is in another category, as it was left. */
  private goTo(id: string | undefined, fromTop = false) {
    const list = $("records");
    const from = this.open;
    if (from === id) return;
    const keyOf = (folder: string | undefined) => `${this.place} ${folder}`;
    this.tops.set(keyOf(from), list.scrollTop);
    // Somebody who works with the keyboard goes on in the new boxes.
    const goesOn = $("sheet").querySelector(":focus-visible");
    this.here = id;
    this.draw();
    list.scrollTop = (!fromTop && this.tops.get(keyOf(id))) || 0;
    let deeper = !from;
    for (let at = id; at; at = this.above(at)) deeper ||= at === from;
    moveInto(list, deeper);
    if (goesOn) list.querySelector("button")?.focus();
  }

  /** The user opens another category. */
  private walk(id: string | undefined, fromTop = false) {
    if (id === this.open) return;
    this.tell.leaves(id ? this.nameOf(id) : this.top);
    this.goTo(id, fromTop);
  }

  /** What the way through the boxes begins with. */
  private get top() {
    return this.overview?.campaign ? texts.campaignSide : texts.worldSide;
  }

  private nameOf(id: string): string {
    if (id === WORLD) return texts.fromWorld(this.overview!.campaign!.world.name);
    return this.category(id)?.name ?? texts.withoutCategory;
  }

  private showAs(boxes: boolean) {
    if (boxes === this.boxes) return;
    showBoxes(!!this.overview?.campaign, boxes);
    // What is open in one is open in the other.
    if (boxes) this.draw();
    else this.expandTo(this.open);
    $("records").querySelector(".here")?.scrollIntoView({ block: "nearest" });
  }

  private drawBoxes(overview: Overview): HTMLElement[] {
    const { open } = this;
    const { campaign, categories } = overview;
    const missing = without(overview);
    const inside = (id: string | undefined) => categories.filter((c) => this.above(c.id) === id);
    const folder = (category: Category) => {
      const look = lookOfCategory(category.id);
      const { id, name, parent } = category;
      const now = { id, name, count: countIn(overview, category), look: parent ? { ...look, sign: "folder" as const } : look };
      const element = folderBox(now, () => this.walk(id, true));
      if (this.mayArrange(category)) this.deletes.set(element, () => this.deleteCategory(category));
      return this.asCategory(element, category);
    };
    const special = (id: string, count: number, sign: Sign) => {
      if (!count) return [];
      const element = folderBox({ id, name: this.nameOf(id), count, look: { color: "plain", sign } }, () => this.walk(id, true));
      this.standsFor.set(element, id);
      return [element];
    };
    const records = (of: RecordRow[]) => of.map((r) => this.recordBox(r, open));

    if (!open) {
      const own = campaign ? missing.filter(isOwn) : missing;
      const ofWorld = overview.records.filter((r) => !isOwn(r)).length;
      return [
        ...inside(undefined).map(folder),
        ...special(NONE, own.length, "page"),
        addBox(texts.newCategory, () => this.add(null)),
        // At the end, as in the list.
        ...(campaign ? special(WORLD, ofWorld, "globe") : []),
      ];
    }
    if (open === NONE) return records(campaign ? missing.filter(isOwn) : missing);
    const ofWorld = missing.filter((r) => !isOwn(r));
    if (open === NONE_OF_WORLD) return records(ofWorld);
    if (open === WORLD) return [...inside(WORLD).map(folder), ...special(NONE_OF_WORLD, ofWorld.length, "page")];
    const category = this.category(open)!;
    const filed = new Set(category.records);
    const below = [...inside(open).map(folder), ...records(overview.records.filter((r) => filed.has(r.id)))];
    return [
      ...(below.length ? below : [make("li", texts.emptyCategory, "none")]),
      ...(this.mayArrange(category) ? [addBox(texts.newSubcategory, () => this.add(open))] : []),
    ];
  }

  private recordBox(record: RecordRow, within: string | undefined): HTMLElement {
    const from = this.category(within)?.id ?? null;
    const { item, entry } = recordBox(record, (event) => this.click(event, entry, from));
    this.say(entry, record.id, from);
    this.entries.set(record.id, [entry]);
    this.deletes.set(item, () => this.tell.deleteRecord(record));
    return this.asRecord(item, record, within);
  }

  /** The line above the boxes, and nothing at the top. */
  private drawPath() {
    const { open } = this;
    const path = $("path");
    path.hidden = !this.boxes || !open;
    if (path.hidden || !open) return path.replaceChildren();
    const places: { name: string; open: () => void; id?: string }[] = [];
    for (let at: string | undefined = open; at; at = this.above(at)) {
      const id = at;
      places.unshift({ id, name: this.nameOf(id), open: () => this.walk(id) });
    }
    places.unshift({ name: this.top, open: () => this.walk(undefined) });
    const category = this.category(open);
    path.replaceChildren(...pathLine(places, category && this.mayArrange(category) ? [this.editButton(category)] : []));
    const stand = (element: Element | null, { id }: { id?: string }) => element && id && this.standsFor.set(element, id);
    path.querySelectorAll(".places button").forEach((element, i) => stand(element, places[i]));
    stand(path.querySelector(".up"), places.at(-2)!);
  }

  private editButton(category: Category) {
    const edit = button("", () => this.edit(category), "edit");
    edit.append(icon("more"));
    edit.setAttribute("aria-label", `${texts.edit}: ${category.name}`);
    return edit;
  }

  // ---- as a list -----------------------------------------------------------------

  /** Opens a category that was found, and those above it. */
  openCategory(id: string) {
    this.byCategory = true;
    this.choosing = this.session = false;
    if (this.boxes) return this.goTo(id);
    this.here = id;
    this.expandTo(id);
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
    const isAll = !this.byCategory && !this.choosing && !this.playing;
    if (isAll) this.filter.show(this.place, this.groups(overview));
    else {
      this.filter.close();
      this.filter.button.hidden = true;
    }
    const left = isAll ? overview.records.filter((r) => !this.filter.passes(r.id)).length : 0;
    const list = this.choosing
      ? [this.place, this.session, this.tell.campaigns()]
      : this.playing
      ? [this.place, "session"]
      : [this.byCategory, this.boxes, this.here, [...this.expanded], records, looks, categories, overview.starred, left && records.filter((r) => this.filter.passes(r.id)).map((r) => r.id)];
    const toDraw = JSON.stringify([this.choosing, overview.name, campaign?.world, ...list]);
    // Opening a page changes only which one is marked.
    if (toDraw !== this.drawn) {
      this.turnSheet(overview);
      // There are no records to choose.
      if (this.choosing || this.playing) this.selection.stop();
      else this.selection.draw();
    }
    this.drawn = toDraw;
    for (const entry of $("sheet").querySelectorAll('.record[aria-current="true"]')) {
      entry.setAttribute("aria-current", "false");
    }
    for (const entry of this.entries.get(this.openPage ?? "") ?? []) entry.setAttribute("aria-current", "true");
    this.stars.get(this.openPage ?? "")?.setAttribute("aria-current", "true");
    const goTo = this.category(this.newRecordsGoTo);
    $("new-name").setAttribute("placeholder", goTo ? texts.newRecordIn(goTo.name) : texts.newRecord);
  }

  private groups(overview: Overview) {
    const { records, templates } = overview;
    return [
      byHeading(overview, records.map((r) => [r.id, r.id])),
      byKind("template", texts.filter.allTemplates, [...templates.map((t) => [t.id, t.name] as const), ["", texts.noTemplate]], records.map((r) => [r.id, r.template ?? ""])),
      bySpecies(overview, records.map((r) => [r.id, r.id])),
    ];
  }

  /** Writes the list, on the other sheet if it is that of the other side. */
  private turnSheet(overview: Overview) {
    const before = this.sheet;
    const side = this.session ? 2 : this.choosing || overview.campaign ? 1 : 0;
    const now = { world: this.world, campaign: overview.campaign ? this.place : undefined, side };
    const another = before?.campaign !== now.campaign;
    const turn = before?.world === now.world && (before.side !== side || (another && !!before.campaign && !!now.campaign));
    const change = turn ? changeSheets(side >= before.side && side > 0) : undefined;
    this.sheet = now;
    ["world-side", "campaign-side", "session-side"].forEach((id, i) => $(id).setAttribute("aria-pressed", String(i === side)));
    for (const id of ["sheet", "sheets"]) {
      $(id).classList.toggle("campaign", side === 1);
      $(id).classList.toggle("playing", side === 2);
    }
    $("campaign-name").hidden = !now.campaign;
    withIcon($("campaign-name"), "book", overview.name);
    $("campaign-name").setAttribute("aria-expanded", String(this.choosing));
    $("lists").hidden = this.choosing || this.playing;
    $("plan").hidden = !this.playing;
    $("records").hidden = $("new-record").hidden = this.playing;
    this.drawAll(overview);
    if (before && (another || before.world !== now.world)) $("records").scrollTop = this.left.get(this.place)?.top ?? 0;
    change?.();
  }

  private drawAll(overview: Overview) {
    this.entries.clear();
    $("all-records").setAttribute("aria-pressed", String(!this.byCategory));
    $("by-category").setAttribute("aria-pressed", String(this.byCategory));
    const all = () => {
      const shown = overview.records.filter((r) => this.filter.passes(r.id));
      const rows = shown.map((r) => this.record(r, 0));
      const left = overview.records.length - shown.length;
      if (!left) return rows;
      const note = make("li", "", "left-out");
      note.append(make("em", texts.filter.leftOut(left)), button(texts.filter.showAll, () => {
        this.filter.clear();
        this.draw();
      }));
      return [...rows, note];
    };
    const { boxes } = this;
    const tree = () => (boxes ? this.drawBoxes(overview) : this.tree(overview));
    const rows = this.playing ? [] : this.choosing ? this.campaigns() : this.byCategory ? tree() : all();
    $("records").classList.toggle("boxes", boxes);
    $("records").replaceChildren(...rows);
    $("views").hidden = !this.byCategory;
    $("views").replaceChildren(...viewButtons(boxes, (to) => this.showAs(to)));
    this.drawPath();
    this.drawStars(overview);
  }

  /** Always in sight, whatever the list below shows. */
  private drawStars({ records, starred }: Overview) {
    this.stars.clear();
    const kept = new Set(starred);
    const rows = this.choosing || this.playing ? [] : records.filter((r) => kept.has(r.id));
    const list = $("starred");
    list.hidden = !rows.length;
    list.setAttribute("aria-label", texts.starred);
    list.replaceChildren(
      ...rows.map(({ id, name }) => {
        const look = lookOf(id);
        const item = paint(make("li"), look);
        const entry = button("", () => this.tell.openRecord(id), "record");
        entry.dataset.record = id;
        entry.append(icon(look.sign), make("span", name));
        this.stars.set(id, entry);
        item.append(entry, starButton({ id, name }, true, this.tell.change));
        return this.asRecord(item, { id, name }, undefined, false);
      }),
    );
  }

  private campaigns(): HTMLElement[] {
    const campaigns = this.tell.campaigns();
    const rows = campaigns.map(({ id, name }) => {
      const item = paint(make("li"), { color: "campaign", sign: "book" });
      const here = id === this.place;
      const entry = button("", () => (this.session ? this.tell.play(id) : here ? this.choose(false) : this.tell.enter(id)), "record");
      entry.append(icon("book"), make("span", name));
      entry.setAttribute("aria-current", String(here));
      const edit = button("", () => this.editCampaign({ id, name }), "edit");
      edit.append(icon("more"));
      edit.setAttribute("aria-label", `${texts.edit}: ${name}`);
      item.append(entry, edit, bin(texts.deleteThis(name), () => this.tell.deleteCampaign({ id, name })));
      return offers(item, () => ({
        title: name,
        groups: [
          [{ text: texts.open, sign: "book", run: () => entry.click() }],
          [{ text: texts.rename, sign: "text", run: () => this.renameCampaign({ id, name }) }],
          [{ text: texts.delete, sign: "trash", deletes: true, run: () => this.tell.deleteCampaign({ id, name }) }],
        ],
      }));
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

  private renameCampaign({ id, name }: Named) {
    askName(texts.newNameFor(name), texts.rename, name, (now) => this.tell.renameCampaign(id, now));
  }

  private editCampaign(campaign: Named) {
    const { name } = campaign;
    const buttons = make("div", "", "buttons");
    buttons.append(
      button(texts.rename, () => this.renameCampaign(campaign)),
      button(texts.deleteCampaign, () => this.tell.deleteCampaign(campaign)),
      button(texts.cancel, () => $<HTMLDialogElement>("ask").close()),
    );
    ask(name, "", [buttons]);
  }

  /** Opens a record of the list, or chooses it with others. */
  private click(event: MouseEvent, entry: HTMLElement, from: string | null | undefined) {
    if (!this.selection.click(event, entry, from)) this.tell.openRecord(entry.dataset.record!);
  }

  /** `from` is the category it is listed in, null if it is in none, and undefined among
   * all records. */
  private say(entry: HTMLElement, record: string, from: string | null | undefined) {
    entry.dataset.record = record;
    if (from !== undefined) entry.dataset.from = from ?? "";
  }

  private record(record: RecordRow, depth: number, within?: string): HTMLElement {
    const from = within && (this.category(within)?.id ?? null);
    const look = lookOf(record.id);
    const item = paint(make("li"), look);
    item.style.setProperty("--depth", String(depth));
    const entry = button("", () => {}, "record");
    entry.onclick = (event) => this.click(event, entry, from);
    this.say(entry, record.id, from);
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
    return this.asRecord(item, record, within);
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
      this.asCategory(row, category);
      if (this.mayArrange(category)) this.deletes.set(row, () => this.deleteCategory(category));
      if (!this.expanded.has(id)) return [row];
      if (this.mayArrange(category)) row.append(this.editButton(category));
      const inside = category.records
        .flatMap((r) => byId.get(r) ?? [])
        .sort((a, b) => order.get(a.id)! - order.get(b.id)!)
        .map((r) => this.record(r, depth + 1, id));
      const below = overview.categories.filter((c) => c.parent === id).flatMap(branch);
      return [row, ...below, ...inside];
    };
    const top = overview.categories.filter((c) => !c.parent);
    const missing = without(overview);
    const rest = (id: string, records: RecordRow[], depth: number) => {
      if (!records.length) return [];
      const row = this.row(id, texts.withoutCategory, records.length, depth, "page");
      return this.expanded.has(id) ? [row, ...records.map((r) => this.record(r, depth + 1, id))] : [row];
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
    this.standsFor.set(item, id);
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

  /** What can be done with a category besides opening and deleting it. */
  private changes(category: Category): Extract<Entry, { inside?: undefined }>[] {
    const { change } = this.tell;
    const { id, name } = category;
    const beside = this.overview!.categories.filter((c) => c.parent === category.parent && c.own === category.own);
    const place = beside.findIndex((c) => c.id === id);
    const move = (after: string | null) => () => change(() => backend.moveCategory(id, after));
    const rename = () =>
      askName(texts.newNameFor(name), texts.rename, name, (now) => change(() => backend.renameCategory(id, now)));
    return [
      { text: texts.newSubcategory, sign: "folder", run: () => this.add(id) },
      { text: texts.rename, sign: "text", run: rename },
      { text: texts.moveUp, sign: "up", off: place === 0, run: move(beside[place - 2]?.id ?? null) },
      { text: texts.moveDown, sign: "down", off: place === beside.length - 1, run: move(beside[place + 1]?.id ?? null) },
    ];
  }

  private printing(category: Category) {
    const off = !countIn(this.overview!, category);
    return { text: texts.printing.open, sign: "print", off, run: () => this.tell.print(category) } as const;
  }

  private edit(category: Category) {
    const dialog = $<HTMLDialogElement>("ask");
    const buttons = make("div", "", "buttons");
    const all = [...this.changes(category), this.printing(category), { text: texts.delete, off: undefined, run: () => this.deleteCategory(category) }];
    for (const { text, off, run } of all) {
      const element = button(text, () => {
        // What it asks next is asked in the same dialog.
        dialog.close();
        run();
      });
      element.disabled = !!off;
      buttons.append(element);
    }
    buttons.append(button(texts.cancel, () => dialog.close()));
    ask(category.name, texts.editCategoryText, [buttons]);
  }

  // ---- the right button, and carrying records ------------------------------------------

  private asCategory(element: HTMLElement, category: Category): HTMLElement {
    this.standsFor.set(element, category.id);
    return offers(element, () => this.categoryMenu(category));
  }

  /** `within` is the category, or the list of those without one, in which it is seen. */
  private asRecord(element: HTMLElement, { id, name }: Named, within: string | undefined, listed = true): HTMLElement {
    const from = this.category(within)?.id;
    if (within) this.standsFor.set(element, within);
    // One of those that are chosen stands for all of them.
    const withOthers = () => listed && this.selection.has(id);
    carries(element, () => ({ records: withOthers() ? this.selection.carried() : [{ id, name, from }] }));
    return offers(element, () => (withOthers() ? this.selection.menu() : this.tell.recordMenu({ id, name }, from, listed ? () => this.selection.begin(id, within ? from : undefined) : undefined)));
  }

  private categoryMenu(category: Category): Menu {
    const { id, name } = category;
    const shown = this.boxes ? this.open === id : this.expanded.has(id);
    const openIt = () => (this.boxes ? this.walk(id, true) : this.toggle(id));
    const may = this.mayArrange(category);
    return {
      title: name,
      groups: [
        shown && this.boxes ? [] : [{ text: shown ? texts.foldCategory : texts.open, sign: "folder", run: openIt }],
        [
          { text: texts.newRecordHere, sign: "plus", run: () => this.newRecordIn(id) },
          this.printing(category),
        ],
        may ? this.changes(category) : [],
        may ? [{ text: texts.delete, sign: "trash", deletes: true, run: () => this.deleteCategory(category) }] : [],
      ],
    };
  }

  private newRecordIn(category: string) {
    askName(texts.newRecordName, texts.add, "", (name) => this.tell.newRecord(name, category));
  }

  /** Beside the rows. In the boxes that is the open category. */
  private listMenu(): Menu | undefined {
    if (this.choosing || this.playing) return undefined;
    const open = this.boxes ? this.category(this.open) : undefined;
    if (open) return this.categoryMenu(open);
    const show = (boxes: boolean): Entry => ({
      text: boxes ? texts.asBoxes : texts.asList,
      sign: boxes ? "boxes" : "list",
      run: () => this.showAs(boxes),
    });
    return {
      title: this.top,
      groups: [
        [
          { text: texts.newRecord, sign: "plus", run: () => $("new-name").focus() },
          { text: texts.newCategory, sign: "folder", run: () => this.add(null) },
        ],
        this.byCategory ? [show(!this.boxes)] : [],
      ],
    };
  }

  /** What happens to records that are let go over something in this list. */
  placeAt(at: Element, { records }: Cargo, both: boolean): Place | undefined {
    let element = at.closest("#records li, #path button");
    let to = element ? this.standsFor.get(element) : undefined;
    // Beside the boxes it is the open category.
    if (!element && at.closest("#records") && this.boxes) [element, to] = [$("records"), this.open];
    if (!element || !to) return undefined;
    // From a category of the world that is not the campaign's to change they are only added.
    const leaving = records.filter((r) => {
      const source = this.category(r.from);
      return !!source && mayHold(this.overview!, source, [r]);
    });
    if (to === NONE || to === NONE_OF_WORLD) {
      const [first] = leaving;
      if (!first) return undefined;
      const same = leaving.every((r) => r.from === first.from);
      const text = same ? texts.takeOut(this.category(first.from)!.name) : texts.takeOutAll;
      return { element, text, drop: () => this.arrange(leaving, undefined) };
    }
    const category = this.category(to);
    if (!category || !mayHold(this.overview!, category, records)) return undefined;
    const moves = both ? [] : leaving.filter((r) => r.from !== to);
    if (!moves.length && records.every((r) => category.records.includes(r.id))) return undefined;
    const moved = new Set(moves);
    const given = records.map((r) => (moved.has(r) ? r : { id: r.id, name: r.name }));
    return { element, text: moves.length ? texts.moveInto(category.name) : texts.addInto(category.name), drop: () => this.arrange(given, to) };
  }

  /** While something is carried, what the pointer rests on opens. */
  rest(at: Element) {
    const id = this.standsFor.get(at);
    if (!id || at.querySelector(":scope > .record")) return;
    if (at.closest("#path")) this.walk(id);
    else if (this.boxes) this.walk(id, true);
    else if (!this.expanded.has(id)) this.toggle(id);
  }

  /** Puts records in a category, takes each out of the one it is `from`, and offers to
   * undo it. */
  arrange(records: Carried[], to: string | undefined) {
    const out = records.filter((r) => r.from && r.from !== to);
    const wanted: Filed[] = [
      ...(to ? records.map((r) => ({ record: r.id, category: to, member: true })) : []),
      ...out.map((r) => ({ record: r.id, category: r.from!, member: false })),
    ];
    const what = records.length > 1 ? texts.records(records.length) : `“${records[0].name}”`;
    const from = this.category(out[0]?.from)?.name ?? "";
    const said = to ? texts.nowIn(what, this.category(to)!.name, !!out.length) : texts.tookOut(what, from);
    this.tell.change(async () => {
      const before = await backend.fileRecords(wanted);
      this.selection.stop();
      if (before.length) offerUndo(said, () => this.tell.change(() => backend.fileRecords(before)));
    });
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
