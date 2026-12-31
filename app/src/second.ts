// A second page beside the open one, to read while the other is written.
import { backend, type Overview, type Page } from "./backend";
import { $, button, make } from "./dom";
import { icon, lookOf, paint, type Sign } from "./look";
import { Reading } from "./reading";
import { lastOpened } from "./recent";
import { texts } from "./texts";

/** Names that are offered at once. */
const OFFERED = 30;

type Tell = {
  overview: () => Overview;
  /** The record that is open for writing, if one is. */
  openPage: () => string | undefined;
  /** Opens a record there. */
  write: (record: string) => Promise<void>;
  /** It opened or closed, and the room for everything else changed. */
  changed: () => void;
  onError: (error: unknown) => void;
};

export class Second {
  private readonly reading = new Reading();
  private readonly area = $("second");
  /** What was read here, the shown one last. */
  private way: string[] = [];
  /** The shown page as it was drawn. */
  private drawn = "";
  /** Counts what is asked for, so that a slow answer does not replace a later one. */
  private turn = 0;

  constructor(private readonly tell: Tell) {
    this.area.setAttribute("aria-label", texts.secondPage);
  }

  get isOpen() {
    return !this.area.hidden;
  }

  /** The record that is shown. */
  get record(): string | undefined {
    return this.isOpen ? this.way.at(-1) : undefined;
  }

  /** Opens it, to choose a record. */
  choose() {
    this.turn++;
    this.drawn = "";
    this.appear();
    const { records } = this.tell.overview();
    const find = make("input");
    find.type = "search";
    find.placeholder = texts.readWhich;
    find.setAttribute("aria-label", texts.readWhich);
    const list = make("div", "", "pick");
    const offer = () => {
      const word = find.value.trim().toLocaleLowerCase("tr");
      const known = new Map(records.map((r) => [r.id, r]));
      const last = lastOpened(backend.openPlace()!).flatMap((id) => known.get(id) ?? []);
      const starts = (name: string) => (name.toLocaleLowerCase("tr").startsWith(word) ? 0 : 1);
      const fit = word
        ? records.filter((r) => r.name.toLocaleLowerCase("tr").includes(word)).sort((a, b) => starts(a.name) - starts(b.name))
        : (last.length ? last : records).filter((r) => r.id !== this.tell.openPage());
      list.replaceChildren(
        ...fit.slice(0, OFFERED).map(({ id, name }) => {
          const look = lookOf(id);
          const entry = paint(button("", () => this.show(id)), look);
          entry.append(icon(look.sign), make("span", name));
          return entry;
        }),
        ...(fit.length ? [] : [make("p", texts.nothingFound, "hint")]),
      );
    };
    find.oninput = offer;
    find.onkeydown = (event) => {
      if (event.key === "Enter") list.querySelector("button")?.click();
      if (event.key === "Escape" && !find.value) this.way.length ? this.draw(true) : this.close();
    };
    offer();
    const head = this.head(make("h2", texts.secondPage), []);
    this.area.style.removeProperty("--topic");
    this.area.replaceChildren(head, find, list);
    this.area.scrollTop = 0;
    this.reading.close();
    find.focus();
  }

  /** Shows a record, as a step after the one before. */
  show(record: string) {
    if (this.way.at(-1) !== record) this.way.push(record);
    this.draw(true);
  }

  /** Something may have changed. What is read keeps its place. */
  refresh() {
    if (this.isOpen && this.drawn) this.draw(false);
  }

  private draw(anew: boolean) {
    void this.fill(anew).catch(this.tell.onError);
  }

  private async fill(anew: boolean): Promise<void> {
    const turn = ++this.turn;
    const record = this.way.at(-1);
    if (!record) return this.close();
    const page = await backend.page(record).catch(() => undefined);
    if (turn !== this.turn) return;
    if (!page) {
      // It was deleted.
      this.way = this.way.filter((id) => id !== record);
      return this.way.length ? this.fill(true) : this.close();
    }
    const { records, calendar } = this.tell.overview();
    const now = JSON.stringify([page, calendar, lookOf(record), this.tell.openPage() === record]);
    if (!anew && now === this.drawn) return;
    const top = anew ? 0 : this.area.scrollTop;
    this.drawn = now;
    this.appear();
    this.reading.close();
    const parts = this.reading.show(page, { records, calendar }, (id) => this.show(id));
    const body = make("div", "", "body");
    body.append(...(parts.length ? parts : [make("p", texts.nothingWritten, "hint")]));
    paint(this.area, lookOf(record));
    this.area.replaceChildren(this.head(make("h2", page.name), this.actions(page)), body);
    this.area.scrollTop = top;
  }

  private actions(page: Page): HTMLElement[] {
    const back = sign("back", texts.stepBack(), () => {
      this.way.pop();
      this.draw(true);
    });
    back.disabled = this.way.length < 2;
    const swap = sign("swap", texts.writeHere(page.name), () => void this.swap(page.id).catch(this.tell.onError));
    // Both show the same.
    swap.disabled = this.tell.openPage() === page.id;
    return [back, swap, sign("search", texts.readOther, () => this.choose())];
  }

  /** The two pages change places. */
  private async swap(record: string) {
    const before = this.tell.openPage();
    await this.tell.write(record);
    if (this.tell.openPage() !== record) return;
    if (before) {
      this.way = [before];
      await this.fill(true);
    } else this.close();
  }

  private head(name: HTMLElement, actions: HTMLElement[]) {
    const head = make("div", "", "head");
    head.append(name, ...actions, sign("close", texts.closeSecond, () => this.close()));
    return head;
  }

  private appear() {
    if (this.isOpen) return;
    this.area.hidden = false;
    document.body.toggleAttribute("data-second", true);
    this.tell.changed();
  }

  close() {
    this.turn++;
    if (!this.isOpen) return;
    this.area.hidden = true;
    this.way = [];
    this.drawn = "";
    this.reading.close();
    this.area.replaceChildren();
    document.body.removeAttribute("data-second");
    this.tell.changed();
  }
}

function sign(name: Sign, label: string, onclick: () => void) {
  const element = button("", onclick);
  element.append(icon(name));
  element.title = label;
  element.setAttribute("aria-label", label);
  return element;
}
