// Main roads between two pins: choosing the pins, finding the way, shaping it by hand,
// and what else can be done with a road.
import { backend, type MapView, type Road } from "./backend";
import { crossings } from "./bridges";
import { kindsOf } from "./coast-map";
import type { Menu } from "./context-menu";
import { askName, button, make, withIcon } from "./dom";
import { groundOf } from "./ground";
import { asPlaces, asPoints, curve, jointsOf, nearest, pathOf, PIECES, placeOf, type Place } from "./lines";
import type { Handle, MapScreen } from "./map";
import { nameTool } from "./map-bar";
import { texts } from "./texts";
import { takesStroke, takingBack } from "./undo";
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

/** The way of a road, as it is kept. */
type Way = { points: Road["points"]; joints: Road["points"] | null };
/** The road that is open, and what can be undone of its shape. */
type Bending = { id: string; joints: Place[]; chosen?: number; now: Way; before: Way[] };
/** More joints than this nobody can tell apart. */
const MOST = 200;
/** Between two joints so close to each other no other one is offered, as a part of the map. */
const NEAR = 0.035;

export class Roads {
  /** The pins are being chosen; `from` is the first one. */
  private choosing: { from?: string } | undefined;
  /** What the user chose for new roads. */
  private straight = false;
  private use = false;
  /** One after the other, so that a road sees those before it. */
  private last: Promise<unknown> = Promise.resolve();
  private bending: Bending | undefined;
  /** A joint is being dragged. */
  private held = false;

  constructor(
    private readonly start: HTMLButtonElement,
    private readonly window: Window,
  ) {
    nameTool("add-road", texts.newRoad, texts.newRoadHelp);
    start.onclick = () => (this.choosing ? this.stop() : this.choose());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.choosing) this.stop();
    });
    this.press();
  }

  /** Whether a road can be made on the map that is shown. */
  offer() {
    this.start.disabled = !this.window.view() || !this.window.map();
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
  /** Where the pins of a road are. */
  private ends(road: Pick<Road, "from" | "to">): Place[] {
    return [road.from, road.to].flatMap((id) => this.pins.filter((p) => p.id === id).map(placeOf));
  }

  // ---- making one ----------------------------------------------------------------------

  /** Asks for the pins, or only for the second one. */
  choose(from?: string) {
    const { foot, begin, mark } = this.window;
    begin();
    if (this.pins.length < 2) return foot(make("span", texts.roadNeedsPins));
    this.choosing = { from };
    this.press();
    const kinds = [false, true].map((straight) => {
      const one = button(straight ? texts.straightRoad : texts.roadOverLand, () => {
        this.straight = straight;
        show();
      });
      one.title = straight ? texts.straightRoadHelp : texts.roadOverLandHelp;
      return one;
    });
    const kind = make("span", "", "road-kind");
    kind.append(kinds[1], kinds[0]);
    const input = make("input");
    input.type = "checkbox";
    input.checked = this.use;
    input.onchange = () => (this.use = input.checked);
    const use = make("label", "", "road-use");
    use.title = texts.useRoadsHelp;
    use.append(input, texts.useRoads);
    const show = () => {
      kinds.forEach((one, i) => one.setAttribute("aria-pressed", String(this.straight === !!i)));
      use.hidden = this.straight;
    };
    show();
    foot(make("span", from ? texts.roadTo(this.label(from)) : texts.roadFrom), kind, use, button(texts.cancel, () => this.stop()));
    mark(...(from ? [from] : []));
  }

  /** Ends choosing pins and shaping a road. */
  stop() {
    this.close();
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
      this.window.run(this.build(from, pin, this.straight));
    }
    return true;
  }

  private async build(from: string, to: string, straight: boolean) {
    const { view, foot, refresh, run } = this.window;
    const map = view()?.id;
    const known = view()?.roads.find((r) => [r.from, r.to].every((end) => end === from || end === to));
    if (known) return this.open(known.id);
    foot(make("span", texts.findingWay));
    const names = [this.label(from), this.label(to)];
    const points = straight ? asPoints(this.ends({ from, to })) : await this.way(from, to, this.use);
    // Meanwhile another map may be shown.
    if (view()?.id !== map || !map) return;
    if (!points) return foot(make("span", texts.noWay(names[0], names[1])), button(texts.straightInstead, () => run(this.build(from, to, true))));
    const road = await backend.addRoad(map, from, to, points, straight ? [] : null);
    await refresh();
    this.open(road);
  }

  /** The way between two pins, on the ground as it is now. `own` is the road that is
   * looked for again. */
  private way(from: string, to: string, use: boolean, own?: string): Promise<Road["points"] | undefined> {
    const search = async () => {
      await this.window.refresh();
      const now = this.window.view();
      const [a, b] = [from, to].map((id) => now?.pins.find((p) => p.id === id));
      if (!now || !a || !b) return;
      const relief = await groundOf(now, await kindsOf(now));
      const roads = now.roads.filter((r) => r.id !== own).map((r) => pathOf(r, now.pins));
      return findWay({ relief, from: placeOf(a), to: placeOf(b), roads, use });
    };
    const found = this.last.then(search);
    this.last = found.catch(() => {});
    return found;
  }

  // ---- one that is there ------------------------------------------------------------------

  /** Marks a road, and offers under the map what can be done with it. A click on the one
   * that is open already gives it a joint at this place. */
  open(id: string, at?: Place) {
    if (at && this.bending?.id === id) return this.addJoint(at);
    const road = this.road(id);
    const { foot, map, view, run, refresh } = this.window;
    if (!road) return;
    const ends = this.ends(road);
    const before = this.bending?.id === id ? this.bending.before : [];
    const now: Way = { points: road.points, joints: road.joints ?? null };
    const joints = road.joints ? asPlaces(road.joints) : jointsOf(pathOf(road, this.pins));
    const again = (work: Promise<unknown>) => run(work.then(refresh).then(() => this.open(id)));
    const hidden = !view()!.open || this.pins.some((p) => (p.id === road.from || p.id === road.to) && !p.open);
    const removes = button(texts.removeJoint, () => this.removeJoint(this.bending?.chosen), "remove-joint");
    removes.hidden = true;
    const warning = make("span", "", "warning");
    warning.hidden = true;
    foot(
      make("strong", road.label),
      ...(before.length ? [takesStroke(button(texts.undo, () => run(takingBack(() => this.undo()))))] : []),
      removes,
      button(texts.rename, () => askName(texts.newNameFor(road.label), texts.rename, road.label, (name) => again(backend.renameRoad(id, name)))),
      ...(now.joints?.length === 0 ? [] : [button(texts.straighten, () => run(this.shape([])))]),
      button(texts.findWayAgain, () => run(this.findAgain(id))),
      button(road.open ? texts.hidePin : texts.showPin, () => again(backend.setOpen(id, !road.open))),
      withIcon(button("", () => run(this.remove(id)), "remove"), "trash", texts.removeRoad),
      warning,
      make("span", texts.bendHelp),
      ...(road.open && hidden ? [make("span", texts.roadStillHidden)] : []),
    );
    map()?.markRoad(id);
    if (ends.length < 2) return;
    this.bending = { id, joints, now, before };
    this.showHandles();
    // Only the user's own shape can lead over a lake or the sea.
    if (now.joints) run(this.warn(id, warning));
  }

  /** What a right-click on it offers. */
  menu(id: string): Menu | undefined {
    const road = this.road(id);
    if (!road) return undefined;
    const { run } = this.window;
    const again = (work: Promise<unknown>) => run(work.then(this.window.refresh).then(() => this.open(id)));
    return {
      title: road.label,
      groups: [
        [
          { text: texts.openRoad, run: () => this.open(id) },
          { text: texts.findWayAgain, run: () => run(this.findAgain(id)) },
        ],
        [
          { text: texts.rename, sign: "text", run: () => askName(texts.newNameFor(road.label), texts.rename, road.label, (name) => again(backend.renameRoad(id, name))) },
          { text: road.open ? texts.hidePin : texts.showPin, sign: "eye", run: () => again(backend.setOpen(id, !road.open)) },
        ],
        [{ text: texts.removeRoad, sign: "trash", deletes: true, run: () => run(this.remove(id)) }],
      ],
    };
  }

  private async warn(id: string, warning: HTMLElement) {
    const view = this.window.view();
    const road = this.road(id);
    if (!view || !road) return;
    const { over } = crossings(pathOf(road, view.pins), await kindsOf(view));
    warning.textContent = over.size ? texts.roadOverWater([...over]) : "";
    warning.hidden = !over.size;
  }

  /** After the map or its roads changed. */
  redraw() {
    const { bending } = this;
    if (!bending || this.held) return;
    if (this.road(bending.id)) this.open(bending.id);
    else this.window.foot();
  }

  /** The road is not open any more. */
  close() {
    if (!this.bending) return;
    this.bending = undefined;
    this.held = false;
    this.window.map()?.bend([]);
  }

  // ---- shaping it --------------------------------------------------------------------------

  private showHandles() {
    const { bending } = this;
    const road = bending && this.road(bending.id);
    if (!road) return;
    const { joints, chosen } = bending;
    const [first, last] = this.ends(road);
    const all = [first, ...joints, last];
    const line = curve(all);
    const handle = (i: number, between: boolean, at: Place): Handle => ({
      at,
      between,
      chosen: !between && i === chosen,
      help: between ? texts.newJointHelp : texts.jointHelp,
      drag: (to) => {
        this.held = true;
        const next = between ? joints.toSpliced(i, 0, to) : joints.with(i, to);
        bending.joints = next;
        this.window.map()?.bendTo(road.id, curve([first, ...next, last]));
      },
      drop: () => {
        this.held = false;
        if (this.bending === bending) this.window.run(this.shape(bending.joints));
      },
      choose: () => {
        if (between) return this.addJoint(at);
        bending.chosen = i === chosen ? undefined : i;
        const removes = document.querySelector<HTMLElement>(".remove-joint");
        if (removes) removes.hidden = bending.chosen === undefined;
        this.showHandles();
      },
      remove: () => {
        if (!between) this.removeJoint(i);
      },
    });
    const middle = (i: number): Place => (joints.length ? line[i * PIECES + PIECES / 2] : [(first[0] + last[0]) / 2, (first[1] + last[1]) / 2]);
    const far = (i: number) => Math.hypot(all[i + 1][0] - all[i][0], all[i + 1][1] - all[i][1]) > NEAR;
    const betweens = all.slice(1).flatMap((_, i) => (far(i) && joints.length < MOST ? [handle(i, true, middle(i))] : []));
    this.window.map()?.bend([...betweens, ...joints.map((at, i) => handle(i, false, at))]);
  }

  /** On the line, so that the road keeps its shape until the joint is dragged. */
  private addJoint(at: Place) {
    const { bending } = this;
    const road = bending && this.road(bending.id);
    if (!road || bending.joints.length >= MOST) return;
    const [first, last] = this.ends(road);
    const all = [first, ...bending.joints, last];
    const line = curve(all);
    const parts = all.slice(1).map((_, i) => nearest(bending.joints.length ? line.slice(i * PIECES, (i + 1) * PIECES + 1) : line, at));
    const best = parts.reduce((least, part, i) => (part.away < parts[least].away ? i : least), 0);
    this.window.run(this.shape(bending.joints.toSpliced(best, 0, parts[best].at)));
  }

  private removeJoint(i: number | undefined) {
    if (this.bending && i !== undefined) this.window.run(this.shape(this.bending.joints.toSpliced(i, 1)));
  }

  /** Gives the open road the shape of these joints. */
  private async shape(joints: Place[]) {
    const { bending } = this;
    const road = bending && this.road(bending.id);
    if (!road) return;
    const [first, last] = this.ends(road);
    bending.joints = joints;
    await this.take(bending, { points: asPoints(curve([first, ...joints, last])), joints: asPoints(joints) });
  }

  /** Keeps another way of the open road, which can be undone. */
  private async take(bending: Bending, way: Way) {
    bending.before.push(bending.now);
    bending.now = way;
    await this.keep(bending, way);
  }

  private async keep({ id, before }: Bending, { points, joints }: Way) {
    await backend.moveRoad(id, points, joints);
    await this.window.refresh();
    // Something else may be open now, or the next joint is held already.
    if (this.held || this.bending?.id !== id || this.bending.before !== before) return;
    this.open(id);
  }

  private async undo() {
    const { bending } = this;
    const way = bending?.before.pop();
    if (!way) return;
    bending!.now = way;
    await this.keep(bending!, way);
  }

  /** Looks for the way over the land, in place of what it is now. */
  private async findAgain(id: string) {
    const { foot } = this.window;
    const { bending } = this;
    const road = this.road(id);
    if (!road || bending?.id !== id) return;
    foot(make("span", texts.findingWay));
    const points = await this.way(road.from, road.to, road.automatic || this.use, id);
    if (!points) return foot(make("span", texts.noWay(this.label(road.from), this.label(road.to))));
    this.bending = bending;
    await this.take(bending, { points, joints: null });
  }

  /** The roads of a pin that was moved go to its new place. One that was shaped by hand
   * keeps its joints, so only its end moves. */
  async follow(pin: string) {
    const roads = this.window.view()?.roads.filter((r) => !r.joints && (r.from === pin || r.to === pin)) ?? [];
    for (const { id, label, from, to, automatic } of roads) {
      const points = await this.way(from, to, automatic || this.use, id);
      // Meanwhile it may have been shaped or removed.
      const now = this.road(id);
      if (!now || now.joints) continue;
      if (points) {
        await backend.moveRoad(id, points);
        await this.window.refresh();
      } else this.window.foot(make("span", texts.noWayFor(label)));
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
    foot(make("span", texts.roadRemoved(name)), button(texts.undo, () => run(takingBack(undo))));
  }
}
