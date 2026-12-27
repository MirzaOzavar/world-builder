// Main roads between two pins: choosing the pins, finding the way, and what can be
// done with a road.
import { backend, type MapView, type Road } from "./backend";
import { kindsOf } from "./coast-map";
import { askName, button, make, withIcon } from "./dom";
import { groundOf } from "./ground";
import { pathOf, placeOf } from "./lines";
import type { MapScreen } from "./map";
import { texts } from "./texts";
import { findWay } from "./way";

type Window = {
  /** The map that is shown, as it is known now. */
  view: () => MapView | undefined;
  map: () => MapScreen | undefined;
  /** Shows which pins are chosen. */
  mark: (...pins: string[]) => void;
  /** The line under the map. */
  foot: (...content: HTMLElement[]) => void;
  /** Keeps what was changed on the map, and reads everything again. */
  refresh: () => Promise<void>;
  /** Puts away what else is done with the map. */
  begin: () => void;
  run: (work: Promise<unknown>) => void;
};

export class Roads {
  /** The pins are being chosen; `from` is the first one. */
  private choosing: { from?: string } | undefined;
  /** One after the other, so that a road sees those before it. */
  private last: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly start: HTMLElement,
    private readonly window: Window,
  ) {
    start.textContent = texts.newRoad;
    start.title = texts.newRoadHelp;
    start.onclick = () => (this.choosing ? this.stop() : this.choose());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.choosing) this.stop();
    });
    this.press();
  }

  /** Whether a road can be made on the map that is shown. */
  offer() {
    this.start.hidden = !this.window.view() || !this.window.map();
  }

  private press() {
    this.start.setAttribute("aria-pressed", String(!!this.choosing));
  }

  private get pins() {
    return this.window.view()?.pins ?? [];
  }
  private label(pin: string) {
    return this.pins.find((p) => p.id === pin)?.label ?? "";
  }
  private road(id: string) {
    return this.window.view()?.roads.find((r) => r.id === id);
  }

  // ---- making one ----------------------------------------------------------------------

  /** Asks for the pins, or only for the second one. */
  choose(from?: string) {
    const { foot, begin, mark } = this.window;
    begin();
    if (this.pins.length < 2) return foot(make("span", texts.roadNeedsPins));
    this.choosing = { from };
    this.press();
    foot(make("span", from ? texts.roadTo(this.label(from)) : texts.roadFrom), button(texts.cancel, () => this.stop()));
    mark(...(from ? [from] : []));
  }

  stop() {
    if (!this.choosing) return;
    this.choosing = undefined;
    this.press();
    this.window.foot();
  }

  /** Tells whether a click on a pin was meant for a road. */
  pick(pin: string): boolean {
    if (!this.choosing) return false;
    const { from } = this.choosing;
    if (!from) this.choose(pin);
    else if (from !== pin) {
      this.choosing = undefined;
      this.press();
      this.window.run(this.build(from, pin));
    }
    return true;
  }

  private async build(from: string, to: string) {
    const { view, foot, refresh } = this.window;
    const map = view()?.id;
    const known = view()?.roads.find((r) => [r.from, r.to].every((end) => end === from || end === to));
    if (known) return this.open(known.id);
    foot(make("span", texts.findingWay));
    const names = [this.label(from), this.label(to)];
    const points = await this.way(from, to);
    // Meanwhile another map may be shown.
    if (view()?.id !== map || !map) return;
    if (!points) return foot(make("span", texts.noWay(names[0], names[1])));
    const road = await backend.addRoad(map, from, to, points);
    await refresh();
    this.open(road);
  }

  /** The way between two pins, on the ground as it is now. `own` is the road that is
   * looked for again. */
  private way(from: string, to: string, own?: string): Promise<Road["points"] | undefined> {
    const search = async () => {
      await this.window.refresh();
      const now = this.window.view();
      const [a, b] = [from, to].map((id) => now?.pins.find((p) => p.id === id));
      if (!now || !a || !b) return;
      const relief = await groundOf(now, await kindsOf(now));
      const roads = now.roads.filter((r) => r.id !== own).map((r) => pathOf(r, now.pins));
      return findWay({ relief, from: placeOf(a), to: placeOf(b), roads });
    };
    const found = this.last.then(search);
    this.last = found.catch(() => {});
    return found;
  }

  // ---- one that is there ------------------------------------------------------------------

  /** Marks a road, and offers under the map what can be done with it. */
  open(id: string) {
    const road = this.road(id);
    const { foot, map, view, run, refresh } = this.window;
    if (!road) return;
    const again = (work: Promise<unknown>) => run(work.then(refresh).then(() => this.open(id)));
    const hidden = !view()!.open || this.pins.some((p) => (p.id === road.from || p.id === road.to) && !p.open);
    foot(
      make("strong", road.label),
      button(texts.rename, () => askName(texts.newNameFor(road.label), texts.rename, road.label, (name) => again(backend.renameRoad(id, name)))),
      button(texts.findWayAgain, () => run(this.findAgain(id))),
      button(road.open ? texts.hidePin : texts.showPin, () => again(backend.setOpen(id, !road.open))),
      withIcon(button("", () => run(this.remove(id)), "remove"), "trash", texts.removeRoad),
      ...(road.open && hidden ? [make("span", texts.roadStillHidden)] : []),
    );
    map()?.markRoad(id);
  }

  /** After the land was changed. */
  private async findAgain(id: string) {
    const { foot } = this.window;
    foot(make("span", texts.findingWay));
    if (await this.lead(id)) return this.open(id);
    const road = this.road(id);
    if (road) foot(make("span", texts.noWay(this.label(road.from), this.label(road.to))));
  }

  /** Gives a road the way that is the best now. Without any it stays as it is. */
  private async lead(id: string): Promise<boolean> {
    const road = this.road(id);
    const points = road && (await this.way(road.from, road.to, id));
    if (!points) return false;
    await backend.moveRoad(id, points);
    await this.window.refresh();
    return true;
  }

  /** The roads of a pin that was moved go to its new place. */
  async follow(pin: string) {
    const roads = this.window.view()?.roads.filter((r) => r.from === pin || r.to === pin) ?? [];
    for (const { id, label } of roads) {
      if (!(await this.lead(id)) && this.road(id)) this.window.foot(make("span", texts.noWayFor(label)));
    }
  }

  private async remove(id: string) {
    const { foot, refresh, run } = this.window;
    const name = this.road(id)?.label ?? "";
    await backend.deletePart(id);
    await refresh();
    const undo = async () => {
      await backend.bringBack(id);
      await refresh();
      this.open(id);
    };
    foot(make("span", texts.roadRemoved(name)), button(texts.undo, () => run(undo())));
  }
}
