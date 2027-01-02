// The network: everything that is linked, over the map or beside the open page. The
// family tree and the organization chart are other pictures of the same links.
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type Simulation, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";
import { backend, type Overview, type Tie } from "./backend";
import type { Chart, Said } from "./charts";
import { drawChart } from "./charts-draw";
import { detailsText } from "./details";
import { $, make, withIcon } from "./dom";
import { familyTree } from "./family";
import { byHeading, Filter } from "./filter";
import { bySpecies } from "./word-lists";
import { KEYS } from "./keys";
import { icon, lookOf, plainLookOf } from "./look";
import { onColors } from "./own-colors";
import { colorOf, draw, KINDS, type Camera, type Dot, type Kind, type Line } from "./network-draw";
import { organizationChart } from "./organizations";
import type { Space } from "./network-3d";
import { canReset } from "./reset-camera";
import { calm } from "./screens";
import { texts } from "./texts";
import { withKeys } from "./tip";

/** Of the ready types of links, by their keys, so that renaming one keeps its color. */
const OF_KEY: Record<string, Kind> = { allied_with: "ally", enemy_of: "enemy", member_of: "member" };
export const kindOf = ({ key }: Pick<Tie, "key">): Kind => OF_KEY[key ?? ""] ?? "other";

type Placed = Dot & SimulationNodeDatum & { x: number; y: number };
type Joined = Line & SimulationLinkDatum<Placed> & { source: Placed; target: Placed };

/** How long the first picture may be worked on before it is shown, in milliseconds. */
const FIRST = 60;
/** The same without movement, where there is only the finished one. */
const FIRST_CALM = 600;
const BEND = 26;
const NEAREST = 3;
/** By itself the camera does not come closer than this. */
const CLOSE = 1.6;
const FARTHEST = 0.04;
/** For the cards of a chart, which are larger than dots. */
const CLOSE_CHART = 1.1;
const CHART_AROUND_CHOSEN = 0.6;
/** A smaller movement of the pointer is a click. */
const CLICK = 4;

/** Whether the links are shown in space is remembered on this computer. */
const IN_SPACE = "network in 3D";

const VIEWS = ["links", "family", "organizations"] as const;
export type View = (typeof VIEWS)[number];

export type NetworkOptions = {
  overview: () => Overview;
  openRecord: (id: string) => void;
  /** A right-click on a record. */
  menu: (record: string, at: { x: number; y: number }) => void;
  /** It was opened or closed. */
  changed: () => void;
};

export class Network {
  private readonly area = $("web");
  private readonly canvas = this.area.querySelector("canvas")!;
  private readonly context = this.canvas.getContext("2d")!;
  private ties: Tie[] = [];
  /** Which state of the data they are from. */
  private readFrom = "";
  private readonly hidden = new Set<Kind>();
  /** Which headings are shown. Without this a large world is a tangle. */
  private readonly filter = new Filter(() => this.sift(), { kept: "network" });
  /** What stays finds its place anew, since what was between is gone. */
  private stirred = false;
  private view: View = "links";
  private chart: Chart | undefined;
  /** What the chart was made from. */
  private chartFrom = "";
  private aroundChosen: ReturnType<Chart["around"]> | undefined;
  private names = new Map<string, string>();
  private dots: Placed[] = [];
  private lines: Joined[] = [];
  /** Where they stood, so that nothing jumps when one is added or it is opened again. */
  private readonly places = new Map<string, { x: number; y: number }>();
  private simulation: Simulation<Placed, Joined> | undefined;
  private shown = "";
  private chosen: string | undefined;
  private over: string | undefined;
  private readonly camera: Camera = { x: 0, y: 0, zoom: 1 };
  /** What the camera keeps in view, until the user moves it. */
  private follows: "all" | "chosen" | undefined = "all";
  private frame: number | undefined;
  private last = 0;
  /** The links in 3D, while they are shown so. */
  private space: Space | undefined;
  private inSpace = localStorage.getItem(IN_SPACE) !== null;
  /** Without 3D graphics it stays flat. */
  private flat = false;

  constructor(private readonly options: NetworkOptions) {
    this.area.setAttribute("aria-label", texts.network);
    const views = $("web-views");
    views.setAttribute("aria-label", texts.networkViews);
    for (const view of VIEWS) {
      const show = make("button", texts.networkView[view].name);
      show.type = "button";
      show.dataset.view = view;
      show.title = texts.networkView[view].help;
      show.onclick = () => this.show(view);
      views.append(show);
    }
    $("web-kinds").before(this.filter.button);
    const close = $("close-web");
    close.append(icon("close"));
    close.title = texts.closeNetwork;
    close.setAttribute("aria-label", texts.closeNetwork);
    close.onclick = () => this.close();
    const all = $("web-all");
    withKeys(withIcon(all, "camera", texts.resetCamera), KEYS.resetCamera);
    all.onclick = () => {
      this.reset();
      // So that one can fly on at once.
      this.space?.takeKeys();
    };
    canReset(this.area, () => this.reset());
    $("web-3d").onclick = () => {
      // After it failed, this is another try.
      this.inSpace = !this.wantsSpace;
      this.flat = false;
      if (this.inSpace) localStorage.setItem(IN_SPACE, "yes");
      else localStorage.removeItem(IN_SPACE);
      this.build();
      void this.enter().then(() => this.space?.takeKeys());
    };
    this.listen();
    // It also tells each step while the network moves beside a page.
    new ResizeObserver(() => this.wake()).observe(this.area);
    new ResizeObserver(() => this.measure()).observe(this.area.parentElement!);
    void document.fonts.ready.then(() => this.wake());
    // A color that is being chosen changes many times in a second.
    let timer: number | undefined;
    onColors(() => {
      clearTimeout(timer);
      timer = window.setTimeout(() => this.isOpen && this.build(), 120);
    });
  }

  get isOpen() {
    return !this.area.hidden;
  }

  async open() {
    this.area.hidden = false;
    document.body.toggleAttribute("data-web", true);
    this.measure();
    this.options.changed();
    this.follows = this.chosen ? "chosen" : "all";
    await this.enter();
    await this.refresh();
  }

  close() {
    if (!this.isOpen) return;
    this.area.hidden = true;
    this.filter.close();
    document.body.toggleAttribute("data-web", false);
    this.leave();
    this.simulation?.stop();
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.options.changed();
  }

  /** Whether the links are to be seen in 3D now. */
  private get wantsSpace() {
    return this.isOpen && this.inSpace && !this.flat && this.view === "links";
  }

  /** Brings the 3D picture, or takes it away. What it needs is loaded with the first one. */
  private async enter() {
    if (!this.wantsSpace) return this.leave();
    if (this.space) return;
    const failed = () => {
      this.flat = true;
      this.leave();
      this.build();
    };
    try {
      const { Space } = await import("./network-3d");
      if (this.space || !this.wantsSpace) return;
      this.space = new Space(this.area, { label: texts.network, openRecord: this.options.openRecord, menu: this.options.menu, failed });
    } catch (error) {
      console.error(error);
      return failed();
    }
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.simulation?.stop();
    this.mark();
    if (this.readFrom) this.build();
  }

  private leave() {
    this.space?.close();
    this.space = undefined;
    this.mark();
  }

  /** In 3D it takes all of the room while no page is open. */
  private mark() {
    const before = document.body.hasAttribute("data-web-3d");
    this.canvas.hidden = !!this.space;
    document.body.toggleAttribute("data-web-3d", !!this.space);
    if (before !== !!this.space) this.options.changed();
  }

  private show(view: View) {
    if (view === this.view) return;
    this.view = view;
    this.over = undefined;
    if (view !== "links") this.simulation?.stop();
    void this.enter();
    this.build();
    this.follows = this.isShown(this.chosen) ? "chosen" : "all";
    // Another picture has other places, so there is no way from one to the other.
    this.jump();
    this.wake();
  }

  /** Marks the record whose page is open. */
  choose(record: string | undefined) {
    if (record === this.chosen) return;
    this.chosen = record;
    if (!this.isOpen) return;
    // One without links stands alone, as long as it is chosen.
    this.build();
    // In 3D that comes with what is shown.
    if (!this.space) this.follow(this.isShown(record) ? "chosen" : "all");
  }

  /** The user chose other headings. */
  private sift() {
    this.stirred = true;
    this.build();
    this.stirred = false;
    this.follow(this.chosen ? "chosen" : "all");
  }

  private isShown(record: string | undefined) {
    if (!record) return false;
    return this.chart ? this.chart.cards.some((c) => c.record === record) : true;
  }

  /** Reads the links again if anything was written since. */
  async refresh() {
    if (!this.isOpen) return;
    const { revision } = this.options.overview();
    const from = `${backend.openPlace()} ${revision}`;
    if (from !== this.readFrom) {
      const ties = await backend.network();
      // Meanwhile another world may be open.
      if (from !== `${backend.openPlace()} ${this.options.overview().revision}`) return;
      this.ties = ties;
      this.readFrom = from;
    }
    this.build();
  }

  /** For the self-test: where a record stands in the window, and how its links look. */
  dot(name: string) {
    const dot = this.chart ? this.chart.cards.find((c) => this.names.get(c.record) === name) : this.dots.find((d) => d.name === name);
    if (!dot) return undefined;
    const { left, top } = this.area.getBoundingClientRect();
    if (this.space) {
      const spot = this.space.spot(name);
      return spot && { x: left + spot.x, y: top + spot.y };
    }
    const { x, y } = this.onScreen(dot);
    return { x: left + x, y: top + y };
  }
  /** For the self-test: how fine the 3D picture is. */
  set detail(to: number) {
    this.space!.setDetail(to);
  }
  get state() {
    return {
      names: this.dots.map((d) => d.name).sort(),
      kinds: this.lines.map((l) => l.kind).sort(),
      cards: this.chart?.cards.map(({ record, note, ...place }) => ({
        ...place,
        name: this.names.get(record)!,
        note: this.aroundChosen?.words.get(record) || note,
      })),
      strokes: this.chart?.strokes,
      chosen: this.chosen,
      still: this.space ? this.space.state.still : this.frame === undefined,
      space: this.space?.state,
    };
  }

  // ---- what there is ----------------------------------------------------------------

  private build() {
    const { records, calendar } = this.options.overview();
    const known = new Map(records.map((r) => [r.id, r]));
    this.names = new Map(records.map((r) => [r.id, r.name]));
    const ties = this.ties.filter((t) => known.has(t.from) && known.has(t.to));
    for (const show of $("web-views").children as HTMLCollectionOf<HTMLElement>) show.setAttribute("aria-pressed", String(show.dataset.view === this.view));
    $("web-kinds").hidden = this.view !== "links";
    const in3d = $("web-3d");
    in3d.hidden = this.view !== "links";
    in3d.textContent = this.wantsSpace ? texts.show2d : texts.show3d;
    in3d.title = this.wantsSpace ? texts.networkFlatHelp : texts.network3dHelp;
    $("web-empty").textContent = texts.networkView[this.view].empty;
    if (this.view !== "links") {
      this.filter.close();
      this.filter.button.hidden = true;
      return this.buildChart(this.view, ties);
    }
    this.chart = this.aroundChosen = undefined;
    const linked = new Set(ties.flatMap((t) => [t.from, t.to]));
    const { filter } = this;
    const about = [...linked].map((id) => [id, id] as const);
    filter.show(backend.openPlace() ?? "", [byHeading(this.options.overview(), about), bySpecies(this.options.overview(), about)]);
    // The open page stays, with its links to what is shown.
    const passes = (id: string) => id === this.chosen || filter.passes(id);
    const sifted = ties.filter((t) => passes(t.from) && passes(t.to));
    this.showKinds(sifted);
    const joined = new Set(sifted.flatMap((t) => [t.from, t.to]));
    const alone = [...linked].filter((id) => filter.passes(id) && !joined.has(id)).length;
    const told = [filter.isOn && texts.filter.network(filter.shown, filter.total, alone), texts.networkFoot(records.length - linked.size, this.space ? "space" : this.flat ? "no3d" : "flat")];
    $("web-foot").textContent = ties.length ? told.filter(Boolean).join(" ") : "";
    const seen = sifted.filter((t) => !this.hidden.has(kindOf(t)));
    const degree = new Map<string, number>();
    const pairs = new Map<string, number>();
    const pair = (t: Tie) => (t.from < t.to ? `${t.from} ${t.to}` : `${t.to} ${t.from}`);
    for (const tie of seen) {
      for (const end of [tie.from, tie.to]) degree.set(end, (degree.get(end) ?? 0) + 1);
      pairs.set(pair(tie), (pairs.get(pair(tie)) ?? 0) + 1);
    }
    if (this.chosen && known.has(this.chosen) && !degree.has(this.chosen)) degree.set(this.chosen, 0);
    $("web-empty").hidden = degree.size > 0;
    if (ties.length) $("web-empty").textContent = texts.filter.noneLinked;

    for (const { id, x, y } of this.dots) this.places.set(id, { x, y });
    const before = new Map(this.dots.map((d) => [d.id, d]));
    const dots = new Map<string, Placed>();
    for (const [id, links] of degree) {
      const now = { id, name: known.get(id)!.name, look: lookOf(id), size: Math.min(24, 9 + 2.2 * Math.sqrt(links)) };
      // The same object goes on, since it may be held just now.
      const dot = before.get(id);
      dots.set(id, dot ? Object.assign(dot, now) : ({ ...now, ...this.places.get(id) } as Placed));
    }
    const drawn = new Map<string, number>();
    this.lines = seen.map((tie) => {
      const [many, nth] = [pairs.get(pair(tie))!, drawn.get(pair(tie)) ?? 0];
      drawn.set(pair(tie), nth + 1);
      return {
        id: tie.id,
        source: dots.get(tie.from)!,
        target: dots.get(tie.to)!,
        kind: kindOf(tie),
        name: tie.name,
        inverse: tie.inverse,
        unsure: tie.details.truth !== "true",
        said: detailsText(tie.details, calendar),
        bend: (nth - (many - 1) / 2) * BEND,
      };
    });
    // New ones begin beside what they are linked to.
    for (const { source, target } of this.lines) {
      for (const [one, other] of [[source, target], [target, source]]) {
        if (one.x === undefined && other.x !== undefined) [one.x, one.y] = [other.x + 40, other.y + 30];
      }
    }
    this.dots = [...dots.values()];
    if (this.space) return this.space.show(this.dots, this.lines, degree, this.chosen, this.stirred);
    const shape = JSON.stringify([this.dots.map((d) => d.id).sort(), this.lines.map((l) => l.id).sort()]);
    if (shape !== this.shown) this.arrange();
    this.shown = shape;
    this.wake();
  }

  private buildChart(view: Exclude<View, "links">, ties: Tie[]) {
    const { calendar } = this.options.overview();
    const from = `${view} ${this.readFrom}`;
    if (!this.chart || from !== this.chartFrom) {
      const said = ties.map((tie): Said => ({ tie, sure: tie.details.truth === "true", said: detailsText(tie.details, calendar) }));
      const nameOf = (id: string) => this.names.get(id)!;
      this.chart =
        view === "family"
          ? familyTree(said, nameOf)
          : organizationChart(said, {
              nameOf,
              isOrganization: (id) => plainLookOf(id).color === "organization",
              isRealm: (id) => plainLookOf(id).color === "nation",
            });
      this.chartFrom = from;
    }
    const { cards } = this.chart;
    const shown = this.isShown(this.chosen);
    this.aroundChosen = shown ? this.chart.around(this.chosen!) : undefined;
    $("web-empty").hidden = cards.length > 0;
    const { foot, without } = texts.networkView[view];
    const missing = this.chosen && !shown && this.names.get(this.chosen);
    $("web-foot").textContent = !cards.length ? "" : missing ? without(missing) : foot;
    this.wake();
  }

  private showKinds(ties: Tie[]) {
    const count = { ally: 0, enemy: 0, member: 0, other: 0 };
    for (const tie of ties) count[kindOf(tie)]++;
    const kinds = KINDS.map((kind) => {
      const show = make("button", texts.linkKinds[kind]);
      show.type = "button";
      show.dataset.kind = kind;
      show.append(make("small", String(count[kind])));
      show.style.setProperty("--kind", `var(--${this.space && kind === "other" ? "nerve" : colorOf[kind]})`);
      show.title = texts.hideLinks(texts.linkKinds[kind], count[kind]);
      show.setAttribute("aria-pressed", String(!this.hidden.has(kind)));
      show.onclick = () => {
        if (!this.hidden.delete(kind)) this.hidden.add(kind);
        this.build();
        document.querySelector<HTMLElement>(`#web-kinds [data-kind="${kind}"]`)?.focus();
      };
      return show;
    });
    $("web-kinds").replaceChildren(...kinds);
  }

  // ---- where it stands ----------------------------------------------------------------

  private arrange() {
    this.simulation?.stop();
    const fresh = this.dots.filter((d) => d.x === undefined).length > this.dots.length / 2;
    const large = this.dots.length > 600;
    this.simulation = forceSimulation<Placed, Joined>(this.dots)
      .force("link", forceLink<Placed, Joined>(this.lines).distance((l) => 150 + l.source.size + l.target.size))
      .force("apart", forceManyBody<Placed>().strength(-900).distanceMax(1200).theta(large ? 1.2 : 0.9))
      .force("room", forceCollide<Placed>((d) => d.size + 16))
      // Groups without a link between them do not drift away.
      .force("x", forceX<Placed>().strength(0.045))
      .force("y", forceY<Placed>().strength(0.06))
      .alpha(fresh || this.stirred ? 1 : 0.35)
      .alphaDecay(large ? 0.045 : 0.03)
      .stop();
    const end = performance.now() + (calm() ? FIRST_CALM : FIRST);
    while (performance.now() < end && this.moves) this.simulation.tick();
    if (calm()) this.simulation.alpha(0);
    if (fresh) this.jump();
  }

  private get moves() {
    return !this.chart && !!this.simulation && this.simulation.alpha() > this.simulation.alphaMin();
  }

  // ---- what is in view ------------------------------------------------------------------

  private get size() {
    return { width: this.area.clientWidth, height: this.area.clientHeight };
  }

  private onScreen({ x, y }: { x: number; y: number }) {
    const { width, height } = this.size;
    const { camera } = this;
    return { x: (x - camera.x) * camera.zoom + width / 2, y: (y - camera.y) * camera.zoom + height / 2 };
  }

  private inWorld(x: number, y: number) {
    const { width, height } = this.size;
    const { camera } = this;
    return { x: (x - width / 2) / camera.zoom + camera.x, y: (y - height / 2) / camera.zoom + camera.y };
  }

  private follow(what: "all" | "chosen") {
    if (this.space) return this.space.follow(what);
    this.follows = what;
    if (calm()) this.jump();
    this.wake();
  }

  /** Everything is seen again, as when it was opened without a page. */
  private reset() {
    if (this.space) this.space.reset();
    else this.follow("all");
  }

  /** The user cannot move the camera away from everything and get lost. */
  private stay() {
    const all: { x: number; y: number }[] = this.chart?.cards ?? this.dots;
    if (!all.length) return;
    const within = (at: number, places: number[]) => Math.max(Math.min(...places), Math.min(Math.max(...places), at));
    this.camera.x = within(this.camera.x, all.map((d) => d.x));
    this.camera.y = within(this.camera.y, all.map((d) => d.y));
  }

  /** Where the camera has to be for what it follows. */
  private goal(): Camera | undefined {
    const { chart } = this;
    const chosen = chart ? chart.cards.find((c) => c.record === this.chosen) : this.dots.find((d) => d.id === this.chosen);
    let some: { x: number; y: number }[] = chart?.cards ?? this.dots;
    if (chart && this.follows === "chosen" && chosen) {
      some = [chosen, ...chart.cards.filter((c) => this.aroundChosen!.nearest.has(c.record))];
    } else if (this.follows === "chosen" && chosen) {
      some = [chosen, ...this.lines.flatMap((l) => (l.source === chosen ? [l.target] : l.target === chosen ? [l.source] : []))];
    }
    if (!some.length || !this.follows) return undefined;
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const { x, y } of some) {
      [left, right] = [Math.min(left, x), Math.max(right, x)];
      [top, bottom] = [Math.min(top, y), Math.max(bottom, y)];
    }
    const { width, height } = this.size;
    const [closest, least] = chart ? [CLOSE_CHART, CHART_AROUND_CHOSEN] : [CLOSE, 0.45];
    if (chart) [left, right, top, bottom] = [left - 100, right + 100, top - 25, bottom + 25];
    // Room for the names, and for the line of buttons above.
    const [wide, high] = [Math.max(80, width - (chart ? 40 : 170)), Math.max(80, height - 190)];
    if (this.follows === "chosen" && chosen) {
      // The chosen one is in the middle.
      const reach = Math.max(0.01, (2 * Math.max(right - chosen.x, chosen.x - left)) / wide, (2 * Math.max(bottom - chosen.y, chosen.y - top)) / high);
      return { x: chosen.x, y: chosen.y, zoom: Math.max(least, Math.min(closest, 1 / reach)) };
    }
    const zoom = Math.max(FARTHEST, Math.min(closest, wide / Math.max(1, right - left), high / Math.max(1, bottom - top)));
    return { x: (left + right) / 2, y: (top + bottom) / 2, zoom };
  }

  private jump() {
    Object.assign(this.camera, this.goal());
  }

  /** Brings the camera closer to its goal, and tells whether it is there. */
  private approach(passed: number): boolean {
    const goal = this.goal();
    if (!goal) return true;
    const { camera } = this;
    const part = 1 - Math.exp(-passed / 110);
    const far = Math.hypot(goal.x - camera.x, goal.y - camera.y) * camera.zoom > 0.4 || Math.abs(Math.log(goal.zoom / camera.zoom)) > 0.002;
    if (!far) {
      Object.assign(camera, goal);
      return true;
    }
    camera.x += (goal.x - camera.x) * part;
    camera.y += (goal.y - camera.y) * part;
    camera.zoom *= (goal.zoom / camera.zoom) ** part;
    return false;
  }

  // ---- drawing ------------------------------------------------------------------------------

  private measure() {
    if (!this.isOpen) return;
    if (this.space) return this.space.measure();
    const { clientWidth, clientHeight } = this.area.parentElement!;
    const [width, height] = [clientWidth, clientHeight].map((n) => Math.round(n * devicePixelRatio));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      Object.assign(this.canvas, { width, height });
      Object.assign(this.canvas.style, { width: `${clientWidth}px`, height: `${clientHeight}px` });
    }
    this.wake();
  }

  /** Draws, and goes on as long as something moves. */
  private wake() {
    if (this.space) return this.space.wake();
    if (!this.isOpen || this.frame !== undefined) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(() => this.step());
  }

  private step() {
    this.frame = undefined;
    const now = performance.now();
    // After a pause the first step is a small one.
    const passed = Math.min(50, Math.max(8, now - this.last));
    if (this.moves) this.simulation!.tick();
    const there = this.approach(passed);
    const { width, height } = this.size;
    if (this.canvas.width !== Math.round(this.area.parentElement!.clientWidth * devicePixelRatio)) this.measure();
    const { chart, camera } = this;
    if (chart) {
      const about = (id: string) => ({ name: this.names.get(id) ?? "", look: lookOf(id) });
      drawChart(this.context, { chart, camera, width, height, chosen: this.chosen && this.aroundChosen && this.chosen, over: this.over, words: this.aroundChosen?.words, about });
    } else draw(this.context, {
      dots: this.dots,
      lines: this.lines,
      camera: this.camera,
      width,
      height,
      focus: this.chosen ?? this.over,
      over: this.over,
    });
    this.last = now;
    if (this.moves || !there) this.frame ??= requestAnimationFrame(() => this.step());
  }

  // ---- the pointer -----------------------------------------------------------------------------

  /** The record that is there. */
  private find(x: number, y: number): { id: string; dot?: Placed } | undefined {
    const at = this.inWorld(x, y);
    if (this.chart) {
      const card = this.chart.cards.find((c) => Math.abs(c.x - at.x) <= c.width / 2 && Math.abs(c.y - at.y) <= c.height / 2);
      return card && { id: card.record };
    }
    let [nearest, best] = [undefined as Placed | undefined, Infinity];
    for (const dot of this.dots) {
      const distance = Math.hypot(dot.x - at.x, dot.y - at.y) - dot.size;
      if (distance < best) [nearest, best] = [dot, distance];
    }
    return nearest && best * this.camera.zoom < 6 ? { id: nearest.id, dot: nearest } : undefined;
  }

  private listen() {
    const { canvas } = this;
    let held: { found: ReturnType<Network["find"]>; x: number; y: number; moved: boolean } | undefined;
    const point = (dot: { id: string } | undefined) => {
      canvas.classList.toggle("over", !!dot);
      if (dot?.id === this.over) return;
      this.over = dot?.id;
      this.wake();
    };
    const release = () => {
      const dot = held?.found?.dot;
      if (dot) dot.fx = dot.fy = null;
      held = undefined;
      canvas.classList.remove("held");
    };
    canvas.onpointerdown = (event) => {
      if (event.button) return;
      held = { found: this.find(event.offsetX, event.offsetY), x: event.offsetX, y: event.offsetY, moved: false };
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // One that a script makes cannot be held.
      }
    };
    canvas.onpointermove = (event) => {
      const [x, y] = [event.offsetX, event.offsetY];
      if (!held) return point(this.find(x, y));
      if (!held.moved && Math.hypot(x - held.x, y - held.y) < CLICK) return;
      held.moved = true;
      this.follows = undefined;
      canvas.classList.add("held");
      const dot = held.found?.dot;
      if (dot) {
        const to = this.inWorld(x, y);
        Object.assign(dot, { fx: to.x, fy: to.y, ...to });
        // The others follow it.
        if (this.simulation && !calm() && this.simulation.alpha() < 0.2) this.simulation.alpha(0.2);
      } else {
        this.camera.x -= (x - held.x) / this.camera.zoom;
        this.camera.y -= (y - held.y) / this.camera.zoom;
        this.stay();
        [held.x, held.y] = [x, y];
      }
      this.wake();
    };
    canvas.onpointerup = () => {
      const clicked = held && !held.moved ? held.found : undefined;
      release();
      if (clicked) this.options.openRecord(clicked.id);
    };
    canvas.oncontextmenu = (event) => {
      event.preventDefault();
      const found = this.find(event.offsetX, event.offsetY);
      if (found) this.options.menu(found.id, { x: event.clientX, y: event.clientY });
    };
    canvas.onpointercancel = release;
    canvas.onpointerleave = () => {
      if (!held) point(undefined);
    };
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        this.follows = undefined;
        const before = this.inWorld(event.offsetX, event.offsetY);
        // Some mice tell of lines and not of pixels. Two fingers that spread tell of little.
        const by = event.deltaY * (event.deltaMode ? 30 : 1) * (event.ctrlKey ? 0.01 : 0.0016);
        this.camera.zoom = Math.max(FARTHEST, Math.min(NEAREST, this.camera.zoom * Math.exp(-by)));
        // What is under the pointer stays there.
        const after = this.inWorld(event.offsetX, event.offsetY);
        this.camera.x += before.x - after.x;
        this.camera.y += before.y - after.y;
        this.stay();
        this.wake();
      },
      { passive: false },
    );
  }
}
