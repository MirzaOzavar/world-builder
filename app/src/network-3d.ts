// The links in space: a web of nerve cells to fly through. It stands in for the flat
// picture of `network.ts`, which tells it what there is.
import * as THREE from "three";
import { onRightClick } from "./context-menu";
import { withoutCard } from "./drawer";
import { make } from "./dom";
import { Nerves, along, type Cell, type Detail, type Fiber } from "./nerves";
import { chance, direction, Form } from "./network-form";
import { color, colorOfLook, KINDS, type Kind, type Line, Words } from "./network-draw";
import { Fps } from "./fps";
import { fixedLevel } from "./quality";
import { calm, mayMove } from "./screens";
import { onSetting } from "./settings";

/** What is linked, without a place. */
type Dot = Line["source"];

const VIEW = 50;
/** From near a cell is `NEAR` large, and with more links up to `MOST`. */
const NEAR = 10;
const MOST = 44;
/** How long the form may be worked on before it is shown, and then for each picture. */
const FIRST = 120;
const FIRST_CALM = 700;
const EACH = 7;
/** The lights need no more pictures in a second. */
const REST_FRAME = 1000 / 30;
const SLOW_FRAME = 28;
const CLICK = 4;
/** In units of the space for each second. */
const FLY = 420;
const STEEPEST = 1.45;
const MOST_NAMES = 60;
/** In pixels: from this radius on a cell has its name. */
const NAMES_FROM = 5;
/** The largest have theirs from everywhere. */
const LARGEST = 16;

/** What this computer can do. The next time starts from it. */
let quality = 0;
const DETAIL: (Detail & { pixels: number; moves: boolean })[] = [
  { pixels: 2, moves: true, cell: 5, fiber: [24, 7], twig: [8, 5], twigs: 5 },
  { pixels: 1.25, moves: true, cell: 3, fiber: [18, 5], twig: [7, 4], twigs: 4 },
  { pixels: 1, moves: true, cell: 2, fiber: [14, 4], twig: [5, 3], twigs: 2 },
  { pixels: 0.6, moves: false, cell: 1, fiber: [10, 3], twig: [4, 3], twigs: 0 },
];

/** How the keys fly: to the right, up, and ahead. By their place, so on every keyboard. */
const KEYS: Record<string, [number, number, number]> = {
  KeyW: [0, 0, 1],
  ArrowUp: [0, 0, 1],
  KeyS: [0, 0, -1],
  ArrowDown: [0, 0, -1],
  KeyD: [1, 0, 0],
  ArrowRight: [1, 0, 0],
  KeyA: [-1, 0, 0],
  ArrowLeft: [-1, 0, 0],
  KeyE: [0, 1, 0],
  KeyQ: [0, -1, 0],
};

const FIRST_TURN = 0.5;

const V = THREE.Vector3;
type Held = { found: number | undefined; x: number; y: number; moved: boolean; pan: boolean; around: THREE.Vector3 | undefined };

export class Space {
  private readonly box = make("div");
  private readonly canvas = make("canvas");
  private readonly context = this.canvas.getContext("2d")!;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly nerves = new Nerves();
  private readonly camera = new THREE.PerspectiveCamera(VIEW, 1, 3, 60_000);
  private cells: Cell[] = [];
  private lines: Line[] = [];
  private fibers: Fiber[] = [];
  private names = new Map<string, string>();
  private indexOf = new Map<string, number>();
  private form: Form | undefined;
  /** From this size on a cell is one of the largest. */
  private least = Infinity;
  private shape = "";
  private look = "";
  /** The middle of everything, and how far it reaches. */
  private readonly middle = new V();
  private around = 1;

  private chosen: string | undefined;
  private over: string | undefined;
  private focus = -1;
  private near = new Map<number, Kind>();
  private faded = 0;

  private yaw = 0.5;
  private pitch = -0.2;
  private readonly speed = new V();
  /** What the wheel still has to move. */
  private readonly push = new V();
  private readonly keys = new Set<string>();
  private follows: "all" | "chosen" | undefined = "all";
  /** The flight to what is followed: how fast the eye is, and where it looks. */
  private readonly flight = { speed: new V(), at: new V(), turning: new V() };
  /** From where all of it is seen. */
  private turn = FIRST_TURN;
  private placed = false;

  private held: Held | undefined;
  private frame = 0;
  private last = 0;
  private asked = false;
  private paused = true;
  private slow: number[] = [];
  private time = 0;
  private closed = false;
  private readonly fps: Fps;
  private readonly settings: (() => void)[];
  private readonly refocus = () => this.wake();
  private readonly drop = () => this.keys.clear();

  constructor(
    private readonly area: HTMLElement,
    private readonly options: { label: string; openRecord: (id: string) => void; menu: (record: string, at: { x: number; y: number }) => void; failed: () => void },
  ) {
    // Throws when the computer has no 3D graphics.
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    const slowest = withoutCard(this.renderer);
    const level = () => fixedLevel(slowest) ?? (slowest ? DETAIL.length - 1 : undefined);
    quality = level() ?? quality;
    this.fps = new Fps(this.box);
    this.settings = [
      onSetting("quality", () => this.setDetail(level() ?? 0)),
      ...(["moves", "animations", "fps"] as const).map((name) => onSetting(name, () => this.wake())),
    ];
    this.camera.rotation.order = "YXZ";
    this.box.id = "web-space";
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute("aria-label", options.label);
    this.box.append(this.renderer.domElement, this.canvas);
    area.prepend(this.box);
    this.renderer.domElement.addEventListener("webglcontextlost", () => {
      if (!this.closed) options.failed();
    });
    this.listen();
    addEventListener("focus", this.refocus);
    addEventListener("blur", this.drop);
    this.measure();
  }

  // ---- what there is ----------------------------------------------------------------

  /** `degree` tells how many links each one has. */
  show(dots: Dot[], lines: Line[], degree: Map<string, number>, chosen: string | undefined, stirred = false) {
    const before = new Map(this.cells.map((c) => [c.id, c]));
    this.lines = lines;
    this.names = new Map(dots.map((d) => [d.id, d.name]));
    this.indexOf = new Map(dots.map((d, i) => [d.id, i]));
    // The same object goes on, since the form may be moving it just now.
    this.cells = dots.map(({ id, look }) =>
      Object.assign(before.get(id) ?? { x: NaN, y: 0, z: 0 }, {
        id,
        size: Math.min(MOST, NEAR + 3.8 * Math.sqrt(degree.get(id) ?? 0)),
        color: colorOfLook(look),
      }),
    );
    this.fibers = lines.map((line) => ({
      id: line.id,
      from: this.indexOf.get(line.source.id)!,
      to: this.indexOf.get(line.target.id)!,
      color: line.kind === "other" ? nerveOf(line.id) : color(line.kind),
      unsure: line.unsure,
    }));
    const { cells, fibers } = this;
    this.least = Math.max(NEAR + 6, cells.map((c) => c.size).sort((a, b) => b - a)[LARGEST - 1] ?? 0);
    const wide = 90 * Math.cbrt(cells.length);
    // New ones begin beside what they are linked to.
    for (const { from, to } of fibers) {
      for (const [one, other] of [[cells[from], cells[to]], [cells[to], cells[from]]]) {
        if (Number.isNaN(one.x) && !Number.isNaN(other.x)) Object.assign(one, beside(one.id, 90, other));
      }
    }
    for (const cell of cells) if (Number.isNaN(cell.x)) Object.assign(cell, beside(cell.id, wide, { x: 0, y: 0, z: 0 }));

    const shape = JSON.stringify([cells.map((c) => c.id), fibers.map((f) => [f.id, f.from, f.to])]);
    const look = JSON.stringify([cells.map((c) => [c.size, c.color]), fibers.map((f) => [f.color, f.unsure])]);
    if (shape !== this.shape) {
      this.form = new Form(cells, fibers, before.size && !stirred ? 0.25 : 1);
      if (cells.length) this.form.work(calm() ? FIRST_CALM : FIRST);
      if (calm()) this.form.rest();
    }
    if (shape !== this.shape || look !== this.look) this.nerves.make(cells, fibers, DETAIL[quality]);
    [this.shape, this.look] = [shape, look];
    this.nerves.move();
    this.reach();
    this.over = undefined;
    this.choose(chosen);
    if (!this.placed && cells.length) {
      this.placed = true;
      this.jump();
      // From a little further away it comes nearer.
      if (!calm()) this.camera.position.sub(this.middle).multiplyScalar(1.5).add(this.middle);
    }
    this.wake();
  }

  /** The one whose page is open stands out, and the camera flies to it. */
  choose(record: string | undefined) {
    const other = record !== this.chosen;
    this.chosen = record;
    this.stand();
    if (other) this.follow(this.indexOf.has(record ?? "") ? "chosen" : "all");
  }

  follow(what: "all" | "chosen") {
    this.follows = what;
    this.push.set(0, 0, 0);
    this.speed.set(0, 0, 0);
    // The flight begins with what is seen now.
    const goal = this.goal();
    if (goal) {
      const { flight, camera } = this;
      flight.speed.set(0, 0, 0);
      flight.turning.set(0, 0, 0);
      const far = Math.max(60, Math.min(camera.position.distanceTo(goal.at), this.around));
      flight.at.copy(this.ahead()).multiplyScalar(far).add(camera.position);
    }
    if (calm()) this.jump();
    this.wake();
  }

  /** All of it, from the side from which it was seen at first. */
  reset() {
    this.turn = FIRST_TURN;
    this.follow("all");
  }

  /** What stands out, and what stands back. */
  private stand() {
    const now = this.chosen ?? this.over;
    this.focus = this.indexOf.get(now ?? "") ?? -1;
    this.near = new Map();
    if (this.focus >= 0) {
      for (const line of this.lines) {
        const [from, to] = [this.indexOf.get(line.source.id)!, this.indexOf.get(line.target.id)!];
        if (from !== this.focus && to !== this.focus) continue;
        const other = from === this.focus ? to : from;
        const known = this.near.get(other);
        if (!known || KINDS.indexOf(line.kind) < KINDS.indexOf(known)) this.near.set(other, line.kind);
      }
      this.near.set(this.focus, "other");
    }
    this.light();
  }

  private light() {
    const back = 1 - 0.8 * this.faded;
    this.nerves.look((i) => (this.focus < 0 || this.near.has(i) ? 1 : back));
  }

  private reach() {
    const { cells, middle } = this;
    middle.set(0, 0, 0);
    for (const { x, y, z } of cells) middle.add({ x, y, z });
    middle.divideScalar(cells.length || 1);
    // Of many, a few that stand far outside do not make everything else small. Of few, all count.
    const far = cells.map((c) => middle.distanceTo(c) + c.size).sort((a, b) => a - b);
    this.around = Math.max(120, far[Math.ceil((far.length - 1) * 0.95)] ?? 0);
  }

  // ---- where the eye is ---------------------------------------------------------------

  private size() {
    return { width: Math.max(1, this.area.clientWidth), height: Math.max(1, this.area.clientHeight) };
  }

  private ahead() {
    return new V(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, "YXZ"));
  }

  /** So far away something with this radius fills the picture. */
  private away(radius: number) {
    const { width, height } = this.size();
    const half = (VIEW * Math.PI) / 360;
    return radius / Math.sin(Math.min(half, Math.atan(Math.tan(half) * (width / height))));
  }

  /** Where the eye has to be for what it follows, and at what it looks. */
  private goal(): { from: THREE.Vector3; at: THREE.Vector3 } | undefined {
    if (!this.follows || !this.cells.length) return undefined;
    const chosen = this.chosen ? this.cells[this.indexOf.get(this.chosen) ?? -1] : undefined;
    if (this.follows === "all" || !chosen) {
      const from = new V(Math.sin(this.turn), 0.22, Math.cos(this.turn)).setLength(this.away(this.around * 0.95));
      return { from: from.add(this.middle), at: this.middle.clone() };
    }
    const at = new V(chosen.x, chosen.y, chosen.z);
    const reach = [...this.near.keys()].map((i) => at.distanceTo(this.cells[i])).sort((a, b) => a - b);
    // Most of those that it is linked to can be seen.
    const most = reach[Math.floor((reach.length - 1) * 0.8)] ?? 0;
    const far = Math.min(900, Math.max(chosen.size * 9, this.away(most * 0.85)));
    // From outside, so that not all of the others stand in between.
    const out = at.clone().sub(this.middle);
    const side = out.lengthSq() > 1 ? out.normalize() : new V(0, 0, 1);
    side.y = side.y * 0.5 + 0.12;
    return { from: side.setLength(far).add(at), at };
  }

  private turnTo(at: THREE.Vector3) {
    const way = at.clone().sub(this.camera.position);
    this.yaw = Math.atan2(-way.x, -way.z);
    this.pitch = Math.max(-STEEPEST, Math.min(STEEPEST, Math.atan2(way.y, Math.hypot(way.x, way.z))));
  }

  private jump() {
    const goal = this.goal();
    if (!goal) return;
    this.camera.position.copy(goal.from);
    this.flight.at.copy(goal.at);
    this.turnTo(goal.at);
  }

  /** Takes the eye along around the whole. If it only followed, it would never arrive,
   * and the network would be drawn as often as the screen can. */
  private turnBy(angle: number) {
    this.turn += angle;
    const { camera, flight, middle } = this;
    const up = new V(0, 1, 0);
    for (const at of [camera.position, flight.at]) at.sub(middle).applyAxisAngle(up, angle).add(middle);
    for (const way of [flight.speed, flight.turning]) way.applyAxisAngle(up, angle);
  }

  /** Moves the eye, and tells whether it goes on. */
  private travel(seconds: number): boolean {
    const { camera, flight } = this;
    const goal = this.goal();
    if (goal) {
      if (calm()) {
        this.jump();
        return false;
      }
      const time = this.follows === "all" ? 0.75 : 0.6;
      glide(camera.position, goal.from, flight.speed, time, seconds);
      glide(flight.at, goal.at, flight.turning, time * 0.7, seconds);
      this.turnTo(flight.at);
      return camera.position.distanceTo(goal.from) > 0.5 || flight.at.distanceTo(goal.at) > 0.5;
    }
    const to = new V();
    for (const key of this.keys) if (KEYS[key]) to.add(new V(...KEYS[key]));
    const turned = new THREE.Euler(this.pitch, this.yaw, 0, "YXZ");
    if (to.lengthSq()) {
      to.z = -to.z;
      const outside = Math.max(0, camera.position.distanceTo(this.middle) - this.around);
      to.normalize().applyEuler(turned);
      to.multiplyScalar((FLY + outside * 0.6) * (this.keys.has("Shift") ? 3 : 1));
    }
    // It gathers speed, and glides to a halt.
    this.speed.lerp(to, calm() ? 1 : 1 - Math.exp(-seconds * 5));
    camera.position.addScaledVector(this.speed, seconds);
    const part = calm() ? 1 : 1 - Math.exp(-seconds * 9);
    camera.position.addScaledVector(this.push, part);
    this.push.multiplyScalar(1 - part);
    // Nobody gets lost outside.
    const out = camera.position.clone().sub(this.middle);
    camera.position.copy(out.clampLength(0, this.away(this.around) * 2.5).add(this.middle));
    return this.keys.size > 0 || this.speed.lengthSq() > 4 || this.push.lengthSq() > 0.25;
  }

  // ---- drawing --------------------------------------------------------------------------

  /** The canvases are as large as they can become while the network moves beside a page. */
  measure() {
    const { clientWidth, clientHeight } = this.area.parentElement!;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, DETAIL[quality].pixels));
    this.renderer.setSize(clientWidth, clientHeight);
    Object.assign(this.canvas, { width: Math.round(clientWidth * devicePixelRatio), height: Math.round(clientHeight * devicePixelRatio) });
    Object.assign(this.canvas.style, { width: `${clientWidth}px`, height: `${clientHeight}px` });
    this.wake();
  }

  /** Draws soon, as something changed. */
  wake() {
    this.asked = true;
    this.next();
  }

  private next() {
    if (!this.closed) this.frame ||= requestAnimationFrame((now) => this.step(now));
  }

  /** Lights run only while the window is used, and not on slow computers. */
  private get lives() {
    return DETAIL[quality].moves && mayMove() && document.hasFocus();
  }

  private step(now: number) {
    this.frame = 0;
    if (this.closed) return;
    const { asked, lives } = this;
    const passed = now - this.last;
    if (!asked && passed < REST_FRAME - 4) return lives ? this.next() : undefined;
    this.asked = false;
    // After a pause the first step is a small one.
    const seconds = Math.min(0.05, Math.max(0.004, passed / 1000));
    if (asked) this.judge(passed);
    this.last = now;
    if (lives) {
      this.time += seconds;
      // Seen as a whole it turns slowly.
      if (this.follows === "all" && !this.held) this.turnBy(seconds * 0.035);
    }
    let goesOn = false;
    if (this.form?.moves) {
      this.form.work(EACH);
      this.nerves.move();
      this.reach();
      goesOn = true;
    }
    const faded = this.focus < 0 ? 0 : 1;
    if (this.faded !== faded) {
      const by = calm() ? 1 : seconds * 4;
      this.faded = faded ? Math.min(1, this.faded + by) : Math.max(0, this.faded - by);
      this.light();
      goesOn = true;
    }
    goesOn = this.travel(seconds) || goesOn;
    this.draw();
    this.fps.drew(now, quality);
    this.paused = !goesOn;
    if (goesOn) this.wake();
    else if (lives) this.next();
  }

  private draw() {
    const { width, height } = this.size();
    const { camera, renderer } = this;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    camera.rotation.set(this.pitch, this.yaw, 0);
    camera.updateMatrixWorld();
    const pixel = (2 * Math.tan((VIEW * Math.PI) / 360)) / height;
    const outside = camera.position.distanceTo(this.middle);
    this.nerves.set({
      time: this.time,
      focus: this.focus,
      faded: this.faded,
      haze: this.haze(outside),
      pixel,
    });
    const whole = this.area.parentElement!.clientHeight;
    renderer.setViewport(0, whole - height, width, height);
    renderer.render(this.nerves.scene, camera);
    this.write(width, height, 1 / pixel);
  }

  /** From inside, only a part of a large network can be seen. */
  private haze(outside: number) {
    return Math.max(700, this.around * 0.75) + outside * 1.05;
  }

  /** Where a point is in the picture, and how far from the eye. */
  private project(at: { x: number; y: number; z: number }, width: number, height: number) {
    const spot = new V(at.x, at.y, at.z).applyMatrix4(this.camera.matrixWorldInverse);
    const depth = -spot.z;
    if (depth < this.camera.near) return undefined;
    spot.applyMatrix4(this.camera.projectionMatrix);
    return { x: ((spot.x + 1) / 2) * width, y: ((1 - spot.y) / 2) * height, depth };
  }

  private seen(width: number, height: number, large: number) {
    return this.cells.flatMap((cell, index) => {
      const spot = this.project(cell, width, height);
      if (!spot) return [];
      const radius = (cell.size * large) / spot.depth;
      const inside = spot.x > -radius && spot.y > -radius && spot.x < width + radius && spot.y < height + radius;
      return inside ? [{ cell, index, radius, ...spot }] : [];
    });
  }

  private write(width: number, height: number, large: number) {
    const { context, focus, lines, near, cells } = this;
    const ratio = this.canvas.width / this.area.parentElement!.clientWidth;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const haze = this.haze(this.camera.position.distanceTo(this.middle));
    const all = this.seen(width, height, large).map((one) => ({
      ...one,
      rank: one.index === focus ? 3 : one.cell.id === this.over ? 2 : near.has(one.index) ? 1 : 0,
    }));
    const { least } = this;
    const named = all.filter((s) => s.rank || ((s.radius > NAMES_FROM || s.cell.size >= least) && s.depth > 40)).sort((a, b) => b.rank - a.rank || b.radius - a.radius);
    const words = new Words(context);
    for (const { x, y, radius } of named.filter((s) => s.rank)) words.keepFree(x, y, Math.min(radius, 40));
    for (const one of named.slice(0, MOST_NAMES)) {
      const clear = Math.exp(-1.4 * (one.depth / haze) ** 2);
      const close = Math.max(one.cell.size >= least ? 0.9 : 0, Math.min(1, (one.radius - NAMES_FROM) / 3) * clear);
      const alpha = one.rank ? 1 : close * (focus < 0 ? 1 : 1 - 0.75 * this.faded);
      // The name of what is right before the eye stays in the picture.
      words.name(this.names.get(one.cell.id)!, one.x, Math.min(one.y + one.radius, Math.max(one.y, height - 34)), one.rank, alpha);
    }
    if (focus < 0) return;
    const from = cells[focus].id;
    for (const line of lines) {
      if (line.source.id !== from && line.target.id !== from) continue;
      const [a, b] = [line.source, line.target].map((d) => cells[this.indexOf.get(d.id)!]);
      words.link(line, from, (part) => {
        const [x, y, z] = along(line.id, a, b, part);
        const spot = this.project({ x, y, z }, width, height);
        return spot && spot.x > 0 && spot.x < width && spot.y > 60 && spot.y < height ? spot : undefined;
      });
    }
  }

  /** Pictures that follow each other show how fast the computer is. */
  private judge(passed: number) {
    // Nothing moved before this one, or its form still takes time.
    if (this.paused || this.form?.moves || passed > 1000) return;
    this.slow.push(passed);
    if (this.slow.length < 30) return;
    const usual = this.slow.sort((a, b) => a - b)[15];
    this.slow = [];
    if (fixedLevel(false) !== undefined || usual <= SLOW_FRAME || quality === DETAIL.length - 1) return;
    this.setDetail(Math.min(DETAIL.length - 1, quality + (usual > 70 ? 2 : 1)));
  }

  /** The same cells and fibers in another detail. */
  setDetail(to: number) {
    quality = to;
    this.nerves.make(this.cells, this.fibers, DETAIL[quality]);
    this.nerves.move();
    this.light();
    this.measure();
  }

  // ---- the pointer and the keys --------------------------------------------------------------

  /** The cell that is there: the nearest to the eye. */
  private find(x: number, y: number): number | undefined {
    const { width, height } = this.size();
    const large = height / (2 * Math.tan((VIEW * Math.PI) / 360));
    const under = this.seen(width, height, large).filter((s) => s.depth > 30 && Math.hypot(s.x - x, s.y - y) < s.radius + 5);
    return under.sort((a, b) => a.depth - b.depth)[0]?.index;
  }

  /** What the pointer turns: the open one or the whole, seen from outside. From within
   * the network the eye itself turns. */
  private center(): THREE.Vector3 | undefined {
    const { camera } = this;
    const ahead = this.ahead();
    const inFront = (at: THREE.Vector3) => at.clone().sub(camera.position).normalize().dot(ahead) > 0.8;
    const chosen = this.chosen ? this.cells[this.indexOf.get(this.chosen) ?? -1] : undefined;
    if (chosen) {
      const at = new V(chosen.x, chosen.y, chosen.z);
      if (this.follows || (inFront(at) && at.distanceTo(camera.position) < 1000)) return at;
    }
    if (this.follows || (camera.position.distanceTo(this.middle) > this.around && inFront(this.middle))) return this.middle.clone();
    return undefined;
  }

  private drag(x: number, y: number) {
    const held = this.held!;
    const { camera } = this;
    const { height } = this.size();
    const [right, down] = [x - held.x, y - held.y];
    [held.x, held.y] = [x, y];
    if (held.pan) {
      const far = held.around ? held.around.distanceTo(camera.position) : 300;
      const by = (2 * Math.tan((VIEW * Math.PI) / 360) * far) / height;
      camera.position.add(new V(-right * by, down * by, 0).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, "YXZ")));
      return;
    }
    // Something seen from outside turns with the pointer, and so does the view from within.
    const by = held.around ? -0.0052 : 0.0034;
    const [yaw, pitch] = [right * by, Math.max(-STEEPEST, Math.min(STEEPEST, this.pitch + down * by)) - this.pitch];
    if (held.around) {
      const side = new V(1, 0, 0).applyAxisAngle(new V(0, 1, 0), this.yaw);
      const arm = camera.position.clone().sub(held.around).applyAxisAngle(side, pitch).applyAxisAngle(new V(0, 1, 0), yaw);
      camera.position.copy(arm.add(held.around));
    }
    this.yaw += yaw;
    this.pitch += pitch;
  }

  private listen() {
    const { canvas } = this;
    const point = (index: number | undefined) => {
      canvas.classList.toggle("over", index !== undefined);
      const id = index === undefined ? undefined : this.cells[index].id;
      if (id === this.over) return;
      this.over = id;
      this.stand();
      this.wake();
    };
    const release = () => {
      this.held = undefined;
      canvas.classList.remove("held");
    };
    canvas.onpointerdown = (event) => {
      if (event.button > 2) return;
      this.held = {
        found: event.button ? undefined : this.find(event.offsetX, event.offsetY),
        x: event.offsetX,
        y: event.offsetY,
        moved: false,
        pan: event.button > 0 || event.shiftKey,
        around: this.center(),
      };
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // One that a script makes cannot be held.
      }
    };
    canvas.onpointermove = (event) => {
      const [x, y] = [event.offsetX, event.offsetY];
      const { held } = this;
      // While it flies by, nothing under the pointer is meant.
      if (!held) return point(this.keys.size || this.speed.lengthSq() > 400 ? undefined : this.find(x, y));
      if (!held.moved && Math.hypot(x - held.x, y - held.y) < CLICK) return;
      held.moved = true;
      this.follows = undefined;
      canvas.classList.add("held");
      this.drag(x, y);
      this.wake();
    };
    canvas.onpointerup = () => {
      const { held } = this;
      release();
      if (!held || held.moved || held.found === undefined) return;
      const { id } = this.cells[held.found];
      if (id === this.chosen) this.follow("chosen");
      this.options.openRecord(id);
    };
    canvas.onpointercancel = release;
    onRightClick(canvas, ({ offsetX, offsetY, clientX: x, clientY: y }) => {
      const found = this.find(offsetX, offsetY);
      if (found !== undefined) this.options.menu(this.cells[found].id, { x, y });
    });
    canvas.onpointerleave = () => {
      if (!this.held) point(undefined);
    };
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        this.follows = undefined;
        const { width, height } = this.size();
        // Towards what is under the pointer.
        const to = new V((event.offsetX / width) * 2 - 1, 1 - (event.offsetY / height) * 2, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
        const outside = Math.max(0, this.camera.position.distanceTo(this.middle) - this.around * 0.7);
        const by = -event.deltaY * (event.deltaMode ? 30 : 1) * (event.ctrlKey ? 6 : 1);
        this.push.addScaledVector(to, by * (0.9 + outside * 0.0016));
        this.wake();
      },
      { passive: false },
    );
    canvas.onkeydown = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Shift") this.keys.add("Shift");
      if (!KEYS[event.code]) return;
      event.preventDefault();
      this.keys.add(event.code);
      this.follows = undefined;
      this.wake();
    };
    canvas.onkeyup = (event) => {
      this.keys.delete(event.key === "Shift" ? "Shift" : event.code);
      this.wake();
    };
    canvas.onblur = this.drop;
  }

  /** So that the keys fly at once. */
  takeKeys() {
    this.canvas.focus({ preventScroll: true });
  }

  // ---- for the self-test ------------------------------------------------------------------------

  spot(name: string) {
    const cell = this.cells.find((c) => this.names.get(c.id) === name);
    const { width, height } = this.size();
    return cell && this.project(cell, width, height);
  }

  get state() {
    const { renderer } = this;
    const programs = renderer.info.programs as unknown as { diagnostics?: { runnable: boolean } }[];
    return {
      still: this.paused && !this.asked && !this.form?.moves,
      eye: this.camera.position.toArray(),
      over: this.over,
      detail: quality,
      sound: !renderer.getContext().getError() && programs.every(({ diagnostics }) => diagnostics?.runnable !== false),
    };
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    cancelAnimationFrame(this.frame);
    removeEventListener("focus", this.refocus);
    removeEventListener("blur", this.drop);
    for (const forget of this.settings) forget();
    this.fps.remove();
    this.nerves.close();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.box.remove();
  }
}

/** Brings something to its goal without a jerk at either end, in about this time. */
function glide(now: THREE.Vector3, to: THREE.Vector3, speed: THREE.Vector3, time: number, seconds: number) {
  const omega = 2 / time;
  const x = omega * seconds;
  const left = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = now.clone().sub(to);
  const by = speed.clone().addScaledVector(change, omega).multiplyScalar(seconds);
  speed.addScaledVector(by, -omega).multiplyScalar(left);
  now.copy(to).add(change.add(by).multiplyScalar(left));
}

function beside(id: string, far: number, at: { x: number; y: number; z: number }) {
  const next = chance(id);
  const [x, y, z] = direction(next);
  const by = far * Math.cbrt(next());
  return { x: at.x + x * by, y: at.y + y * by, z: at.z + z * by };
}

/** Those of no certain kind are not all of the same color, as in a real nerve. */
const nerveOf = (id: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color("nerve").slice(i, i + 2), 16));
  const by = chance(id)() * 2 - 1;
  return `rgb(${Math.round(r + by * 42)}, ${Math.round(g - by * 8)}, ${Math.round(b - by * 8)})`;
};
