// The window that brings a world in from files made elsewhere. It shows what was found
// in them, and nothing is added before the user agrees.
import { backend } from "./backend";
import { $, ask, button, labelled, make, withIcon } from "./dom";
import "./import.css";
import { portions, promptFor, readAnswer, takeAnswer } from "./import-ai";
import {
  canTakeApart, find, finish, isLinkOn, keepLeftOut, leftOut, linkKey, linksOf, putInto, takeApart, tidy,
  type Found, type FoundLink, type FoundRecord, type Known,
} from "./import-draft";
import { RECORD_KINDS, type RecordKind } from "./import-kinds";
import { bareName, KINDS_OF_FILES, NotRead, plainName, readFiles } from "./import-read";
import type { Sign } from "./look";
import { texts } from "./texts";

const t = texts.importing;

const PICTURES = ".png,.jpg,.jpeg,.webp";

const SIGNS: Record<RecordKind, [Sign, color: string]> = {
  person: ["person", "people"], place: ["city", "place"], nation: ["flag", "place"], organization: ["banner", "organization"],
  deity: ["star", "faith"], event: ["hourglass", "event"], species: ["people", "people"], creature: ["lair", "nature"],
  item: ["key", "event"], land: ["mountain", "nature"], magic: ["bolt", "faith"], culture: ["cup", "faith"], other: ["page", "plain"],
};

export type Target = {
  /** The world or campaign that is open, and its records. */
  open?: { id: string; name: string; campaign: boolean; records: Known[] };
  /** Whether a world has this name already. */
  isTaken: (world: string) => boolean;
  /** Saves what is being written, before anything is added. */
  save: () => Promise<void>;
  /** Shows where the records were added, and offers to undo it. The pictures of maps come
   * next, whose names are read there. */
  show: (place: string, said: string, undo: () => Promise<unknown>, maps: File[]) => Promise<void>;
};

type Tab = keyof typeof t.tabs;
type Shown = keyof typeof t.shows;

export function openImport(target: Target) {
  new Import(target).choose();
}

class Import {
  private readonly dialog = $<HTMLDialogElement>("import");
  private found!: Found;
  /** Pictures of maps, which are added after the records. */
  private maps: File[] = [];
  private tab: Tab = "records";
  private shown: Shown = "all";
  private filter = "";
  private chosen: string | undefined;
  /** The world or campaign that is open, or a new world. */
  private into: "new" | "open" = "new";
  private name = "";
  private busy = false;
  /** Which portions of the text an AI has sorted. */
  private readonly sorted = new Set<number>();

  constructor(private readonly target: Target) {
    this.dialog.setAttribute("aria-label", t.open);
    this.dialog.oncancel = (event) => {
      event.preventDefault();
      this.leave();
    };
  }

  private leave() {
    if (this.busy) return;
    if (!this.found) return this.dialog.close();
    const question = $<HTMLDialogElement>("ask");
    ask(t.leave, "", [
      button(t.leaveNow, () => {
        question.close();
        this.dialog.close();
      }),
      button(t.stay, () => question.close(), "main"),
    ]);
  }

  // ---- the files ---------------------------------------------------------------------

  choose() {
    const files = make("input");
    files.type = "file";
    files.multiple = true;
    files.accept = `${KINDS_OF_FILES},${PICTURES}`;
    files.hidden = true;
    const message = make("p", "", "message");
    message.setAttribute("role", "status");
    const area = make("div", "", "drop");
    const choose = button(t.choose, () => files.click(), "main");
    area.append(choose, make("span", t.drop), make("small", t.kindsOfFiles));
    const read = async (chosen: File[]) => {
      if (!chosen.length || this.busy) return;
      this.busy = choose.disabled = true;
      message.classList.add("calm");
      const tell = (part: number) => (message.textContent = t.reading(Math.round(part * 100)));
      tell(0);
      try {
        const isMap = (file: File) => /\.(png|jpe?g|webp)$/i.test(file.name);
        const written = chosen.filter((f) => !isMap(f));
        const pieces = written.length ? await readFiles(written, tell) : [];
        this.maps = chosen.filter(isMap);
        this.found = find(pieces, []);
        this.name = written.length === 1 ? (this.found.title ?? bareName(written[0].name)) : "";
        // A map alone is mostly one of the world that is open.
        if (!written.length && this.target.open) this.lead("open");
        this.busy = false;
        this.draw();
      } catch (error) {
        message.classList.remove("calm");
        message.textContent = error instanceof NotRead ? t.trouble[error.trouble] : `${t.trouble.damaged} (${String(error)})`;
      } finally {
        this.busy = choose.disabled = false;
        files.value = "";
      }
    };
    files.onchange = () => void read([...(files.files ?? [])]);
    area.ondragover = (event) => {
      event.preventDefault();
      area.classList.add("over");
    };
    area.ondragleave = () => area.classList.remove("over");
    area.ondrop = (event) => {
      event.preventDefault();
      area.classList.remove("over");
      void read([...(event.dataTransfer?.files ?? [])]);
    };
    const close = button(texts.cancel, () => this.leave());
    this.dialog.className = "choosing";
    this.dialog.replaceChildren(make("h2", t.open), make("p", t.help), area, files, message, close);
    if (!this.dialog.open) this.dialog.showModal();
  }

  // ---- what was found ----------------------------------------------------------------

  private get records() {
    return this.found.records;
  }

  /** Draws everything again. The lists stay where they were scrolled to. */
  private draw() {
    const top = [...this.dialog.querySelectorAll(".rows, .shown")].map((e) => e.scrollTop);
    const focused = (document.activeElement as HTMLElement | null)?.dataset.key;
    const links = linksOf(this.found);
    const left = leftOut(this.found);
    const on = this.records.filter((r) => r.on);

    const linksOn = links.filter((l) => isLinkOn(this.found, l)).length;
    const head = make("header");
    const counts = make("p", t.counts([on.length, this.records.length], [linksOn, links.length], left.length), "counts");
    counts.setAttribute("role", "status");
    const title = make("div");
    title.append(make("h2", t.open), counts);
    if (this.maps.length) title.append(make("p", t.withMaps(this.maps.map((m) => bareName(m.name))), "counts"));
    const everything = this.all(t.selectAll, on.length + linksOn, this.records.length + links.length, (on) => {
      for (const record of this.records) record.on = on;
      // Links between records that were not selected before are only known now.
      for (const link of linksOf(this.found)) this.found.links.set(linkKey(link), on);
    });
    everything.title = t.selectAllHelp;
    head.append(title, everything, withIcon(button("", () => this.askAi(), "ai"), "bolt", t.ai));

    const tabs = make("div", "", "choices");
    tabs.setAttribute("role", "group");
    const numbers = { records: this.records.length, links: links.length, left: left.length };
    for (const tab of Object.keys(t.tabs) as Tab[]) {
      const one = button(`${t.tabs[tab]} (${numbers[tab]})`, () => {
        this.tab = tab;
        this.draw();
      });
      one.dataset.key = one.dataset.tab = tab;
      one.setAttribute("aria-pressed", String(tab === this.tab));
      tabs.append(one);
    }
    const bar = make("div", "", "bar");
    bar.append(tabs);
    const area = { records: () => this.recordsArea(bar, links), links: () => this.linksArea(bar, links), left: () => this.leftArea(left) }[this.tab]();
    this.dialog.className = "found";
    this.dialog.replaceChildren(head, bar, area, this.foot(on.length));
    [...this.dialog.querySelectorAll(".rows, .shown")].forEach((e, i) => (e.scrollTop = top[i] ?? 0));
    if (focused) this.dialog.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus();
  }

  private fits(record: FoundRecord) {
    if (this.shown === "unknown" && record.kind !== "other") return false;
    if (this.shown === "off" && record.on) return false;
    return !this.filter || plainName([record.name, ...record.otherNames].join(" ")).includes(plainName(this.filter));
  }

  /** A box that ticks many at once. */
  private all(text: string, on: number, of: number, set: (on: boolean) => void): HTMLElement {
    const box = make("input");
    box.type = "checkbox";
    box.dataset.key = text;
    box.checked = of > 0 && on === of;
    box.indeterminate = on > 0 && on < of;
    box.disabled = !of;
    box.onchange = () => {
      set(box.checked);
      this.draw();
    };
    const label = make("label", "", "all");
    label.append(box, make("span", text));
    return label;
  }

  private recordsArea(bar: HTMLElement, links: FoundLink[]): HTMLElement {
    const rows = this.records.filter((r) => this.fits(r));
    const all = this.all(t.selectThese, rows.filter((r) => r.on).length, rows.length, (on) => rows.forEach((r) => (r.on = on)));
    const show = make("select");
    show.setAttribute("aria-label", t.show);
    for (const [value, text] of Object.entries(t.shows)) show.append(new Option(text, value, false, value === this.shown));
    show.onchange = () => {
      this.shown = show.value as Shown;
      this.draw();
    };
    const filter = make("input");
    filter.type = "search";
    filter.placeholder = t.filter;
    filter.setAttribute("aria-label", t.filter);
    filter.value = this.filter;
    filter.dataset.key = "filter";
    filter.oninput = () => {
      this.filter = filter.value;
      this.draw();
    };
    bar.append(all, show, filter);

    const list = make("ul", "", "rows");
    for (const record of rows) list.append(this.row(record));
    if (!rows.length) list.append(make("li", t.noRecords, "none"));
    const area = make("div", "", "two");
    area.append(list, this.details(links));
    return area;
  }

  private row(record: FoundRecord): HTMLElement {
    const row = make("li");
    const box = make("input");
    box.type = "checkbox";
    box.checked = record.on;
    box.dataset.key = `on ${record.id}`;
    box.setAttribute("aria-label", record.name);
    box.onchange = () => {
      record.on = box.checked;
      this.draw();
    };
    const [sign, color] = SIGNS[record.kind];
    const open = withIcon(button("", () => this.show(record.id), "name"), sign, record.name);
    open.style.setProperty("--topic", `var(--${color})`);
    open.dataset.key = `open ${record.id}`;
    open.append(make("small", t.kinds[record.kind]));
    if (record.id === this.chosen) open.setAttribute("aria-current", "true");
    if (record.same || !record.sure) row.classList.add("doubt");
    row.append(box, open);
    return row;
  }

  private show(id: string | undefined) {
    this.chosen = id;
    this.draw();
    const shown = this.dialog.querySelector(".shown");
    if (shown) shown.scrollTop = 0;
  }

  private details(links: FoundLink[]): HTMLElement {
    const area = make("div", "", "shown");
    const record = this.records.find((r) => r.id === this.chosen);
    if (!record) {
      if (this.found.pieces.length && this.records.filter((r) => !r.sure).length >= this.records.length * 0.5) area.append(make("p", t.few, "hint"));
      area.append(make("p", t.nothingChosen, "none"));
      return area;
    }
    const name = make("input");
    name.value = record.name;
    name.dataset.key = "name";
    name.onchange = () => {
      const now = name.value.trim();
      if (!now || now === record.name) return void (name.value = record.name);
      // The text goes on calling it by the name that was read.
      record.before = [...(record.before ?? []), record.name];
      record.name = now;
      tidy(this.found);
      // Two of one name become one.
      this.chosen = this.records.find((r) => plainName(r.name) === plainName(now))?.id;
      this.draw();
    };
    const kind = make("select");
    kind.dataset.key = "kind";
    for (const one of RECORD_KINDS) kind.append(new Option(t.kinds[one], one, false, one === record.kind));
    kind.onchange = () => {
      record.kind = kind.value as RecordKind;
      record.sure = true;
      this.draw();
    };
    const first = make("div", "", "first");
    first.append(labelled(t.name, name), labelled(t.kind, kind));
    area.append(first);
    if (record.same) area.append(make("p", t.isThere, "hint"));
    else if (!record.sure) area.append(make("p", t.unknownKind, "hint"));

    for (const { title, pieces } of record.parts) {
      const text = make("div", "", "text");
      for (const i of pieces) text.append(make("p", (this.found.pieces[i].item ? "• " : "") + this.found.pieces[i].text));
      area.append(make("h3", title), text);
    }
    if (!record.parts.length) area.append(make("p", t.noText, "none"));
    const own = links.filter((l) => l.from === record.id || l.to === record.id);
    if (own.length) area.append(make("h3", t.tabs.links), this.linkRows(own));
    area.append(this.moves(record));
    return area;
  }

  /** Makes a record a part of another one, or records of its parts. */
  private moves(record: FoundRecord): HTMLElement {
    const area = make("div", "", "moves");
    const others = this.records.filter((r) => r !== record);
    if (others.length) {
      const names = make("datalist");
      names.id = "import-names";
      names.append(...others.map((r) => new Option(r.name)));
      const into = make("input");
      into.setAttribute("list", names.id);
      into.placeholder = t.partOf;
      into.setAttribute("aria-label", t.partOf);
      const message = make("small", "", "message");
      const move = () => {
        const other = others.find((r) => plainName(r.name) === plainName(into.value));
        if (!other) return void (message.textContent = t.noSuchRecord);
        putInto(this.found, record.id, other.id);
        this.show(other.id);
      };
      const form = make("form");
      form.append(into, names, make("button", t.putInto), message);
      form.onsubmit = (event) => {
        event.preventDefault();
        move();
      };
      area.append(form);
    }
    if (canTakeApart(record)) {
      area.append(
        button(t.takeApart, () => {
          takeApart(this.found, record.id);
          this.show(this.records.some((r) => r.id === record.id) ? record.id : undefined);
        }),
      );
    }
    return area;
  }

  private linkRows(links: FoundLink[]): HTMLElement {
    const nameOf = new Map([...this.found.known, ...this.records].map((r) => [r.id, r.name]));
    const list = make("ul", "", "links");
    for (const link of links) {
      const row = make("li");
      const label = make("label");
      const box = make("input");
      box.type = "checkbox";
      box.checked = isLinkOn(this.found, link);
      box.dataset.key = linkKey(link);
      box.onchange = () => {
        this.found.links.set(linkKey(link), box.checked);
        this.draw();
      };
      const said = make("span");
      said.append(make("strong", nameOf.get(link.from)), ` ${link.relation.replace(/_/g, " ")} `, make("strong", nameOf.get(link.to)));
      if (!link.sure) said.append(make("small", ` ${t.guessedLink}`));
      label.append(box, said);
      row.append(label);
      list.append(row);
    }
    return list;
  }

  private linksArea(bar: HTMLElement, links: FoundLink[]): HTMLElement {
    const area = make("div", "", "rows wide");
    if (!links.length) {
      area.append(make("p", t.noLinks, "none"));
      return area;
    }
    const on = links.filter((l) => isLinkOn(this.found, l)).length;
    bar.append(this.all(t.selectThese, on, links.length, (on) => links.forEach((l) => this.found.links.set(linkKey(l), on))));
    area.append(this.linkRows(links));
    return area;
  }

  private leftArea(left: number[]): HTMLElement {
    const area = make("div", "", "rows wide");
    if (!left.length) {
      area.append(make("p", t.nothingLeft, "none"));
      return area;
    }
    const keep = button(t.keepLeft, () => {
      keepLeftOut(this.found);
      this.tab = "records";
      this.show(this.records.at(-1)!.id);
    });
    const text = make("div", "", "text");
    for (const i of left) text.append(make("p", this.found.pieces[i].text));
    area.append(make("p", t.leftText), keep, text);
    return area;
  }

  private lead(into: typeof this.into) {
    this.into = into;
    this.found.known = into === "open" ? this.target.open!.records : [];
    tidy(this.found);
  }

  // ---- adding it ---------------------------------------------------------------------

  private foot(count: number): HTMLElement {
    const foot = make("footer");
    const { open } = this.target;
    const message = make("p", "", "message");
    message.setAttribute("role", "status");
    if (open) {
      const into = make("select");
      into.dataset.key = "into";
      into.append(new Option(t.newWorld, "new", false, this.into === "new"), new Option(open.name, "open", false, this.into === "open"));
      into.onchange = () => {
        this.lead(into.value as typeof this.into);
        this.draw();
      };
      foot.append(labelled(t.into, into));
    }
    if (this.into === "new") {
      const name = make("input");
      name.placeholder = t.worldName;
      name.setAttribute("aria-label", t.worldName);
      name.value = this.name;
      name.dataset.key = "world";
      name.oninput = () => (this.name = name.value);
      foot.append(name);
    }
    const add = button(count || !this.maps.length ? t.add(count) : t.addMaps(this.maps.length), () => void this.add(add, message), "main");
    add.disabled = !count && !this.maps.length;
    const cancel = button(texts.cancel, () => this.leave());
    foot.append(message, cancel, add);
    return foot;
  }

  private async add(add: HTMLButtonElement, message: HTMLElement) {
    const name = this.name.trim();
    const isNew = this.into === "new";
    if (isNew && !name) {
      message.textContent = t.worldName;
      return this.dialog.querySelector<HTMLElement>('[data-key="world"]')!.focus();
    }
    if (isNew && this.target.isTaken(name)) return void (message.textContent = texts.worldExists(name));
    this.busy = add.disabled = true;
    message.classList.add("calm");
    message.textContent = texts.adding;
    try {
      await this.target.save();
      const { open } = this.target;
      const draft = finish(this.found, !isNew && !!open?.campaign);
      const place = await backend.addDraft(isNew ? null : open!.id, name, draft);
      const undo = () => (isNew ? backend.deletePlace(place) : backend.deleteRecords(draft.records.map((r) => r.id)));
      this.busy = false;
      this.dialog.close();
      const [count, maps] = [draft.records.length, this.maps.length];
      await this.target.show(place, count || !maps ? t.added(count) : t.mapsAdded(maps), undo, this.maps);
    } catch (error) {
      this.busy = add.disabled = false;
      message.classList.remove("calm");
      message.textContent = String(error);
    }
  }

  // ---- help from an AI of the user's own -------------------------------------------------

  private askAi() {
    const parts = portions(this.found.pieces);
    const next = parts.findIndex((_, i) => !this.sorted.has(i));
    this.aiPart(parts, Math.max(next, 0));
  }

  private aiPart(parts: [number, number][], at: number) {
    const area = make("div", "", "ai-steps");
    area.append(make("p", t.aiHelp));
    if (parts.length > 1) {
      area.append(make("p", t.aiManyParts));
      const which = make("select");
      which.setAttribute("aria-label", t.aiPart(at + 1, parts.length));
      parts.forEach((_, i) => which.append(new Option(t.aiPart(i + 1, parts.length) + (this.sorted.has(i) ? ` (${t.aiDone})` : ""), String(i), false, i === at)));
      which.onchange = () => this.aiPart(parts, Number(which.value));
      area.append(which);
    }
    const prompt = make("textarea");
    prompt.id = "ai-prompt";
    prompt.readOnly = true;
    prompt.value = promptFor(this.found, parts[at], at + 1, parts.length);
    const copy = button(t.copy, () => void copyIt(), "main");
    const copyIt = async () => {
      try {
        await navigator.clipboard.writeText(prompt.value);
      } catch {
        prompt.select();
        document.execCommand("copy");
      }
      copy.textContent = t.copied;
    };
    const answer = make("textarea");
    answer.id = "ai-answer";
    const message = make("p", "", "message");
    message.setAttribute("role", "status");
    const read = button(t.readAnswer, () => {
      const said = readAnswer(answer.value, this.found.pieces);
      const understood = takeAnswer(this.found, said, parts[at]);
      message.classList.toggle("calm", understood);
      if (!understood) return void (message.textContent = t.noAnswer);
      this.sorted.add(at);
      this.chosen = undefined;
      message.textContent = t.answerRead(said.records.length, said.links.length) + (said.unread.length ? t.answerUnread(said.unread.length) : "");
      read.disabled = true;
      const next = parts.findIndex((_, i) => !this.sorted.has(i));
      if (next >= 0) message.after(button(t.nextPart, () => this.aiPart(parts, next), "main"));
    });
    const steps = make("ol");
    const [first, second] = [make("li"), make("li")];
    first.append(make("p", t.aiCopy), prompt, copy);
    second.append(make("p", t.aiPaste), answer, read, message);
    steps.append(first, second);
    area.append(steps);
    const foot = make("footer");
    foot.append(button(t.backToList, () => this.draw()));
    this.dialog.className = "with-ai";
    this.dialog.replaceChildren(make("h2", t.ai), area, foot);
  }
}

