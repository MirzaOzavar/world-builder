// A map in 3D: its picture laid over the heights, with the same pins as in 2D.
// Nothing is drawn while nothing moves, and a slow computer gets less detail.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { MapView, Pin, Road } from "./backend";
import { Blend, type Choice } from "./blend";
import { FRESH } from "./coast";
import { onRightClick } from "./context-menu";
import { FINER, REACH, type Part as Drawn } from "./coast-draw";
import { make } from "./dom";
import { copy, groundOf, load } from "./ground";
import { brushForest, takenBack } from "./forests";
import { CELL, cellsOf, follow, HIGHEST, isWood, LOWEST, type Relief } from "./heights";
import { Overlay } from "./overlay";
import type { Political } from "./political";
import { HELD, middleOf } from "./lettering";
import { LandLetters } from "./letters-3d";
import type { Held } from "./letters-flat";
import { beginning, PARTS, pathOf, type Place } from "./lines";
import { handleClass, type Handle, type MapScreen, type Options, type PartyStand, type Trail, type View } from "./map";
import { buildingOf } from "./buildings";
import { Regions, type Paint } from "./regions";
import { prepare, sizeOf, tallOf } from "./models";
import { dress, partySign, partyToken, percentOf, pinInside, signOf } from "./pins";
import { withoutTables } from "./plain-tables";
import { RoadBands, WayBands, type Path } from "./roads-3d";
import { USUAL_RADIUS } from "./strokes";
import { isNear, Scenery, type Spot, type Standing } from "./scenery";
import { fixedLevel } from "./quality";
import { calm, mayMove } from "./screens";
import { onSetting, setting } from "./settings";
import { EDGES } from "./ground-styles";
import { Heavens } from "./heavens";
import { onDaylight, stylesNow } from "./daylight";
import { PARTS as STYLED, styleOf, type Styles } from "./styles";
import { measured, withoutCard } from "./drawer";
import { Shore } from "./cartoon";
import { Fps } from "./fps";
import { LAMPS, sky as mirrored, surfaces } from "./surfaces";
import { addGround, AROUND, carve } from "./terrain";
import { addWater } from "./water";
import { LEAST_ZOOM, ZoomBar } from "./zoom-bar";

/** The longer side of every map, in the units of the scene. */
const LONG = 16;
/** No larger picture goes to the graphics card. With its smaller copies this one
 * takes about 90 MB. */
const LARGEST_PICTURE = 4096;
/** The angle of view, from top to bottom. */
const VIEW = 38;
/** How long the line is from a pin down to the ground, in pixels. */
const LINE = 8;
/** The sign of the party in pixels, and its pole. The style has the same sizes. */
const [SIGN, POLE, LONGEST_POLE] = [36, 16, 90];
const EDGE = 48;
const MOST_UNDONE = 30;
/** The eye never goes farther than this, so that all of the map is still drawn. */
const FARTHEST = 180;
/** Slower than this for a while, and the picture gets coarser. */
const SLOW_FRAME = 28;

export type Brush = "raise" | "lower" | "smooth" | "plant" | "clear";
/** `tall` is how high the building at the pin is. */
type Shown = { pin: Pin; element: HTMLElement; spot: Spot; ground: THREE.Vector3; tall: number; width: number; standing?: Standing };
/** Left, top, right and bottom, in points of the heights. */
type Part = [number, number, number, number];
const both = (a: Part | undefined, b: Part): Part => (a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : b);
type Stroke =
  /** With `coast` the last stroke on the clean map belongs to it. */
  | { x: number; y: number; width: number; heights: Float32Array; lakes: Uint8Array; coast: boolean }
  | { forest: Uint8Array; trees: Uint8Array }
  /** The last one on the painted looks belongs to it. */
  | { looks: true }
  /** The look of a single road or pin was changed, and this takes it back. */
  | { back: () => Promise<unknown> }
  | { all: Relief; own: boolean };

/** What this computer can do. Every map after the first one starts from it. */
let quality = 0;
/** Other maps may be shown for a moment, and slow the computer down. What this gives back
 * forgets that. */
export function keepQuality(): () => void {
  const before = quality;
  return () => void (quality = before);
}
/** Each time it became coarser: to what, and how long the pictures before took. */
export const slowdowns: string[] = [];
/** Pixels per point of the screen at most, which points of the grid are used, and
 * whether there are shadows, and stone and grass on the ground. The last one is for computers without a graphics card. */
const DETAIL = [
  { pixels: 2, step: 1, shadows: true, groves: 10_000, moves: true, surface: true },
  { pixels: 1, step: 2, shadows: true, groves: 5000, moves: true, surface: true },
  { pixels: 0.75, step: 2, shadows: false, groves: 2000, moves: false, surface: false },
  { pixels: 0.5, step: 4, shadows: false, groves: 250, moves: false, surface: false },
];

type Light = {
  /** The color of the sun or the moon, how strong it is, and how high it stands. */
  sun: [color: number, much: number, high: number];
  /** Where it stands: to the east and to the south of the map. */
  from: [x: number, z: number];
  sky: [above: number, below: number, much: number];
  lamps: number;
  /** How much of the sky is seen in water and in things that shine. */
  shine: number;
  /** The color of the sky in water. */
  sea: [red: number, green: number, blue: number];
};
const LIGHTS: Record<Styles["light"], Light> = {
  sunrise: { sun: [0xffcf9a, 3, 3], from: [9, -2.6], sky: [0xcfd6f2, 0x8f7a70, 1.7], lamps: 4, shine: 0.8, sea: [0.6, 0.48, 0.46] },
  day: { sun: [0xffecd2, 2.7, 8], from: [-9, -3], sky: [0xe9efff, 0x8f806a, 2.3], lamps: LAMPS, shine: 1, sea: [0.34, 0.46, 0.58] },
  dusk: { sun: [0xff9a50, 3.3, 2.8], from: [-9, -3.4], sky: [0xb7a4d0, 0x8a5f54, 1.3], lamps: 8, shine: 0.7, sea: [0.52, 0.38, 0.4] },
  night: { sun: [0x8fb0ff, 1, 8], from: [-4.2, -8.8], sky: [0x5a78c8, 0x1a2440, 0.75], lamps: 26, shine: 0.25, sea: [0.34, 0.46, 0.58] },
};

/** Which part of the trees stands there when the user wants fewer. */
const FEWER = 0.3;
const WHEEL = { slow: 0.5, normal: 1, fast: 2 };

/** Water needs no more pictures in a second, and this many cost little power. */
const WATER_FRAME = 1000 / 30;

export class ReliefMap implements MapScreen {
  readonly markers = new Map<string, Shown>();
  readonly ready: Promise<void>;
  /** The file with the heights that are shown. */
  saved: string | null;
  /** Called when there is something to undo, or no more. */
  onChange = () => {};
  /** How many pictures were drawn. */
  drawings = 0;
  brush: Brush | undefined;
  /** As a part of the longer side of the map. */
  brushSize = USUAL_RADIUS;

  private readonly box = make("div", "", "relief");
  private readonly labels = make("div");
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(VIEW, 1, 0.1, 200);
  private readonly controls: OrbitControls;
  private readonly sun = new THREE.DirectionalLight();
  private readonly sky = new THREE.HemisphereLight();
  private readonly ground = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>(
    new THREE.BufferGeometry(),
    new THREE.MeshLambertMaterial(),
  );
  private readonly base = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x1b2540 }));
  private readonly circle = new THREE.LineLoop(
    new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(64 * 3), 3)),
    new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false }),
  );
  private readonly clock = { value: 0 };
  private readonly overlay: Overlay;
  private readonly shore = new Shore();
  /** How each part of the map looks now, where nothing else is painted. */
  private styles = stylesNow(undefined);
  /** Where it looks different. Without it that cannot be read, and is left alone. */
  private regions: Regions | undefined;
  private readonly blend = new Blend();
  /** The look of the trees in each cell when they were planted. */
  private leaves = "";
  /** How much light comes from the sky, for the water. */
  private readonly day = { value: 1 };
  private readonly sea = { value: new THREE.Color() };
  private readonly heavens: Heavens;
  private readonly look = { high: { value: 1 }, bare: { value: 0 } };
  private readonly scenery = new Scenery(
    this.clock,
    (u, v, to) => this.point(u, v, to),
    (u, v) => this.surfaceAt(u, v),
    () => ({ wide: this.wide, deep: this.deep }),
    (u, v) => this.isWet(u, v),
  );
  /** The sides of the piece of land. */
  private readonly sides = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  private shine: THREE.WebGLRenderTarget | undefined;
  /** What of the map the shadows were drawn for: its middle, and how far around it. */
  private shaded = { x: 0, z: 0, around: 0 };
  private readonly roads = new RoadBands((u, v) => this.surfaceAt(u, v), (u, v) => this.isFresh(u, v));
  /** The road that is being bent, so that the others need not be laid again each time. */
  private readonly bent = new RoadBands((u, v) => this.surfaceAt(u, v), (u, v) => this.isFresh(u, v));
  private bending: string | undefined;
  private handles: { element: HTMLElement; spot: Place; ground: THREE.Vector3 }[] = [];
  private readonly way = new WayBands((u, v) => this.surfaceAt(u, v), (u, v) => this.isFresh(u, v));
  private readonly measured = new WayBands((u, v) => this.surfaceAt(u, v), (u, v) => this.isFresh(u, v));
  private readonly names = new LandLetters({
    height: (u, v) => this.surfaceAt(u, v),
    size: () => ({ wide: this.wide, deep: this.deep }),
    changed: () => this.wake(),
  });
  /** The name that the user can draw to another place. */
  private held: Held | undefined;
  private ends: { element: HTMLElement; spot: Place; ground: THREE.Vector3 }[] = [];
  private readonly token = make("div", "", "party");
  private trail: Trail | undefined;
  /** Which part of the way is shown. */
  private walked = 1;
  /** Where the party is on the map. */
  private party: THREE.Vector3 | undefined;
  /** Where it is now, which is not a part of its way. */
  private stands: { element: HTMLElement; spot: Place; ground: THREE.Vector3 } | undefined;
  private readonly focused = () => this.wake();
  private readonly resized: ResizeObserver;
  /** The triangles for each step between the points of the grid. */
  private meshes = new Map<number, THREE.BufferAttribute>();

  private relief: Relief = { width: 2, height: 2, strength: 60, heights: new Float32Array(4), lakes: new Uint8Array(4), forest: new Uint8Array(1), trees: new Uint8Array(4) };
  /** The heights as they are drawn: water has cut the slopes. */
  private shown = new Float32Array(4);
  /** Forests that are only looked at. */
  private draft: Uint8Array | undefined;
  /** The size of the map in the scene. */
  private wide = LONG;
  private deep = LONG;
  /** Whether the user changed what was estimated. */
  private own = false;
  private strokes: Stroke[] = [];
  /** Counts the changes, to know whether one came while others were being saved. */
  private changes = 0;
  private kept = 0;
  private saving: Promise<void> = Promise.resolve();
  private estimating: Promise<void> = Promise.resolve();
  private timer: number | undefined;
  private readonly redrawn = (part: Drawn) => this.renew(part);

  /** The political map that lies over it. */
  private political: Political | undefined;
  private passes = (_: Pin) => true;
  private marked: string[] = [];
  private markedRoad: string | undefined;
  private lines: Path[] = [];
  private covered = 0;
  private readonly bar: ZoomBar;
  private readonly fps: Fps;
  /** Each ends listening to one of the settings. */
  private readonly settings: (() => void)[];
  /** How large all pins are, in percent. */
  private pinSize = 100;
  private closed = false;
  private loaded = false;
  private frame = 0;
  private last = 0;
  /** When the picture before was done, and when the next one was asked for. */
  private done = 0;
  private asked = 0;
  /** Whether more than the water changed since the last picture. */
  private changedView = false;
  /** How long the last pictures took, as a part of what is still good. */
  private slow: number[] = [];
  private watched = 0;
  /** Whether the map itself changed since the last picture. */
  private worked = false;
  /** How long the last picture could take. */
  private limit = 0;
  private flight: { at: number; from: THREE.Vector3[]; to: THREE.Vector3[]; ms: number } | undefined;

  constructor(
    private readonly element: HTMLElement,
    private view: MapView,
    private readonly options: Options & {
      /** It cannot be shown in 3D, or no longer. */
      failed: () => void;
      /** Without it the heights are only looked at. Nothing means the estimate.
       * Gives back the name of their file. */
      onError?: (error: unknown) => void;
      saveHeights?: (relief: Relief | undefined) => Promise<string | null>;
      /** Keeps the file with the painted looks. An empty one means none. */
      saveLooks?: (file: ArrayBuffer) => Promise<string | null>;
    },
  ) {
    // Throws when the computer has no 3D graphics.
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.saved = view.relief;
    // The processor has to draw. It should not begin with pictures that take seconds.
    const slowest = withoutCard(this.renderer);
    const level = () => fixedLevel(slowest) ?? (slowest ? DETAIL.length - 1 : undefined);
    quality = level() ?? quality;
    this.fps = new Fps(this.box);
    this.settings = [
      onSetting("quality", () => this.setQuality(level() ?? 0)),
      ...(["shadows", "trees"] as const).map((name) => onSetting(name, () => this.setQuality(quality))),
      ...STYLED.map((part) => onSetting(part, () => this.wear())),
      onDaylight(() => this.wear()),
      onSetting("treeDetail", () => this.wake()),
      onSetting("sky", () => this.loaded && this.showSky()),
      onSetting("wheel", () => (this.controls.zoomSpeed = WHEEL[setting("wheel")])),
      onSetting("animations", () => (this.controls.enableDamping = !calm())),
      ...(["moves", "animations", "fps"] as const).map((name) => onSetting(name, () => this.wake())),
    ];
    const { renderer, box, scene, camera, sun, ground, circle } = this;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.domElement.addEventListener("webglcontextlost", () => {
      if (!this.closed) options.failed();
    });
    box.append(renderer.domElement, this.labels);
    element.append(box);
    this.bar = new ZoomBar(element, (percent) => this.zoomTo(percent), () => this.reset());
    this.pinSize = view.pin_size;
    this.labels.style.setProperty("--pins", String(this.pinSize / 100));
    this.controls = new OrbitControls(camera, box);
    Object.assign(this.controls, { enableDamping: !calm(), dampingFactor: 0.14, zoomToCursor: true, maxPolarAngle: 1.45, minDistance: 0.5, zoomSpeed: WHEEL[setting("wheel")] });
    this.controls.addEventListener("change", () => this.wake());
    this.controls.addEventListener("start", () => (this.flight = undefined));
    scene.add(this.sky, sun, sun.target, ground, this.base, this.sides, circle, this.scenery.group, this.roads.mesh, this.bent.mesh, this.way.mesh, this.way.hidden, this.measured.mesh, this.measured.hidden, this.names.group);
    this.token.append(partyToken());
    addGround(ground.material, this.look, () => this.blend.used);
    addWater(ground.material, this.clock, this.shore, this.day, this.sea, this.blend);
    // The shader depends on them, which three.js cannot see.
    ground.material.customProgramCacheKey = () => `ground ${this.blend.key}`;
    this.heavens = new Heavens(renderer);
    scene.add(this.heavens.mesh);
    this.overlay = new Overlay(renderer, ground.material, () => this.wake());
    sun.shadow.mapSize.set(2048, 2048);
    this.sides.receiveShadow = true;
    ground.castShadow = ground.receiveShadow = true;
    ground.frustumCulled = circle.frustumCulled = false;
    circle.visible = false;
    this.listen();
    addEventListener("focus", this.focused);
    this.resized = new ResizeObserver(() => this.resize());
    this.ready = this.start().catch((error) => {
      if (this.closed) return;
      console.error(error);
      options.failed();
    });
  }

  private async start() {
    const [picture] = await Promise.all([load(this.view.image), surfaces()]);
    const relief = await this.heights(picture);
    this.styles = stylesNow(this.view.styles);
    await this.openRegions(relief);
    await prepare(this.view.pins.flatMap((pin) => buildingOf(signOf(pin)) ?? []), this.lookOf("forest").styles, () => this.closed);
    if (this.closed) return;
    const longer = Math.max(picture.naturalWidth, picture.naturalHeight);
    this.wide = (LONG * picture.naturalWidth) / longer;
    this.deep = (LONG * picture.naturalHeight) / longer;
    this.ground.material.map = this.texture(this.options.clean?.canvas ?? picture);
    this.options.clean?.drawn.add(this.redrawn);
    this.look.bare.value = Number(!!this.options.clean);
    this.dress();
    this.use(relief);
    this.loaded = true;
    this.resized.observe(this.element);
    this.resize();
    this.setQuality(quality);
    const [at, target] = this.home();
    this.controls.target.copy(target);
    this.camera.position.copy(at);
    if (!calm()) {
      this.camera.position.set(target.x, at.length() * 1.15, target.z + 0.01);
      this.fly(at, target, 900);
    }
    this.controls.update();
    this.show(this.view.pins);
    // Another look or time of day may have been chosen meanwhile.
    this.wear();
  }

  /** The heights of the user, or else an estimate. */
  private async heights(picture?: HTMLImageElement, again = false): Promise<Relief> {
    this.own = !!this.saved;
    return groundOf({ ...this.view, relief: this.saved }, this.options.clean?.kinds, picture, again);
  }

  private texture(picture: HTMLImageElement | HTMLCanvasElement) {
    const { renderer } = this;
    const [width, height] = "src" in picture ? [picture.naturalWidth, picture.naturalHeight] : [picture.width, picture.height];
    const longer = Math.max(width, height);
    const scale = Math.min(1, Math.min(LARGEST_PICTURE, renderer.capabilities.maxTextureSize) / longer);
    const canvas = make("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    renderer.initTexture(texture);
    // The graphics card has it now.
    canvas.width = canvas.height = 0;
    return texture;
  }

  /** The clean map was changed. Only that part goes to the graphics card. */
  private renew([x0, y0, x1, y1]: Drawn) {
    const { clean } = this.options;
    const { map } = this.ground.material;
    if (!clean || !map || this.closed) return;
    const { canvas } = clean;
    if (Math.max(canvas.width, canvas.height) > Math.min(LARGEST_PICTURE, this.renderer.capabilities.maxTextureSize)) {
      this.ground.material.map = this.texture(canvas);
      map.dispose();
      return this.wake();
    }
    const [left, top] = [Math.max(0, x0 - REACH) * FINER, Math.max(0, y0 - REACH) * FINER];
    const piece = make("canvas");
    piece.width = Math.min(canvas.width, (x1 + REACH) * FINER) - left;
    piece.height = Math.min(canvas.height, (y1 + REACH) * FINER) - top;
    piece.getContext("2d")!.drawImage(canvas, -left, -top);
    const part = new THREE.CanvasTexture(piece);
    // The card counts from the lower edge.
    this.renderer.copyTextureToTexture(part, map, null, new THREE.Vector2(left, canvas.height - top - piece.height));
    this.wake();
  }

  // ---- the ground ----------------------------------------------------------------------

  private use(relief: Relief) {
    const { width, height } = relief;
    const same = width === this.relief.width && height === this.relief.height && this.meshes.size;
    this.relief = relief;
    this.draft = undefined;
    if (!same) {
      this.shown = new Float32Array(width * height);
      const { geometry } = this.ground;
      const count = width * height;
      const [at, uv] = [new Float32Array(count * 3), new Float32Array(count * 2)];
      for (let y = 0, i = 0; y < height; y++) {
        for (let x = 0; x < width; x++, i++) {
          at[i * 3] = (x / (width - 1) - 0.5) * this.wide;
          at[i * 3 + 2] = (y / (height - 1) - 0.5) * this.deep;
          uv[i * 2] = x / (width - 1);
          uv[i * 2 + 1] = 1 - y / (height - 1);
        }
      }
      geometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
      geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      geometry.setAttribute("water", new THREE.BufferAttribute(new Uint8Array(count), 1, true));
      geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      this.meshes = new Map([1, 2, 4].map((step) => [step, triangles(width, height, step)]));
      geometry.setIndex(this.meshes.get(DETAIL[quality].step)!);
      this.base.scale.set(this.wide + 0.12, 0.3, this.deep + 0.12);
    }
    this.fill(0, 0, width, height);
    this.setStrength(relief.strength);
    this.mix();
    this.plant();
  }

  /** Brings a part of the heights into the scene. */
  private fill(x0: number, y0: number, x1: number, y1: number) {
    const { width, height, lakes, heights: known } = this.relief;
    const heights = this.shown;
    const { position, normal, water } = this.ground.geometry.attributes as Record<string, THREE.BufferAttribute>;
    const [at, up] = [position.array, normal.array];
    const [across, down] = [this.wide / (width - 1), this.deep / (height - 1)];
    // A point depends on those around it.
    const wider = (by: number) => {
      [x0, y0] = [Math.max(0, x0 - by), Math.max(0, y0 - by)];
      [x1, y1] = [Math.min(width, x1 + by), Math.min(height, y1 + by)];
    };
    wider(AROUND);
    carve(this.relief, heights, [x0, y0, x1, y1], across);
    wider(1);
    for (let y = y0; y < y1; y++) {
      for (let x = x0, i = y * width + x0; x < x1; x++, i++) {
        const [left, right] = [x ? 1 : 0, x < width - 1 ? 1 : 0];
        const [above, below] = [y ? 1 : 0, y < height - 1 ? 1 : 0];
        const a = (heights[i - left] - heights[i + right]) / ((left + right) * across);
        const b = (heights[i - above * width] - heights[i + below * width]) / ((above + below) * down);
        const length = Math.hypot(a, 1, b);
        at[i * 3 + 1] = heights[i];
        water.array[i] = lakes[i] ? 160 : Math.min(255, Math.max(0, -known[i] * 2550));
        up[i * 3] = a / length;
        up[i * 3 + 1] = 1 / length;
        up[i * 3 + 2] = b / length;
      }
    }
    for (const attribute of [position, normal]) {
      attribute.clearUpdateRanges();
      // Only the rows that changed go to the graphics card.
      attribute.addUpdateRange(y0 * width * 3, (y1 - y0) * width * 3);
      attribute.needsUpdate = true;
    }
    water.clearUpdateRanges();
    water.addUpdateRange(y0 * width, (y1 - y0) * width);
    water.needsUpdate = true;
    // Where the coast is another one, other places have the look of the land.
    if (this.loaded && this.hasLooks) this.mix([x0, y0, x1, y1]);
    this.findShore();
    this.settle();
  }

  /** After the ground changed: pins stand on it, and shadows fall elsewhere. */
  private settle() {
    this.worked = true;
    for (const shown of this.markers.values()) this.put(shown);
    this.edge();
    this.scenery.settle();
    this.roads.settle();
    this.bent.settle();
    this.way.settle();
    this.measured.settle();
    this.names.settle();
    for (const { spot, ground } of [...this.ends, ...this.handles, ...(this.stands ? [this.stands] : [])]) this.point(spot[0], spot[1], ground);
    this.travel(this.walked);
    this.renderer.shadowMap.needsUpdate = true;
    this.wake();
  }

  /** The sides go from the edge of the ground down to the base. */
  private edge() {
    const { width, height } = this.relief;
    const [low, high] = [this.base.position.y + 0.14, this.high];
    const around: [number, number][] = [
      ...Array.from({ length: width }, (_, x): [number, number] => [x, height - 1]),
      ...Array.from({ length: height }, (_, y): [number, number] => [width - 1, height - 1 - y]),
      ...Array.from({ length: width }, (_, x): [number, number] => [width - 1 - x, 0]),
      ...Array.from({ length: height }, (_, y): [number, number] => [0, y]),
    ];
    const { geometry } = this.sides;
    if (geometry.getAttribute("position")?.count !== around.length * 2) {
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(around.length * 6), 3));
      geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(around.length * 6), 3));
      geometry.setIndex(around.slice(1).flatMap((_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3]));
    }
    const [at, color] = [geometry.getAttribute("position"), geometry.getAttribute("color")] as THREE.BufferAttribute[];
    const { water, ground } = this.choice;
    const seas = water.styles.map((style) => EDGES.water[style] ?? [0x2c6277, 0x14304a]);
    const lands = ground.styles.map((style) => EDGES.ground[style] ?? [0x7a6244, 0x3a2f28]);
    around.forEach(([x, y], i) => {
      const h = this.shown[y * width + x] * high;
      const [px, pz] = [(x / (width - 1) - 0.5) * this.wide, (y / (height - 1) - 0.5) * this.deep];
      at.setXYZ(2 * i, px, h, pz);
      at.setXYZ(2 * i + 1, px, Math.min(low, h), pz);
      const point = y * width + x;
      const [top, foot] = h < 0 ? seas[water.at(point)] : lands[ground.at(point)];
      color.set(new THREE.Color(top).toArray(), 6 * i);
      color.set(new THREE.Color(foot).toArray(), 6 * i + 3);
    });
    at.needsUpdate = color.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  private plant() {
    this.worked = true;
    const forest = this.draft ?? this.relief.forest;
    const { groves } = DETAIL[quality];
    const limit = setting("trees") === "fewer" ? Math.ceil(FEWER * Math.min(groves, forest.filter(isWood).length)) : groves;
    this.scenery.plant({ ...this.relief, forest }, limit, !DETAIL[quality].surface, this.forestAt);
    this.leaves = this.leavesNow();
    this.renderer.shadowMap.needsUpdate = true;
    this.wake();
  }

  /** Whether a river, a lake or the sea is there. */
  private isWet(u: number, v: number) {
    const { width, height, heights } = this.relief;
    return this.isFresh(u, v) || heights[Math.round(v * (height - 1)) * width + Math.round(u * (width - 1))] < 0;
  }

  private get high() {
    return this.relief.strength / 100;
  }

  private setStrength(percent: number) {
    this.relief.strength = percent;
    this.ground.scale.y = this.look.high.value = Math.max(this.high, 0.001);
    this.base.position.y = LOWEST * this.high * 0.6 - 0.16;
    this.settle();
  }

  /** The height at a point of the map, from 0 to 1 each way. */
  heightAt(u: number, v: number) {
    const { width, height } = this.relief;
    const heights = this.shown;
    const x = Math.min(Math.max(u * (width - 1), 0), width - 1.001);
    const y = Math.min(Math.max(v * (height - 1), 0), height - 1.001);
    const i = Math.floor(y) * width + Math.floor(x);
    const [a, b] = [x % 1, y % 1];
    const above = heights[i] * (1 - a) + heights[i + 1] * a;
    return (above * (1 - b) + (heights[i + width] * (1 - a) + heights[i + width + 1] * a) * b) * this.high;
  }

  /** The height of what is drawn there, which has fewer points on slow computers. */
  private surfaceAt(u: number, v: number) {
    const { width, height } = this.relief;
    const heights = this.shown;
    const { step } = DETAIL[quality];
    const part = (n: number, count: number) => {
      const at = Math.min(Math.max(n * (count - 1), 0), count - 1.001);
      const from = Math.floor(at / step) * step;
      const to = Math.min(from + step, count - 1);
      return [from, to, (at - from) / (to - from)];
    };
    const [[x0, x1, a], [y0, y1, b]] = [part(u, width), part(v, height)];
    const at = (x: number, y: number) => heights[y * width + x];
    const [right, below] = [at(x1, y0), at(x0, y1)];
    // As `triangles` divides it.
    const [corner, across, down] = a + b <= 1 ? [at(x0, y0), a, b] : [at(x1, y1), 1 - b, 1 - a];
    return (corner + (right - corner) * across + (below - corner) * down) * this.high;
  }

  private isFresh(u: number, v: number) {
    const { width, height, lakes } = this.relief;
    const [x, y] = [Math.round(u * (width - 1)), Math.round(v * (height - 1))];
    return lakes[Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))] > 0;
  }

  private point(u: number, v: number, to = new THREE.Vector3()) {
    return to.set((u - 0.5) * this.wide, this.heightAt(u, v), (v - 0.5) * this.deep);
  }

  /** Where on the map something in the window is. */
  under(at: { clientX: number; clientY: number }): { u: number; v: number } | undefined {
    const { origin, direction } = this.rayTo(at).ray;
    if (direction.y > -1e-4) return;
    const end = (LOWEST * this.high - 0.01 - origin.y) / direction.y;
    for (let t = Math.max(0, (HIGHEST * this.high - origin.y) / direction.y); t <= end; t += 0.01) {
      const [u, v] = [(origin.x + direction.x * t) / this.wide + 0.5, (origin.z + direction.z * t) / this.deep + 0.5];
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && origin.y + direction.y * t <= this.heightAt(u, v)) return { u, v };
    }
    return;
  }

  // ---- looking -------------------------------------------------------------------------

  private listen() {
    const { box, options } = this;
    let painting = false;
    let before: Relief | undefined;
    let touched: Part | undefined;
    let planted = false;
    let at: { clientX: number; clientY: number } | undefined;
    let since = 0;
    /** Where the brush was in the picture before. */
    let last: Spot | undefined;
    const paint = () => {
      if (!painting || !this.brush || this.closed) return;
      const spot = at && this.under(at);
      // As fast on every screen, however often it draws.
      const time = performance.now();
      const seconds = Math.min(0.1, (time - since) / 1000);
      since = time;
      const { brush } = this;
      if (spot && (brush === "plant" || brush === "clear")) planted = this.strokeForest(last ?? spot, spot, brush === "plant") || planted;
      else if (spot) {
        // A small brush that moves fast would leave gaps.
        const { u, v } = last ?? spot;
        const away = Math.hypot((spot.u - u) * this.wide, (spot.v - v) * this.deep) / LONG;
        let now: Part | undefined;
        const steps = Math.min(40, Math.max(1, Math.ceil((2 * away) / this.brushSize)));
        for (let n = 1; n <= steps; n++) {
          const area = this.stroke({ u: u + ((spot.u - u) * n) / steps, v: v + ((spot.v - v) * n) / steps }, brush as "raise" | "lower" | "smooth", seconds / steps);
          if (area) now = both(now, area);
        }
        if (now) {
          this.fill(...now);
          touched = both(touched, now);
        }
      }
      last = spot;
      requestAnimationFrame(paint);
    };
    const end = () => {
      if (!painting) return;
      painting = false;
      if (before && touched) this.endHeights(before, touched);
      if (before && planted) {
        this.strokes.push({ forest: before.forest, trees: before.trees });
        this.own = true;
        this.changed();
      }
      before = touched = undefined;
      planted = false;
    };
    box.addEventListener("pointerdown", (e) => {
      if (!this.brush || e.button !== 0) return;
      box.setPointerCapture(e.pointerId);
      painting = true;
      last = undefined;
      before = copy(this.relief);
      at = e;
      since = performance.now() - 16;
      paint();
    });
    box.addEventListener("pointermove", (e) => {
      at = e;
      if (this.brush) this.drawCircle(this.under(e));
    });
    box.addEventListener("pointerup", end);
    box.addEventListener("pointercancel", end);
    this.listenToNames();
    box.addEventListener("pointerleave", () => this.drawCircle(undefined));
    let pressed: PointerEvent | undefined;
    box.addEventListener("pointerdown", (e) => (pressed = e), true);
    const nameAt = (e: MouseEvent) => (this.brush || box.classList.contains("shaping") ? undefined : this.nameAt(e));
    const roadAt = (e: MouseEvent) => {
      const spot = !this.brush && !box.classList.contains("shaping") && this.lines.length ? this.under(e) : undefined;
      if (!spot) return;
      const point = this.point(spot.u, spot.v);
      const pixel = (2 * Math.tan((VIEW * Math.PI) / 360) * this.camera.position.distanceTo(point)) / this.size().height;
      return this.roads.near(spot, 8 * pixel, this.wide, this.deep);
    };
    box.addEventListener("click", (e) => {
      // Turning the map ends with a click too, and pins answer for themselves.
      const turned = pressed && Math.hypot(e.clientX - pressed.clientX, e.clientY - pressed.clientY) > 4;
      if (turned || (e.target as Element).closest(".pin")) return;
      const spot = options.clickMap && !box.classList.contains("shaping") && this.under(e);
      if (spot && options.clickMap!(Math.round(spot.u * PARTS), Math.round(spot.v * PARTS))) return;
      const name = nameAt(e);
      if (name) return void (name !== this.held?.pin && e.detail < 2 && options.openPin(name));
      const road = options.openRoad && roadAt(e);
      // The second click of a double-click is not meant for the road.
      const at = road && e.detail < 2 && this.under(e);
      if (at) options.openRoad!(road, [at.u, at.v]);
    });
    onRightClick(box, (e) => {
      // Pins and the party answer for themselves. With a brush this button turns the map.
      if (this.brush || box.classList.contains("shaping") || (e.target as Element).closest(".pin, .party-now, .road-joint, .zoom-bar")) return;
      const name = nameAt(e);
      if (name) return options.menu?.({ pin: name }, { x: e.clientX, y: e.clientY });
      const spot = this.under(e);
      if (spot) options.menu?.({ road: options.openRoad && roadAt(e), at: [spot.u, spot.v] }, { x: e.clientX, y: e.clientY });
    });
    box.addEventListener("dblclick", (e) => {
      const spot = !box.classList.contains("shaping") && !nameAt(e) && this.under(e);
      if (spot) options.addPin?.(Math.round(spot.u * PARTS), Math.round(spot.v * PARTS));
    });
  }

  private rayTo(at: { clientX: number; clientY: number }) {
    const box = this.box.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((at.clientX - box.left) / box.width) * 2 - 1, 1 - ((at.clientY - box.top) / box.height) * 2), this.camera);
    return ray;
  }

  /** The name over the map that is clicked there, unless a mountain is before it. */
  private nameAt(at: { clientX: number; clientY: number }): string | undefined {
    if (this.names.isEmpty) return;
    const ray = this.rayTo(at);
    const spot = this.under(at);
    const far = spot ? this.point(spot.u, spot.v).distanceTo(this.camera.position) + 0.05 : Infinity;
    return this.names.under(ray, far).find(({ pin, opacity }) => opacity >= HELD || pin === this.held?.pin)?.pin;
  }

  /** The pointer shows what is a name, and draws the one that is being changed. */
  private listenToNames() {
    const { box } = this;
    let moving: { from: { u: number; v: number }; begin: { u: number; v: number }; to?: { u: number; v: number } } | undefined;
    const isMap = (e: Event) => e.target === this.renderer.domElement;
    box.addEventListener(
      "pointerdown",
      (e) => {
        if (!this.held || e.button !== 0 || !isMap(e) || this.nameAt(e) !== this.held.pin) return;
        const pin = this.markers.get(this.held.pin)?.pin;
        const from = this.under(e);
        if (!pin?.lettering || !from) return;
        // Else the map would turn.
        e.stopImmediatePropagation();
        box.setPointerCapture(e.pointerId);
        moving = { from, begin: middleOf(pin, pin.lettering) };
      },
      true,
    );
    box.addEventListener("pointermove", (e) => {
      if (!moving) {
        if (!e.buttons) box.classList.toggle("over-name", isMap(e) && !box.classList.contains("shaping") && !!this.nameAt(e));
        return;
      }
      const spot = this.under(e);
      if (!spot || !this.held) return;
      const part = (n: number) => Math.min(1, Math.max(0, n));
      moving.to = { u: part(moving.begin.u + spot.u - moving.from.u), v: part(moving.begin.v + spot.v - moving.from.v) };
      this.names.move(this.held.pin, moving.to);
    });
    const end = () => {
      const to = moving?.to;
      moving = undefined;
      if (to) this.held?.drag(to);
    };
    box.addEventListener("pointerup", end);
    box.addEventListener("pointercancel", end);
  }

  /** The names over the map, for the self-test, and where each is seen in the window. */
  get written() {
    const box = this.box.getBoundingClientRect();
    return this.names.now.map(({ middle, ...name }) => {
      const spot = middle.clone().project(this.camera);
      return { ...name, clientX: box.left + ((spot.x + 1) / 2) * box.width, clientY: box.top + ((1 - spot.y) / 2) * box.height };
    });
  }

  letter(pin: Pin) {
    const shown = this.markers.get(pin.id);
    if (!shown) return;
    const rebuild = !!shown.pin.lettering?.alone !== !!pin.lettering?.alone;
    shown.pin = pin;
    shown.element.classList.toggle("written", !!pin.lettering);
    this.names.change(pin);
    if (rebuild) this.build();
  }

  holdName(held: Held | undefined) {
    this.held = held;
    this.box.classList.toggle("holding-name", !!held);
    this.names.hold(held?.pin);
  }

  private drawCircle(spot: { u: number; v: number } | undefined, size = this.brushSize) {
    this.circle.visible = !!spot;
    if (spot) {
      const points = this.circle.geometry.getAttribute("position") as THREE.BufferAttribute;
      const radius = size * LONG;
      for (let i = 0; i < points.count; i++) {
        const angle = (i / points.count) * 2 * Math.PI;
        const [u, v] = [spot.u + (Math.cos(angle) * radius) / this.wide, spot.v + (Math.sin(angle) * radius) / this.deep];
        const { x, y, z } = this.point(u, v);
        points.setXYZ(i, x, y + 0.02, z);
      }
      points.needsUpdate = true;
    }
    this.wake();
  }

  /** Where the whole map is seen, from the south and above. */
  private home(): [THREE.Vector3, THREE.Vector3] {
    const { width, height } = this.size();
    const free = (width - this.hiddenPart(width)) / height;
    const away = 14.2 * Math.max(this.wide / LONG, this.deep / 12) * Math.max(1, 1.4 / free);
    const target = new THREE.Vector3(0, 0, this.deep * 0.1);
    return [new THREE.Vector3(0, 0.63, 0.777).multiplyScalar(away).add(target), target];
  }

  private size() {
    return { width: Math.max(1, this.element.clientWidth), height: Math.max(1, this.element.clientHeight) };
  }

  /** Behind a wide page there is nothing to see. */
  private hiddenPart(width: number) {
    return width - this.covered > 4 * EDGE ? this.covered : 0;
  }

  private resize() {
    if (!this.loaded || this.closed) return;
    const { width, height } = this.size();
    const { camera, renderer } = this;
    renderer.setPixelRatio(Math.min(devicePixelRatio, DETAIL[quality].pixels));
    renderer.setSize(width, height);
    camera.aspect = width / height;
    // The middle of the picture is the middle of what the page leaves free.
    camera.setViewOffset(width, height, -this.hiddenPart(width) / 2, 0, width, height);
    const [at, target] = this.home();
    this.controls.maxDistance = Math.min(FARTHEST, (at.distanceTo(target) * 100) / LEAST_ZOOM);
    this.wake();
  }

  /** How many groups of trees and how many buildings are on the map. */
  get groves() {
    return this.scenery.count.groves;
  }
  get standing() {
    return this.scenery.count.buildings;
  }

  /** How many of the buildings are large enough to be seen from here. */
  get seen() {
    return this.scenery.count.seen;
  }

  /** How many trees are seen so near a place, in the units of the scene. */
  treesNear(u: number, v: number, reach: number) {
    return this.scenery.treesNear(u, v, reach);
  }

  /** How many triangles the last picture had. */
  get triangles() {
    return this.renderer.info.render.triangles;
  }

  /** Whether the graphics card takes all that was drawn. */
  get sound() {
    const { renderer } = this;
    const programs = renderer.info.programs as unknown as { diagnostics?: { runnable: boolean } }[];
    return !renderer.getContext().getError() && programs.every(({ diagnostics }) => diagnostics?.runnable !== false);
  }

  /** Milliseconds for the picture that tells a graphics card from a processor. */
  get speed() {
    return measured(this.renderer);
  }

  /** Milliseconds for a picture of what is seen now, however often the screen shows one. */
  cost(pictures: number) {
    const context = this.renderer.getContext();
    // To read a point waits for the graphics card.
    const wait = () => context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, new Uint8Array(4));
    const draw = () => this.renderer.render(this.scene, this.camera);
    // As before each picture that is shown. The first one makes the shaders.
    this.scenery.look(this.camera, this.renderer.domElement.height);
    draw();
    wait();
    const from = performance.now();
    for (let i = 0; i < pictures; i++) draw();
    wait();
    return (performance.now() - from) / pictures;
  }

  /** The color in the middle of the upper edge, where the sky is if one looks low. */
  get above() {
    const context = this.renderer.getContext();
    const point = new Uint8Array(4);
    this.renderer.render(this.scene, this.camera);
    context.readPixels(context.drawingBufferWidth >> 1, context.drawingBufferHeight - 2, 1, 1, context.RGBA, context.UNSIGNED_BYTE, point);
    return [...point];
  }

  /** The light that is shown. */
  get light() {
    return this.styles.light;
  }

  /** How coarse the picture is now. 0 is the finest. */
  get detail() {
    return quality;
  }

  setQuality(to: number) {
    quality = to;
    const { renderer, ground } = this;
    if (!this.loaded) return;
    const { step, shadows } = DETAIL[to];
    ground.geometry.setIndex(this.meshes.get(step)!);
    renderer.shadowMap.enabled = this.sun.castShadow = shadows && setting("shadows") === "on";
    renderer.shadowMap.needsUpdate = true;
    this.slow = [];
    this.watched = 0;
    this.define();
    this.plant();
    // They lie on what is drawn.
    this.settle();
    this.resize();
  }

  /** Tells the shader of the ground what to draw. */
  private define() {
    const { material } = this.ground;
    material.defines = { ...(DETAIL[quality].surface && { FINE: "" }), ...(this.isCoast && { COAST: "" }) };
    material.needsUpdate = true;
  }

  // ---- styles --------------------------------------------------------------------------

  /** The user's own picture and political colors have to stay as they are, so there the
   * ground keeps its look. */
  get canPaintGround() {
    return !!this.options.clean && !this.political;
  }

  /** The looks that a part has on this map, and which of them each point has. */
  private lookOf<P extends "forest" | "ground" | "mountains" | "water">(part: P) {
    const rest = this.styles[part];
    return this.regions?.of(part, rest) ?? { styles: [rest], at: () => 0 };
  }

  private get choice(): Choice {
    const usual = { styles: ["realistic" as const], at: () => 0 };
    const own = this.canPaintGround;
    return { ground: own ? this.lookOf("ground") : usual, mountains: own ? this.lookOf("mountains") : usual, water: this.lookOf("water") };
  }

  /** Whether any water here has another look than the realistic one. */
  private get isCoast() {
    return this.blend.used.water.some((style) => style !== "realistic");
  }

  /** Brings the looks of the ground and the water to the graphics card, all or a part. */
  private mix(area?: Drawn) {
    const could = this.isCoast;
    if (this.blend.update(this.choice, this.relief, area)) this.define();
    if (!could && this.isCoast) this.findShore();
  }

  /** How the trees look at a place. */
  private get forestAt() {
    const { styles, at } = this.lookOf("forest");
    const { width, height } = this.relief;
    return ({ u, v }: Spot) => styles[at(Math.min(height - 1, Math.floor(v * height)) * width + Math.min(width - 1, Math.floor(u * width)))];
  }

  private leavesNow() {
    const { styles, at } = this.lookOf("forest");
    const forest = this.draft ?? this.relief.forest;
    const { width, height } = this.relief;
    const { across } = cellsOf(this.relief);
    const half = CELL / 2;
    const cells = Array.from(forest, (has, cell) =>
      isWood(has) ? at(Math.min(height - 1, Math.floor(cell / across) * CELL + half) * width + Math.min(width - 1, (cell % across) * CELL + half)) : "",
    );
    return `${styles} ${cells.join("")}`;
  }

  /** What was chosen may be another look now. */
  private wear() {
    const [before, now] = [this.styles, stylesNow(this.view.styles)];
    const changed = (...parts: (keyof Styles)[]) => parts.some((part) => before[part] !== now[part]);
    if (!this.loaded || !changed(...STYLED)) return;
    this.styles = now;
    this.worked = true;
    this.dress();
    if (changed("water", "ground", "mountains")) this.mix();
    if (changed("water", "ground")) this.edge();
    if (changed("roads")) this.markRoad(this.markedRoad);
    if (changed("forest")) this.plant();
    if (changed("buildings")) this.settle();
    this.renderer.shadowMap.needsUpdate = true;
    this.wake();
  }

  /** Brings the light and the styles to all that has its own way to show them. */
  private dress() {
    const { styles, sun, sky } = this;
    const light = LIGHTS[styles.light];
    sun.color.set(light.sun[0]);
    sun.intensity = light.sun[1];
    sky.color.set(light.sky[0]);
    sky.groundColor.set(light.sky[1]);
    sky.intensity = light.sky[2];
    this.day.value = light.shine;
    this.sea.value.setRGB(...light.sea);
    this.shine?.dispose();
    this.shine = mirrored(this.renderer, light.from);
    this.scenery.mirror(this.shine.texture);
    this.showSky();
    this.scenery.light(light.lamps, light.shine);
    this.scenery.wear(styles);
    this.roads.wear(styles.roads);
    this.bent.wear(styles.roads);
    // The next picture aims it again.
    this.shaded = { x: 0, z: 0, around: 0 };
  }

  private showSky() {
    const { light } = this.styles;
    const { mesh } = this.heavens;
    mesh.visible = setting("sky") === "on";
    if (mesh.visible) this.heavens.show(light, LIGHTS[light].from, DETAIL[quality].surface);
    this.wake();
  }

  /** All looks of the water but the realistic one have to know where the coast is. */
  private findShore() {
    if (this.isCoast) this.shore.update(this.relief, this.wide / (this.relief.width - 1));
  }

  private fly(at: THREE.Vector3, target: THREE.Vector3, ms: number) {
    if (calm()) {
      this.camera.position.copy(at);
      this.controls.target.copy(target);
    } else {
      this.flight = { at: performance.now(), from: [this.camera.position.clone(), this.controls.target.clone()], to: [at, target], ms };
    }
    this.wake();
  }

  /** Draws once, soon. */
  private wake() {
    if (this.closed || !this.loaded || this.changedView) return;
    this.changedView = true;
    this.asked = performance.now();
    this.next();
  }

  private next() {
    this.frame ||= requestAnimationFrame((now) => this.draw(now));
  }

  /** Water moves only while the window is used and it can be seen, and not on slow computers. */
  private get moves() {
    return DETAIL[quality].moves && mayMove() && document.hasFocus() && !document.body.hasAttribute("data-web-3d") && !this.isCovered;
  }

  /** Two other maps are compared in front of it. */
  private get isCovered() {
    return document.body.hasAttribute("data-matching") && !this.element.closest("dialog");
  }

  private draw(now: number) {
    this.frame = 0;
    const { moves, changedView } = this;
    const passed = now - this.last;
    // Between two pictures of the water.
    if (!changedView && passed < WATER_FRAME - 4) return moves ? this.next() : undefined;
    this.changedView = false;
    if (moves) this.clock.value += Math.min(0.1, Math.max(0, passed / 1000));
    this.drawings++;
    const { camera, controls, flight } = this;
    if (flight) {
      const part = Math.min(1, Math.max(0, (now - flight.at) / flight.ms));
      const eased = part * part * (3 - 2 * part);
      camera.position.lerpVectors(flight.from[0], flight.to[0], eased);
      controls.target.lerpVectors(flight.from[1], flight.to[1], eased);
      if (part === 1) this.flight = undefined;
    }
    // The map cannot be pushed out of the window.
    const { target } = controls;
    const [x, z] = [target.x, target.z];
    target.x = Math.min(this.wide / 2, Math.max(-this.wide / 2, x));
    target.z = Math.min(this.deep / 2, Math.max(-this.deep / 2, z));
    camera.position.x += target.x - x;
    camera.position.z += target.z - z;
    controls.update();
    camera.updateMatrixWorld();
    if (changedView) {
      this.bar.show(this.percent);
      if (this.scenery.near(this.percent)) this.renderer.shadowMap.needsUpdate = true;
      this.layPins();
      this.scenery.look(camera, this.renderer.domElement.height);
      this.aimSun();
    }
    this.renderer.render(this.scene, camera);
    this.fps.drew(now, quality);
    this.measure(now, changedView ? SLOW_FRAME : 2 * WATER_FRAME);
    if (this.flight) this.wake();
    if (moves) this.next();
  }

  /** Shadows are drawn for the part that is looked at, so that they are sharp from near.
   * That is done again only after the eye went some way. */
  private aimSun() {
    const { sun, controls, camera, shaded } = this;
    const { target } = controls;
    const around = Math.min(11, Math.max(1.6, camera.position.distanceTo(target) * 0.8));
    const away = Math.hypot(target.x - shaded.x, target.z - shaded.z);
    const fits = shaded.around === 11 ? around > 8 : around < shaded.around && around > shaded.around * 0.55 && away < shaded.around * 0.3;
    if (fits) return;
    const wide = around > 8 ? 11 : around * 1.3;
    this.shaded = wide === 11 ? { x: 0, z: 0, around: 11 } : { x: target.x, z: target.z, around: wide };
    sun.target.position.set(this.shaded.x, 0, this.shaded.z);
    const { from, sun: high } = LIGHTS[this.styles.light];
    sun.position.set(from[0], high[2], from[1]).setLength(16).add(sun.target.position);
    Object.assign(sun.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, near: 1, far: 32 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.0018 * wide;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Pictures that follow each other show how fast the computer is. */
  private measure(now: number, limit: number) {
    const took = now - this.last;
    this.last = now;
    // Nothing moved for a while before this one.
    const paused = this.asked - this.done > 60;
    this.done = performance.now();
    // To shape the land and to move pins takes time too, but not that much.
    // Between a picture of moving water and one from another place there was time to wait.
    const other = this.worked || this.limit !== limit;
    this.worked = false;
    this.limit = limit;
    if (paused || (other && took < 8 * limit)) return;
    this.slow.push(took / limit);
    this.watched += took;
    // Very slow computers are not kept waiting for many of them.
    // A few pictures at the beginning are slow on every computer, so all of them have to be.
    const far = this.slow.length >= 3 && Math.min(...this.slow) > 12;
    const enough = this.slow.length >= 24 || (this.slow.length >= 6 && this.watched > 1200) || far;
    if (!enough) return;
    const usual = this.slow.sort((a, b) => a - b)[this.slow.length >> 1];
    const all = this.slow.map((part) => Math.round(part * limit)).join(" ");
    this.slow = [];
    this.watched = 0;
    if (usual <= 1 || fixedLevel(false) !== undefined) return;
    const to = Math.min(DETAIL.length - 1, quality + (far ? 3 : usual > 4 ? 2 : 1));
    if (to === quality) return;
    slowdowns.push(`${to} after ${all} ms`);
    this.setQuality(to);
  }

  /** The page covers this many pixels on the left. */
  cover(left: number) {
    if (left === this.covered) return;
    this.covered = left;
    this.resize();
  }

  reveal(id: string, always: boolean) {
    const shown = this.markers.get(id);
    if (!shown) return;
    const { lettering, from_zoom } = shown.pin;
    // Without its pin only the name is there to be seen.
    const name = lettering?.alone && middleOf(shown.pin, lettering);
    this.bring(name ? this.point(name.u, name.v) : shown.ground, from_zoom, always);
  }

  revealPlace([u, v]: Place, always: boolean) {
    if (this.loaded) this.bring(this.point(u, v), 0, always);
  }

  /** `from` is the zoom that is needed at least, in percent. */
  private bring(ground: THREE.Vector3, from: number, always: boolean) {
    if (!this.loaded) return;
    const { camera, controls } = this;
    const { width, height } = this.size();
    const spot = ground.clone().project(camera);
    const [x, y] = [((spot.x + 1) / 2) * width, ((1 - spot.y) / 2) * height];
    const seen = spot.z < 1 && x > this.hiddenPart(width) + EDGE && x < width - EDGE && y > EDGE && y < height - EDGE;
    const now = camera.position.distanceTo(controls.target);
    const [at, middle] = this.home();
    const whole = at.distanceTo(middle);
    const needed = from > 100 ? (whole * 100) / from : Infinity;
    if (seen && !always && now <= needed) return;
    const away = Math.min(now, needed, always ? whole * 0.62 : Infinity);
    const direction = this.flight ? at.sub(middle) : camera.position.clone().sub(controls.target);
    const target = ground.clone();
    this.fly(direction.setLength(away).add(target), target, 600);
  }

  viewNow(): View | undefined {
    if (!this.loaded) return undefined;
    // While it still moves, where it goes.
    const [at, target] = this.flight?.to ?? [this.camera.position, this.controls.target];
    return { at: at.toArray(), target: target.toArray() };
  }

  showView(view: View) {
    if (!("at" in view) || !this.loaded) return false;
    this.flight = undefined;
    this.camera.position.fromArray(view.at);
    this.controls.target.fromArray(view.target);
    this.wake();
    return true;
  }

  // ---- pins ----------------------------------------------------------------------------

  show(pins: Pin[]) {
    this.labels.replaceChildren(...this.handles.map((h) => h.element), ...(this.stands ? [this.stands.element] : []));
    this.markers.clear();
    if (!this.loaded) return;
    for (const pin of pins) {
      const element = make("div", "", "pin");
      element.append(pinInside(pin));
      element.classList.toggle("with-sign", !!element.querySelector(".icon"));
      element.title = [pin.label, withoutTables(pin.note)].filter(Boolean).join("\n");
      element.tabIndex = 0;
      element.setAttribute("role", "button");
      element.classList.toggle("written", !!pin.lettering);
      dress(element, pin, this.marked.includes(pin.id));
      const spot = { u: pin.x / PARTS, v: pin.y / PARTS };
      const kind = buildingOf(signOf(pin));
      const standing = kind && { spot, kind, percent: percentOf(pin.size), from: pin.from_zoom, style: styleOf("buildings", pin.style) };
      const shown: Shown = { pin, element, spot, ground: new THREE.Vector3(), tall: 0, width: 0, standing };
      this.put(shown);
      this.holdPin(shown);
      this.markers.set(pin.id, shown);
      this.labels.append(element);
    }
    for (const shown of this.markers.values()) shown.width = shown.element.querySelector("span")!.offsetWidth;
    this.names.show(pins);
    this.build();
  }

  /** Puts the buildings at the pins, and the pins above them. */
  private build() {
    this.worked = true;
    const all = [...this.markers.values()].filter(({ pin }) => !pin.lettering?.alone);
    for (const shown of all) {
      const { standing } = shown;
      shown.tall = standing ? tallOf(standing.kind) * sizeOf(standing.kind, this.sized(standing)) + 0.01 : 0;
    }
    this.scenery.build(all.flatMap(({ standing }) => (standing ? { ...standing, percent: this.sized(standing) } : [])));
    this.renderer.shadowMap.needsUpdate = true;
    this.wake();
  }

  /** The size of one pin is a part of that of all pins. */
  private sized({ percent }: Standing) {
    return (percent * this.pinSize) / 100;
  }

  grow(pins: string[], percent: number) {
    for (const id of pins) {
      const standing = this.markers.get(id)?.standing;
      if (standing) standing.percent = percentOf(percent);
    }
    this.build();
  }

  /** How large the building at a pin is, in percent. */
  percentAt(pin: string) {
    return this.markers.get(pin)?.standing?.percent;
  }

  pave(roads: Road[]) {
    this.lines = roads.map((road) => ({ id: road.id, line: pathOf(road, this.view.pins), draft: road.draft, style: styleOf("roads", road.style) }));
    this.scenery.clearRoads(this.lines.map(({ line }) => line));
    this.markRoad(this.markedRoad);
    this.plant();
  }

  markRoad(road: string | undefined) {
    this.markedRoad = road;
    if (this.bending) this.bent.show([], undefined, this.wide, this.deep);
    this.bending = undefined;
    this.roads.show(this.lines, road, this.wide, this.deep);
    this.wake();
  }

  get aspect() {
    return this.wide / this.deep;
  }

  bendTo(road: string, line: Place[]) {
    const path = this.lines.find((l) => l.id === road);
    if (!path) return;
    if (this.bending !== road) {
      this.bending = road;
      this.roads.show(this.lines.filter((l) => l !== path), undefined, this.wide, this.deep);
    }
    this.bent.show([{ ...path, line }], road, this.wide, this.deep);
    this.wake();
  }

  bend(handles: Handle[]) {
    for (const { element } of this.handles) element.remove();
    this.box.classList.remove("bending");
    this.handles = handles.map((handle) => {
      const shown = { element: make("div", "", handleClass(handle)), spot: [...handle.at] as Place, ground: this.point(...handle.at) };
      this.holdHandle(shown, handle);
      return shown;
    });
    this.labels.append(...this.handles.map((h) => h.element));
    this.wake();
  }

  private holdHandle(shown: { element: HTMLElement; spot: Place; ground: THREE.Vector3 }, handle: Handle) {
    const { element } = shown;
    let from: PointerEvent | undefined;
    let moved = false;
    element.title = handle.help;
    element.tabIndex = 0;
    element.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      if (e.button !== 0) return;
      from = e;
      moved = false;
      element.setPointerCapture(e.pointerId);
    });
    element.addEventListener("pointermove", (e) => {
      if (!from || (!moved && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) < 4)) return;
      const spot = this.under(e);
      if (!spot) return;
      moved = true;
      element.classList.add("held");
      this.box.classList.add("bending");
      shown.spot = [spot.u, spot.v];
      this.point(spot.u, spot.v, shown.ground);
      handle.drag(shown.spot);
    });
    const end = () => {
      from = undefined;
      if (moved) handle.drop();
    };
    element.addEventListener("pointerup", end);
    element.addEventListener("pointercancel", end);
    element.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!moved) handle.choose();
    });
    element.addEventListener("dblclick", (e) => e.stopPropagation());
    element.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      from = undefined;
      handle.remove();
    });
    element.addEventListener("keydown", (e) => {
      if (e.key === "Delete" || e.key === "Backspace") handle.remove();
    });
  }

  trace(trail: Trail | undefined) {
    this.trail = trail;
    this.way.show(trail?.past ?? [], trail?.now ?? [], this.wide, this.deep);
    this.travel(1);
  }

  stand(party: PartyStand | undefined) {
    this.stands?.element.remove();
    this.stands = undefined;
    if (party && this.loaded) {
      const element = make("div", "", "party-now");
      element.append(partySign(party.title));
      this.stands = { element, spot: [...party.at], ground: this.point(...party.at) };
      this.holdParty(this.stands, party.at);
      this.labels.append(element);
    }
    this.wake();
  }

  /** The party is clicked, or dragged to another place. */
  private holdParty(shown: { element: HTMLElement; spot: Place; ground: THREE.Vector3 }, begin: Place) {
    const { element } = shown;
    const { openParty, moveParty } = this.options;
    if (!openParty) return;
    /** Where it was taken, and how far its foot is from there. */
    let from: { x: number; y: number; dx: number; dy: number } | undefined;
    let moved = false;
    const put = (spot: Place) => {
      shown.spot = spot;
      this.point(...spot, shown.ground);
      this.wake();
    };
    element.tabIndex = 0;
    element.setAttribute("role", "button");
    element.addEventListener("pointerdown", (e) => {
      if (this.brush) return;
      e.stopPropagation();
      if (e.button !== 0) return;
      const { width, height } = this.size();
      const [foot, box] = [shown.ground.clone().project(this.camera), this.box.getBoundingClientRect()];
      const [x, y] = [box.left + ((foot.x + 1) / 2) * width, box.top + ((1 - foot.y) / 2) * height];
      from = { x: e.clientX, y: e.clientY, dx: x - e.clientX, dy: y - e.clientY };
      moved = false;
      if (moveParty) element.setPointerCapture(e.pointerId);
    });
    element.addEventListener("pointermove", (e) => {
      if (!from || !moveParty) return;
      if (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 4) return;
      const spot = this.under({ clientX: e.clientX + from.dx, clientY: e.clientY + from.dy });
      if (!spot) return;
      moved = true;
      put([spot.u, spot.v]);
    });
    element.addEventListener("pointerup", () => {
      if (from && moved) moveParty?.(shown.spot);
      from = undefined;
    });
    element.addEventListener("pointercancel", () => {
      if (from && moved) put([...begin]);
      from = undefined;
    });
    element.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!moved) openParty();
      moved = false;
    });
    element.addEventListener("dblclick", (e) => e.stopPropagation());
    element.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      from = undefined;
      this.options.menu?.({ party: true }, { x: e.clientX, y: e.clientY });
    });
    element.addEventListener("keydown", (e) => {
      if (e.key === "Enter") openParty();
    });
  }

  /** Its pole is long enough to leave the pins free that it would stand on. */
  private layStanding(width: number, height: number, pins: { x: number; y: number; half: number }[]) {
    if (!this.stands) return;
    const { element, ground } = this.stands;
    const spot = ground.clone().project(this.camera);
    element.hidden = spot.z >= 1;
    const [x, y] = [((spot.x + 1) / 2) * width, ((1 - spot.y) / 2) * height];
    element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    let pole = POLE;
    const near = pins.filter((pin) => Math.abs(pin.x - x) < pin.half + SIGN / 2 && pin.y < y + pin.half);
    // From the lowest pin upwards, as far as they stand close together.
    for (const pin of near.sort((a, b) => b.y - a.y)) {
      if (pin.y + pin.half > y - pole - SIGN && y - (pin.y - pin.half) + 2 > pole) pole = Math.min(LONGEST_POLE, y - (pin.y - pin.half) + 2);
    }
    element.style.setProperty("--pole", `${pole.toFixed(1)}px`);
  }

  survey(ends: Place[], line: Place[]) {
    for (const { element } of this.ends) element.remove();
    this.ends = ends.map((spot) => ({ element: make("div", "", "measured-end"), spot, ground: this.point(spot[0], spot[1]) }));
    this.labels.append(...this.ends.map((end) => end.element));
    this.measured.showMeasured(line, this.wide, this.deep);
    this.wake();
  }

  private layEnds(width: number, height: number) {
    for (const { element, ground } of [...this.ends, ...this.handles]) {
      const spot = ground.clone().project(this.camera);
      element.hidden = spot.z >= 1;
      const [x, y] = [((spot.x + 1) / 2) * width, ((1 - spot.y) / 2) * height];
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  }

  travel(part: number) {
    const { trail } = this;
    this.walked = part;
    this.way.travel(part, trail?.past.length ?? 0);
    const at = part < 1 && trail ? beginning(trail.now, part, this.aspect).at(-1) : trail?.party;
    this.party = at && this.point(at[0], at[1]);
    this.wake();
  }

  private put({ spot, ground }: Shown) {
    this.point(spot.u, spot.v, ground);
  }

  /** A pin is clicked, or dragged to another place. */
  private holdPin(shown: Shown) {
    const { element, pin } = shown;
    let from: PointerEvent | undefined;
    let moved: { u: number; v: number } | undefined;
    element.addEventListener("pointerdown", (e) => {
      if (this.brush) return;
      e.stopPropagation();
      if (e.button !== 0) return;
      from = e;
      moved = undefined;
      if (this.options.movePin) element.setPointerCapture(e.pointerId);
    });
    element.addEventListener("pointermove", (e) => {
      if (!from || !this.options.movePin) return;
      if (!moved && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) < 4) return;
      // The pointer holds the pin, which is above its place.
      const spot = this.under({ clientX: e.clientX, clientY: e.clientY + this.halfOf(shown) + LINE });
      if (!spot) return;
      moved = spot;
      Object.assign(shown.spot, spot);
      this.settle();
    });
    const end = () => {
      if (moved) this.options.movePin?.(pin.id, Math.round(moved.u * PARTS), Math.round(moved.v * PARTS));
      from = undefined;
    };
    element.addEventListener("pointerup", end);
    element.addEventListener("pointercancel", () => {
      from = moved = undefined;
      Object.assign(shown.spot, { u: pin.x / PARTS, v: pin.y / PARTS });
      this.settle();
    });
    element.addEventListener("click", () => {
      if (!moved) this.options.openPin(pin.id);
      moved = undefined;
    });
    element.addEventListener("dblclick", (e) => e.stopPropagation());
    element.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      // On a Mac this can be a click of the left button with a key.
      from = undefined;
      this.options.menu?.({ pin: pin.id }, { x: e.clientX, y: e.clientY });
    });
    element.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.options.openPin(pin.id);
    });
  }

  filter(passes: (pin: Pin) => boolean) {
    this.passes = passes;
    this.wake();
  }

  mark(...pins: string[]) {
    this.marked = pins;
    for (const [id, shown] of this.markers) shown.element.classList.toggle("marked", pins.includes(id));
    this.names.mark(pins);
    this.wake();
  }

  /** Whether a mountain stands between the eye and a point. */
  private isBehind(ground: THREE.Vector3) {
    const direction = this.camera.position.clone().sub(ground);
    const far = direction.length();
    direction.divideScalar(far);
    for (let t = 0.15; t < Math.min(far, 6); t += 0.06) {
      const y = ground.y + 0.06 + direction.y * t;
      if (y > HIGHEST * this.high) return false;
      const [u, v] = [(ground.x + direction.x * t) / this.wide + 0.5, (ground.z + direction.z * t) / this.deep + 0.5];
      if (u < 0 || u > 1 || v < 0 || v > 1) return false;
      if (y < this.heightAt(u, v)) return true;
    }
    return false;
  }

  /** Puts the pins where they are seen now. Names that would lie over each other
   * wait until the map is closer. */
  /** Above its pin when it stands there. */
  private layParty(width: number, height: number, pins: { shown: Shown; x: number; y: number; half: number }[]) {
    const { party, token } = this;
    if (!party) return token.remove();
    const pin = pins.find((p) => p.shown.ground.distanceTo(party) < 0.001);
    if (!token.isConnected) this.labels.append(token);
    const spot = party.clone().project(this.camera);
    token.hidden = spot.z >= 1;
    const x = pin?.x ?? ((spot.x + 1) / 2) * width;
    const y = pin ? pin.y - pin.half - 2 : ((1 - spot.y) / 2) * height;
    token.style.transform = `translate(${x.toFixed(1)}px, ${(y - 6).toFixed(1)}px) translate(-50%, -100%)`;
  }

  /** How near the map is seen, in percent of where the whole of it is. */
  get percent() {
    const [at, target] = this.home();
    return (100 * at.distanceTo(target)) / this.camera.position.distanceTo(this.controls.target);
  }

  zoomTo(percent: number) {
    if (!this.loaded) return;
    this.flight = undefined;
    const { camera, controls } = this;
    const [at, target] = this.home();
    const away = Math.min(controls.maxDistance, (100 * at.distanceTo(target)) / percent);
    camera.position.sub(controls.target).setLength(away).add(controls.target);
    this.wake();
  }

  reset() {
    if (this.loaded) this.fly(...this.home(), 700);
  }

  sizePins(percent: number) {
    if (percent === this.pinSize) return;
    this.pinSize = percent;
    this.labels.style.setProperty("--pins", String(percent / 100));
    this.build();
  }

  /** How far a pin goes to each side of its middle, in pixels. The style has the same sizes. */
  private halfOf({ element }: Shown) {
    // It would hide the building below it if it grew too.
    const part = Math.min(1, this.pinSize / 100);
    return (element.classList.contains("with-sign") ? Math.max(10, 24 * part) : Math.max(6, 14 * part)) / 2;
  }

  private layPins() {
    const { camera } = this;
    const { width, height } = this.size();
    const { percent } = this;
    this.names.look(camera, height, (pin) => this.passes(pin) && isNear(percent, pin.from_zoom));
    const spot = new THREE.Vector3();
    const near = [...this.markers.values()].map((shown) => ({ shown, away: shown.ground.distanceToSquared(camera.position) }));
    const first = (id: string) => (this.marked.includes(id) ? 1 : 0);
    near.sort((a, b) => first(b.shown.pin.id) - first(a.shown.pin.id) || a.away - b.away);
    /** The pins that are seen, and then also names: left, top, right, bottom. */
    const taken: number[][] = [];
    const seen: { shown: Shown; x: number; y: number; half: number }[] = [];
    near.forEach(({ shown }, i) => {
      const { pin, element, ground } = shown;
      spot.copy(ground);
      spot.y += shown.tall;
      spot.project(camera);
      const half = this.halfOf(shown);
      const [x, y] = [((spot.x + 1) / 2) * width, ((1 - spot.y) / 2) * height - half - LINE];
      const inside = spot.z < 1 && x > -200 && x < width + 40 && y > -40 && y < height + 40;
      element.hidden = !inside || !!pin.lettering?.alone || !this.passes(pin) || !isNear(percent, pin.from_zoom);
      if (element.hidden) return;
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
      element.style.zIndex = String(near.length - i);
      seen.push({ shown, x, y, half });
      taken.push([x - half, y - half + 1, x + half, y + half - 1]);
    });
    this.layParty(width, height, seen);
    this.layStanding(width, height, seen);
    this.layEnds(width, height);
    for (const { shown, x, y, half } of seen) {
      const { pin, element, ground, width: long } = shown;
      const marked = this.marked.includes(pin.id);
      const behind = !marked && this.isBehind(ground);
      element.classList.toggle("behind", behind);
      const name = [x + half + 1, y - 11, x + half + 8 + long, y + 11];
      const free = marked || (!behind && !taken.some((t) => t[0] < name[2] && t[2] > name[0] && t[1] < name[3] && t[3] > name[1]));
      element.classList.toggle("unnamed", !free);
      if (free) taken.push(name);
    }
  }

  // ---- shaping -------------------------------------------------------------------------

  setBrush(brush: Brush | undefined) {
    this.brush = brush;
    this.hold(!!brush);
  }

  get surface() {
    return this.box;
  }

  aim(at: { clientX: number; clientY: number }, radius?: number) {
    const spot = radius === undefined ? undefined : this.under(at);
    if (spot || this.circle.visible) this.drawCircle(spot, radius);
  }

  /** The button that turns the map now paints. */
  hold(to: boolean) {
    this.box.classList.toggle("shaping", to);
    this.controls.mouseButtons.LEFT = to ? null : THREE.MOUSE.ROTATE;
    this.controls.mouseButtons.RIGHT = to ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
    if (!to) this.drawCircle(undefined);
  }

  lay(political: Political | undefined) {
    const could = this.canPaintGround;
    this.political = political;
    this.overlay.show(political);
    if (could === this.canPaintGround || !this.loaded) return;
    this.mix();
    this.edge();
    this.wake();
  }

  /** Plants or clears forest from one place to the next. Tells whether anything changed. */
  private strokeForest(from: Spot, to: Spot, plant: boolean) {
    const { width, height } = this.relief;
    const changed = brushForest(this.relief, from, to, this.brushSize * (Math.max(width, height) - 1), plant);
    if (changed) this.plant();
    return changed;
  }

  /** What automatic forests are planted on, and where trees would be seen. */
  get soil() {
    const { relief, scenery } = this;
    return { relief, grows: (cell: number) => scenery.grows(relief, cell) };
  }

  /** How many cells have forest, with those that this computer leaves out. */
  get wooded() {
    return (this.draft ?? this.relief.forest).reduce((n, cell) => n + Number(isWood(cell)), 0);
  }

  /** Shows other forests, which are not kept yet. Without any, those of the map. */
  sketch(forest: Uint8Array | undefined) {
    if (!forest && !this.draft) return;
    this.draft = forest;
    if (this.loaded && !this.closed) this.plant();
  }

  /** Keeps other forests. Gives back what takes only this back again. */
  forest(after: Uint8Array): () => void {
    const before = this.relief.forest.slice();
    const change = (to: Uint8Array) => {
      this.strokes.push({ forest: this.relief.forest.slice(), trees: this.relief.trees.slice() });
      this.relief.forest = to;
      this.draft = undefined;
      this.own = true;
      this.plant();
      this.changed();
    };
    change(after.slice());
    return () => {
      const now = this.relief.forest;
      if (!this.closed && now.length === before.length) change(takenBack(now, before, after));
    };
  }

  /** One moment of a stroke, in seconds. Gives back the part that it changed, which is not
   * drawn yet. */
  private stroke({ u, v }: { u: number; v: number }, brush: "raise" | "lower" | "smooth", seconds: number): Part | undefined {
    const { width, height, heights, lakes } = this.relief;
    const { clean } = this.options;
    const radius = this.brushSize * (Math.max(width, height) - 1);
    const [cx, cy] = [u * (width - 1), v * (height - 1)];
    const [x0, y0] = [Math.max(0, Math.floor(cx - radius)), Math.max(0, Math.floor(cy - radius))];
    const [x1, y1] = [Math.min(width, Math.ceil(cx + radius) + 1), Math.min(height, Math.ceil(cy + radius) + 1)];
    let [sum, count] = [0, 0];
    const each = (work: (i: number, weight: number) => void) => {
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const away = Math.hypot(x - cx, y - cy) / radius;
          if (away < 1) work(y * width + x, (1 - away * away) ** 2);
        }
      }
    };
    each((i, weight) => {
      sum += heights[i] * weight;
      count += weight;
    });
    if (!count) return;
    const mean = sum / count;
    each((i, weight) => {
      const change = brush === "smooth" ? (mean - heights[i]) * 6 : brush === "raise" ? 0.7 : -0.7;
      const to = heights[i] + change * seconds * weight;
      // On a clean map its own tools say what is sea, and that stays so.
      const [low, high] = !clean ? [LOWEST + 0.05, HIGHEST - 0.1] : heights[i] < 0 ? [LOWEST + 0.05, -0.002] : [0.004, HIGHEST - 0.1];
      heights[i] = Math.min(high, Math.max(low, to));
      // Who raises a lake wants land there.
      if (!clean && brush === "raise" && weight > 0.3) lakes[i] = 0;
    });
    return [x0, y0, x1, y1];
  }

  /** The clean map of what is shown, if that is shown. */
  get clean() {
    return this.options.clean;
  }

  /** After a stroke on the clean map the heights follow it. `before` is what that was, and
   * the new water is a lake if it is `level`. */
  flood(before: Uint8Array, level: boolean) {
    const { clean } = this.options;
    if (!clean) return;
    const { kinds } = clean.kinds;
    const still = level ? kinds.map((k, i) => Number(k === FRESH && before[i] !== FRESH)) : undefined;
    this.settleWater(copy(this.relief), true, { still });
  }

  /** The land around water was changed: rivers still run down, and lakes stay level. */
  private endHeights(before: Relief, part: Part) {
    const { width, lakes } = this.relief;
    const again = new Uint8Array(lakes.length);
    for (let y = part[1]; y < part[3]; y++) for (let x = part[0]; x < part[2]; x++) again[y * width + x] = lakes[y * width + x];
    if (this.options.clean && again.includes(1)) this.settleWater(before, false, { again });
    else this.remember(before, part);
  }

  private settleWater(before: Relief, coast: boolean, how: Parameters<typeof follow>[2]) {
    const { relief } = this;
    const { width, height } = relief;
    const now = follow(relief, this.options.clean!.kinds, how);
    const part: Part = [width, height, 0, 0];
    for (let i = 0; i < now.heights.length; i++) {
      if (now.heights[i] === before.heights[i] && now.lakes[i] === before.lakes[i]) continue;
      const [x, y] = [i % width, Math.floor(i / width)];
      [part[0], part[1], part[2], part[3]] = [Math.min(part[0], x), Math.min(part[1], y), Math.max(part[2], x + 1), Math.max(part[3], y + 1)];
    }
    // Also a stroke too small for the heights can be undone.
    if (part[2] <= part[0]) part.splice(0, 4, 0, 0, 1, 1);
    relief.heights.set(now.heights);
    relief.lakes.set(now.lakes);
    this.fill(...part);
    if (relief.forest.some(isWood)) this.plant();
    this.remember(before, part, coast);
  }

  /** Keeps what was there before a stroke. */
  private remember(before: Relief, [x0, y0, x1, y1]: Part, coast = false) {
    const { width } = this.relief;
    const wide = x1 - x0;
    const [heights, lakes] = [new Float32Array(wide * (y1 - y0)), new Uint8Array(wide * (y1 - y0))];
    for (let y = y0; y < y1; y++) {
      heights.set(before.heights.subarray(y * width + x0, y * width + x1), (y - y0) * wide);
      lakes.set(before.lakes.subarray(y * width + x0, y * width + x1), (y - y0) * wide);
    }
    this.strokes.push({ x: x0, y: y0, width: wide, heights, lakes, coast });
    this.own = true;
    this.changed();
  }

  get canUndo() {
    return this.strokes.length > 0;
  }

  /** Whether the last step changed trees or a look. */
  get canUndoLook() {
    const last = this.strokes.at(-1);
    return !!last && ("forest" in last || "looks" in last || "back" in last);
  }

  async undo(): Promise<unknown> {
    const last = this.strokes.pop();
    if (!last) return;
    if ("looks" in last || "back" in last) {
      this.onChange();
      return "back" in last ? last.back() : this.regions?.undo();
    }
    if ("all" in last) {
      this.own = last.own;
      this.use(last.all);
    } else if ("forest" in last) {
      this.relief.forest = last.forest;
      this.relief.trees = last.trees;
      this.plant();
    } else {
      const { width, heights, lakes } = this.relief;
      const rows = last.heights.length / last.width;
      for (let y = 0; y < rows; y++) {
        const [from, to] = [y * last.width, (last.y + y) * width + last.x];
        heights.set(last.heights.subarray(from, from + last.width), to);
        lakes.set(last.lakes.subarray(from, from + last.width), to);
      }
      this.fill(last.x, last.y, last.x + last.width, last.y + rows);
      if (this.relief.forest.some(isWood)) this.plant();
    }
    this.changed();
    if ("coast" in last && last.coast) await this.options.clean?.undo();
    return;
  }

  // ---- other looks for parts of the map ------------------------------------------------

  private async openRegions({ width, height }: Relief) {
    const { onError = console.error, saveLooks } = this.options;
    let regions: Regions | undefined;
    try {
      regions = await Regions.open(this.view.painted, { width, height }, { onError, save: saveLooks });
    } catch (error) {
      onError(error);
    }
    if (this.closed) return;
    this.regions?.close();
    this.regions = regions;
    this.strokes = this.strokes.filter((stroke) => !("looks" in stroke));
    if (regions) regions.onDrawn = (part) => this.redraw(part);
  }

  /** Shows what was painted there. */
  private redraw(part?: Drawn) {
    if (!this.loaded || this.closed) return;
    this.worked = true;
    this.mix(part);
    if (this.leaves !== this.leavesNow()) this.plant();
    this.edge();
    this.wake();
  }

  /** Whether any part of it looks different. */
  get hasLooks() {
    return !!this.regions && !this.regions.isEmpty;
  }

  /** How a part of the map looks at a place. */
  styleAt(part: "forest" | "ground" | "mountains" | "water", { u, v }: Spot) {
    const { styles, at } = this.lookOf(part);
    const { width, height } = this.relief;
    return styles[at(Math.min(height - 1, Math.floor(v * height)) * width + Math.min(width - 1, Math.floor(u * width)))];
  }

  paintLook(from: Spot, to: Spot, paint: Paint) {
    this.regions?.stroke(from, to, this.brushSize, paint);
  }

  endLook() {
    if (this.regions?.endStroke()) this.step({ looks: true });
  }

  /** The area around a place gets another look. */
  async fillLook(spot: Spot, paint: Paint) {
    if (await this.regions?.fill(spot, paint, this.relief)) this.step({ looks: true });
  }

  /** The land that is `chosen` gets another look. */
  async coverLook(chosen: (u: number, v: number) => boolean, paint: Paint) {
    const { width, height, heights } = this.relief;
    const points = Uint8Array.from(heights, (h, i) => Number(h >= 0 && chosen(((i % width) + 0.5) / width, (Math.floor(i / width) + 0.5) / height)));
    if (await this.regions?.cover(points, paint, this.relief)) this.step({ looks: true });
  }

  /** All of the map looks the same again. */
  async clearLooks() {
    if (await this.regions?.clear()) this.step({ looks: true });
  }

  /** Remembers a step on something else than the heights. */
  step(stroke: Extract<Stroke, { looks: true } | { back: unknown }>) {
    this.strokes.push(stroke);
    if (this.strokes.length > MOST_UNDONE) this.strokes.shift();
    this.onChange();
  }

  /** Back to what is estimated from the picture. */
  estimateAgain(): Promise<void> {
    // It takes some seconds. What is saved or closed meanwhile waits for it.
    const estimating = this.estimating.catch(() => {}).then(() => this.takeEstimate());
    this.estimating = estimating;
    return estimating;
  }

  private async takeEstimate() {
    if (this.closed) return;
    const [before, own] = [this.saved, this.own];
    this.saved = null;
    try {
      const relief = await this.heights(undefined, true);
      if (!this.closed) {
        this.strokes.push({ all: copy(this.relief), own });
        this.use(relief);
      }
    } finally {
      this.saved = before;
    }
    if (this.closed) return void this.changes++;
    this.changed();
  }

  get strength() {
    return this.relief.strength;
  }

  /** How high the mountains are shown, in percent. */
  set strength(percent: number) {
    this.setStrength(percent);
    this.own = true;
    this.changed();
  }

  private changed() {
    if (this.strokes.length > MOST_UNDONE) this.strokes.shift();
    this.changes++;
    this.onChange();
    clearTimeout(this.timer);
    // Each saved state is a file, so not after every stroke.
    this.timer = window.setTimeout(() => this.keep(), 15_000);
  }

  /** Saves when nobody waits for it. */
  private keep() {
    this.saveHeights().catch((error) => this.options.onError?.(error));
  }

  /** Keeps what was changed. */
  async save(): Promise<void> {
    await Promise.all([this.saveHeights(), this.regions?.save()]);
  }

  private saveHeights(): Promise<void> {
    clearTimeout(this.timer);
    const { saveHeights } = this.options;
    // One that failed is tried again with the next.
    this.saving = this.saving.catch(() => {}).then(async () => {
      await this.estimating.catch(() => {});
      if (!saveHeights || this.kept === this.changes) return;
      const now = this.changes;
      this.saved = await saveHeights(this.own ? copy(this.relief) : undefined);
      this.kept = now;
    });
    return this.saving;
  }

  /** Another computer or an older state brought other heights. */
  async follow(view: MapView) {
    this.view = view;
    this.wear();
    if (this.regions?.isOlderThan(view.painted)) {
      await this.openRegions(this.relief);
      this.redraw();
    }
    // What is being changed here now is newer.
    if (view.relief === this.saved || this.kept !== this.changes) return;
    this.saved = view.relief;
    const relief = await this.heights();
    if (this.closed || this.saved !== view.relief) return;
    this.strokes = [];
    const { width, height } = this.relief;
    if (relief.width !== width || relief.height !== height) {
      await this.save();
      await this.openRegions(relief);
    }
    this.use(relief);
    this.onChange();
  }

  close() {
    if (this.closed) return;
    this.keep();
    this.closed = true;
    this.options.clean?.drawn.delete(this.redrawn);
    cancelAnimationFrame(this.frame);
    this.resized.disconnect();
    removeEventListener("focus", this.focused);
    for (const forget of this.settings) forget();
    this.fps.remove();
    this.scenery.close();
    this.overlay.close();
    this.heavens.close();
    this.shore.close();
    this.blend.close();
    this.regions?.close();
    this.roads.close();
    this.bent.close();
    this.way.close();
    this.measured.close();
    this.names.close();
    this.bar.remove();
    this.controls.dispose();
    for (const thing of [this.ground, this.base, this.sides, this.circle]) {
      thing.geometry.dispose();
      thing.material.dispose();
    }
    this.ground.material.map?.dispose();
    this.shine?.dispose();
    this.sun.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.box.remove();
  }
}

/** The triangles between the points of a grid, or between each second one. */
function triangles(width: number, height: number, step: number) {
  const index: number[] = [];
  const next = (n: number, end: number) => Math.min(n + step, end - 1);
  for (let y = 0; y < height - 1; y += step) {
    for (let x = 0; x < width - 1; x += step) {
      const [a, b] = [y * width + x, y * width + next(x, width)];
      const [c, d] = [next(y, height) * width + x, next(y, height) * width + next(x, width)];
      index.push(a, c, b, b, c, d);
    }
  }
  return new THREE.BufferAttribute(new Uint32Array(index), 1);
}
