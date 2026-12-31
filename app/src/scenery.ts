// What stands on a map in 3D: buildings at its pins, and forests.
import * as THREE from "three";
import { CELL, cellsOf, CLEARED, isWood, PARTLY, woodAt, type Relief } from "./heights";
import type { Building } from "./buildings";
import { building, sizeOf, YARDS } from "./models";
import type { Styles } from "./styles";
import { setting } from "./settings";
import { GONE, LAMPS, release, solid } from "./surfaces";
import type { Dress } from "./thing-styles";
import { DRESS_OF, grove, GROVES, treesOf } from "./trees";
import { Yards } from "./yards";

/** Seconds, for all that moves. */
export type Clock = { value: number };
export type Spot = { u: number; v: number };

/** A building at a pin: how large in percent, from which zoom it is shown, and how it looks
 * if not like the others. */
export type Standing = { spot: Spot; kind: Building; percent: number; from: number; style?: Styles["buildings"] };
/** Whether something that waits for a closer look is shown. `zoom` is in percent. */
export const isNear = (zoom: number, from: number) => zoom * 1.05 >= from;

/** How far to both sides the slope under a group of trees is measured. */
const NEAR = 0.006;
/** So much a slope with trees rises at most. */
const STEEP = 1.15;
const UP = new THREE.Vector3(0, 1, 0);
const [WEST, EAST] = [new THREE.Vector3(), new THREE.Vector3()];

/** The same number for the same cell every time, from 0 to 1. */
const chance = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

type Copies = THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;
/** `from` is the zoom, in percent, from which it is shown. `gone` has a bit for each tree of
 * a group that is missing. */
type Copy = { spot: Spot; turn: number; size: number; from?: number; hidden?: boolean; gone?: number };
type Woods = Pick<Relief, "width" | "height" | "forest" | "trees">;
type Shapes = { near: THREE.BufferGeometry; far: THREE.BufferGeometry; afar?: THREE.BufferGeometry; shadow: THREE.BufferGeometry };
/** All copies of one thing. Those near the eye have more parts, trees very far from it
 * have few, those out of sight are not drawn at all, and a simple one throws the shadow of each. */
type Kind = {
  style?: Styles["buildings"];
  copies: Copy[];
  /** Where each copy that is not hidden stands. */
  places: Float32Array;
  /** How large each of these is, and which of its trees are missing. */
  sizes: Float32Array;
  gone: Float32Array;
  count: number;
  /** How far any part of it is from its place. */
  wide: number;
  near: Copies;
  far: Copies;
  afar?: Copies;
  shadow: Copies;
};

/** From so near all parts of a building are seen, in the units of the scene. */
const NEAR_BUILDING = 5;
/** Trees that are at least so many pixels high get all their leaves, and those of so many
 * have leaves at all. That goes by what the user chose for them. */
const FINE_TREES = { high: [14, 0], near: [36, 9], low: [Infinity, Infinity] };
/** Slow computers do not draw all leaves. */
const FINE_SIMPLE = { high: [Infinity, 0], near: [Infinity, 22], low: [Infinity, Infinity] };
/** About how high a tree is, and how far from a road or in the water one can stand, in the
 * units of the scene. */
const [TALL, BESIDE] = [0.1, 0.054];
/** The side of the squares in which the places of roads are looked up. */
const SQUARE = 0.08;

const squareOf = (x: number, z: number) => `${Math.floor(x / SQUARE)} ${Math.floor(z / SQUARE)}`;

const goneOf = (mesh: Copies) => mesh.geometry.getAttribute("gone") as THREE.InstancedBufferAttribute;
/** The same shape, with room for what is missing in each copy. */
function withGone(shape: THREE.BufferGeometry, count: number) {
  const now = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(shape.attributes)) now.setAttribute(name, attribute);
  now.setIndex(shape.index);
  return now.setAttribute("gone", new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
}

export class Scenery {
  readonly group = new THREE.Group();
  /** One for each dress, and nothing shines in those for slow computers. */
  private readonly materials = new Map<string, THREE.Material>();
  private readonly lamps = { value: LAMPS };
  private sky: THREE.Texture | undefined;
  /** How much of the sky is seen in things that shine. */
  private bright = 1;
  private styles: Pick<Styles, "forest" | "buildings"> = { forest: "realistic", buildings: "realistic" };
  private readonly unseen = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  private readonly shade = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  /** Places on the roads, in squares of the scene. */
  private readonly roads = new Map<string, [number, number][]>();
  /** Each shape is made once and then only copied. */
  private readonly shapes = new Map<string, Shapes>();
  private buildings: Kind[] = [];
  private groves: Kind[] = [];
  private readonly yards: Yards;
  /** The buildings that have one, in the same order. */
  private paved: Standing[] = [];
  /** Where buildings stand, and how far around them no tree does, as a square. */
  private sites: { at: THREE.Vector3; free: number }[] = [];
  /** How near the map is seen, in percent. */
  private zoom = 100;
  private readonly size: () => { wide: number; deep: number };
  /** Slow computers get the simple shapes also from near. */
  private simple = false;

  constructor(
    private readonly clock: Clock,
    private readonly ground: (u: number, v: number, to: THREE.Vector3) => THREE.Vector3,
    surface: (u: number, v: number) => number,
    size: () => { wide: number; deep: number },
    /** Whether there is water. */
    private readonly isWet: (u: number, v: number) => boolean,
  ) {
    this.shade.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${GONE.head}`).replace("#include <begin_vertex>", `#include <begin_vertex>\n${GONE.code}`);
    };
    this.size = size;
    this.yards = new Yards(surface, size);
    this.group.add(this.yards.mesh);
  }

  /** What is seen in things that shine. The ground does without it, which is much less work. */
  mirror(sky: THREE.Texture) {
    this.sky = sky;
    this.shine();
  }

  /** How bright the windows are, and the sky that things show. */
  light(lamps: number, bright: number) {
    this.lamps.value = lamps;
    this.bright = bright;
    this.shine();
  }

  private shine() {
    for (const material of this.materials.values()) {
      if (material instanceof THREE.MeshStandardMaterial) Object.assign(material, { envMap: this.sky ?? null, envMapIntensity: this.bright });
    }
  }

  /** Buildings change at once, and forests when they are planted again. */
  wear(styles: Pick<Styles, "forest" | "buildings">) {
    this.styles = styles;
    this.yards.wear(styles.buildings);
    this.dressBuildings();
  }

  private dressBuildings() {
    for (const { near, far, style } of this.buildings) near.material = far.material = this.materialOfBuildings(style);
  }

  private materialOfBuildings(style = this.styles.buildings) {
    return this.material(style === "realistic" ? undefined : style);
  }

  private material(dress: Dress | undefined): THREE.Material {
    const name = `${dress} ${this.simple}`;
    let material = this.materials.get(name);
    if (!material) {
      // Trees bend a little in the wind, more at the top.
      material = solid({ clock: this.clock, lamps: this.lamps, plain: this.simple, dress });
      this.materials.set(name, material);
      this.shine();
    }
    return material;
  }

  /** Keeps the lines free of trees, but not what is beside them. It is seen when the trees
   * are planted again. */
  clearRoads(lines: (readonly [number, number])[][]) {
    const { wide, deep } = this.size();
    this.roads.clear();
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        const [ax, az, bx, bz] = [(line[i - 1][0] - 0.5) * wide, (line[i - 1][1] - 0.5) * deep, (line[i][0] - 0.5) * wide, (line[i][1] - 0.5) * deep];
        const parts = Math.ceil(Math.hypot(bx - ax, bz - az) / (BESIDE / 2)) || 1;
        for (let n = 0; n <= parts; n++) {
          const [x, z] = [ax + ((bx - ax) * n) / parts, az + ((bz - az) * n) / parts];
          const square = squareOf(x, z);
          const there = this.roads.get(square);
          if (there) there.push([x, z]);
          else this.roads.set(square, [[x, z]]);
        }
      }
    }
  }

  private isRoad(x: number, z: number) {
    for (const a of [-SQUARE, 0, SQUARE]) {
      for (const b of [-SQUARE, 0, SQUARE]) {
        if (this.roads.get(squareOf(x + a, z + b))?.some(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < BESIDE ** 2)) return true;
      }
    }
    return false;
  }

  /** The trees of a group that would stand on a road, in water or where the user wants
   * none, as bits. */
  private missing(copy: Copy, kind: number, relief: Woods, cell: number) {
    const { width, height, forest, trees } = relief;
    const isFree = (u: number, v: number) => {
      const point = Math.round(v * (height - 1)) * width + Math.round(u * (width - 1));
      return forest[cell] === PARTLY ? !woodAt(relief, point) : trees[point] === CLEARED;
    };
    const { wide, deep } = this.size();
    let bits = 0;
    this.each(copy, kind, (x, z, n) => {
      const [u, v] = [x / wide + 0.5, z / deep + 0.5];
      if (u < 0 || u > 1 || v < 0 || v > 1 || this.isWet(u, v) || isFree(u, v) || this.isRoad(x, z)) bits += 2 ** n;
    });
    return bits;
  }

  /** Tells where each tree of a group stands in the scene. */
  private each({ spot, turn, size }: Copy, kind: number, tell: (x: number, z: number, n: number) => void) {
    const { wide, deep } = this.size();
    const [sin, cos] = [Math.sin(turn) * size, Math.cos(turn) * size];
    treesOf(kind).forEach((tree, n) => tell((spot.u - 0.5) * wide + tree.x * cos + tree.z * sin, (spot.v - 0.5) * deep + tree.z * cos - tree.x * sin, n));
  }

  /** `limit` is how many groups of trees this computer draws. `styleAt` tells how the trees look at a place. */
  plant(relief: Woods, limit: number, simple = false, styleAt = (_: Spot) => this.styles.forest) {
    this.simple = simple;
    this.dressBuildings();
    let cells: number[] = [];
    relief.forest.forEach((has, i) => isWood(has) && cells.push(i));
    // Fewer trees are thinned out everywhere, instead of leaving a part empty.
    if (cells.length > limit) cells = cells.sort((a, b) => chance(a) - chance(b)).slice(0, limit);
    const copies: Copy[] = cells.map((cell) => ({ spot: this.spotOf(relief, cell), turn: chance(cell) * 6, size: 0.85 + chance(cell + 0.5) * 0.35 }));
    this.free(this.groves);
    // By the cell, so that the other forests stay as they are when one changes.
    const kinds = cells.map((cell) => Math.floor(chance(cell + 0.8) * GROVES));
    copies.forEach((copy, i) => (copy.gone = this.missing(copy, kinds[i], relief, cells[i])));
    const styles = copies.map(({ spot }) => styleAt(spot));
    this.groves = [...new Set(styles)].flatMap((forest) => {
      const material = this.material(DRESS_OF[forest]);
      return Array.from({ length: GROVES }, (_, kind) =>
        this.add(`${forest} ${kind}`, () => grove(kind, forest), copies.filter((_, i) => kinds[i] === kind && styles[i] === forest), material),
      );
    });
    this.settle();
  }

  /** Where the trees of a cell stand: not in rows, but never far from its middle. */
  private spotOf(size: { width: number; height: number }, cell: number): Spot {
    const { across } = cellsOf(size);
    const beside = (n: number) => 0.5 + (chance(cell + n) - 0.5) * 0.7;
    const u = Math.min(1, ((cell % across) + beside(0.3)) * (CELL / (size.width - 1)));
    const v = Math.min(1, (Math.floor(cell / across) + beside(0.7)) * (CELL / (size.height - 1)));
    return { u, v };
  }

  /** Whether trees of this cell would be seen: on land, in no building and on no cliff. */
  grows(size: { width: number; height: number }, cell: number): boolean {
    const spot = this.spotOf(size, cell);
    const where = this.ground(spot.u, spot.v, new THREE.Vector3());
    return where.y > 0 && !this.isBuilt(where) && !!this.slope(spot);
  }

  private isBuilt(where: THREE.Vector3) {
    return this.sites.some(({ at, free }) => (at.x - where.x) ** 2 + (at.z - where.z) ** 2 < free);
  }

  /** How much the ground rises to the east and to the south. Nothing on a cliff. */
  private slope({ u, v }: Spot): [number, number] | undefined {
    const rise = (du: number, dv: number) => {
      this.ground(Math.max(0, u - du), Math.max(0, v - dv), WEST);
      this.ground(Math.min(1, u + du), Math.min(1, v + dv), EAST);
      return (EAST.y - WEST.y) / (du ? EAST.x - WEST.x : EAST.z - WEST.z);
    };
    const [x, z] = [rise(NEAR, 0), rise(0, NEAR)];
    return Math.hypot(x, z) > STEEP ? undefined : [x, z];
  }

  /** The spots are looked at again after each change, so a pin can be dragged. */
  build(spots: Standing[]) {
    this.free(this.buildings);
    const looks = new Map(spots.map(({ kind, style }) => [`${kind} ${style}`, { kind, style }]));
    this.buildings = [...looks.values()].map(({ kind, style }) => {
      const copies = spots.filter((s) => s.kind === kind && s.style === style).map(({ spot, percent, from }) => ({ spot, turn: 0.4, size: sizeOf(kind, percent), from }));
      const shapes = () => ({ near: building(kind), far: building(kind, true), shadow: building(kind, true) });
      return Object.assign(this.add(kind, shapes, copies, this.materialOfBuildings(style)), { style });
    });
    this.paved = spots.filter(({ kind }) => YARDS[kind]);
    this.yards.show(this.paved.map(({ spot, kind, percent, style }) => ({ spot, style, yard: YARDS[kind]!, radius: YARDS[kind]!.radius * sizeOf(kind, percent) })));
    this.pave();
    this.settle();
  }

  /** Puts everything on the ground, after that or a pin moved. */
  settle() {
    for (const kind of this.buildings) this.place(kind);
    this.clear();
    for (const kind of this.groves) this.place(kind, true);
    this.yards.settle();
  }

  /** Shows what is large enough to be seen from there. Tells whether that changed. */
  near(zoom: number): boolean {
    const passed = (from = 0) => isNear(this.zoom, from) !== isNear(zoom, from);
    const changed = this.buildings.some((b) => b.copies.some(({ from }) => passed(from)));
    this.zoom = zoom;
    if (!changed) return false;
    for (const kind of this.buildings) this.place(kind);
    this.pave();
    return true;
  }

  private pave() {
    this.yards.choose((n) => isNear(this.zoom, this.paved[n].from));
  }

  /** No tree grows in a building. */
  private clear() {
    this.sites = this.buildings.flatMap((b) => b.copies.map(({ spot, size }) => ({ at: this.ground(spot.u, spot.v, new THREE.Vector3()), free: (Math.min(b.wide, 0.36) * size + 0.12) ** 2 })));
    const where = new THREE.Vector3();
    for (const { copies } of this.groves) {
      for (const copy of copies) {
        this.ground(copy.spot.u, copy.spot.v, where);
        copy.hidden = this.isBuilt(where);
      }
    }
  }

  get count() {
    const sum = (all: { copies: Copy[] }[]) => all.reduce((n, { copies }) => n + copies.length, 0);
    return { groves: sum(this.groves), buildings: sum(this.buildings), seen: this.buildings.reduce((n, { count }) => n + count, 0) };
  }

  /** How many trees are seen so near a place, in the units of the scene. */
  treesNear(u: number, v: number, reach: number) {
    const { wide, deep } = this.size();
    const [x, z] = [(u - 0.5) * wide, (v - 0.5) * deep];
    let near = 0;
    this.groves.forEach(({ copies }, i) => {
      for (const copy of copies.filter(({ hidden }) => !hidden)) {
        this.each(copy, i % GROVES, (tx, tz, n) => {
          const isGone = Math.floor(copy.gone! / 2 ** n) % 2;
          if (!isGone && Math.hypot(tx - x, tz - z) < reach) near++;
        });
      }
    });
    return near;
  }

  /** With `slope` each tree of a group stands on the ground, still upright. */
  private place(kind: Kind, slope = false) {
    const slant = new THREE.Matrix4();
    const [where, how, large, matrix] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Matrix4()];
    kind.count = 0;
    for (const { spot, turn, size, from = 0, hidden, gone = 0 } of kind.copies) {
      if (hidden || !isNear(this.zoom, from)) continue;
      this.ground(spot.u, spot.v, where);
      matrix.compose(where, how.setFromAxisAngle(UP, turn), large.setScalar(size));
      if (slope) {
        const rises = this.slope(spot);
        if (!rises) continue;
        const [x, z] = rises;
        slant.set(1, 0, 0, 0, x, 1, z, -x * where.x - z * where.z, 0, 0, 1, 0, 0, 0, 0, 1);
        matrix.premultiply(slant);
      }
      kind.sizes[kind.count] = size;
      kind.gone[kind.count] = gone;
      matrix.toArray(kind.places, 16 * kind.count++);
    }
    kind.shadow.instanceMatrix.needsUpdate = true;
    goneOf(kind.shadow).needsUpdate = true;
  }

  /** Chooses what is drawn, and how fine, before each picture from another place. The
   * picture is so many pixels high. */
  look(camera: THREE.PerspectiveCamera, height: number) {
    const seen = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const ball = new THREE.Sphere();
    // From so far a tree has as many pixels.
    const [fine, leaves] = (this.simple ? FINE_SIMPLE : FINE_TREES)[setting("treeDetail")].map((pixels) => (TALL * height) / (2 * Math.tan((camera.fov * Math.PI) / 360) * pixels));
    const ofBuildings = [this.simple ? 0 : NEAR_BUILDING, Infinity];
    for (const [kinds, [close, least]] of [[this.buildings, ofBuildings], [this.groves, [fine, leaves]]] as const) {
      for (const { near, far, afar, places, sizes, gone, count, wide } of kinds) {
        const all = afar ? [near, far, afar] : [near, far];
        for (const mesh of all) mesh.count = 0;
        for (let i = 0; i < count; i++) {
          ball.center.fromArray(places, i * 16 + 12);
          ball.radius = wide * sizes[i] * 1.25;
          if (!seen.intersectsSphere(ball)) continue;
          const away = ball.center.distanceTo(camera.position);
          const mesh = afar && away >= least * sizes[i] ? afar : away < close * sizes[i] ? near : far;
          goneOf(mesh).array[mesh.count] = gone[i];
          (mesh.instanceMatrix.array as Float32Array).set(places.subarray(i * 16, i * 16 + 16), 16 * mesh.count++);
        }
        for (const mesh of all) mesh.instanceMatrix.needsUpdate = goneOf(mesh).needsUpdate = mesh.count > 0;
      }
    }
  }

  private add(name: string, make: () => Shapes, copies: Copy[], material: THREE.Material): Kind {
    if (!this.shapes.has(name)) this.shapes.set(name, make());
    const shapes = this.shapes.get(name)!;
    const places = new Float32Array(copies.length * 16);
    const [near, far, shadow, afar] = [shapes.near, shapes.far, shapes.shadow, ...(shapes.afar ? [shapes.afar] : [])].map((shape) => {
      const mesh: Copies = new THREE.InstancedMesh(withGone(shape, copies.length), material, copies.length);
      mesh.receiveShadow = true;
      // `look` has done this.
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    });
    const kind: Kind = { copies, places, sizes: new Float32Array(copies.length), gone: goneOf(shadow).array as Float32Array, count: 0, near, far, afar, shadow, wide: 0 };
    shadow.instanceMatrix.array = places;
    shadow.material = this.unseen;
    shadow.customDepthMaterial = this.shade;
    shadow.castShadow = true;
    // Only the sun sees it.
    shadow.onBeforeShadow = () => (shadow.count = kind.count);
    shadow.onBeforeRender = () => (shadow.count = 0);
    shapes.far.computeBoundingSphere();
    const { center, radius } = shapes.far.boundingSphere!;
    kind.wide = center.length() + radius;
    return kind;
  }

  private free(kinds: Kind[]) {
    for (const mesh of kinds.flatMap(({ near, far, afar, shadow }) => [near, far, shadow, ...(afar ? [afar] : [])])) {
      this.group.remove(mesh);
      mesh.dispose();
      // The others go on using the shape.
      for (const name of Object.keys(mesh.geometry.attributes)) if (name !== "gone") mesh.geometry.deleteAttribute(name);
      mesh.geometry.dispose();
    }
  }

  close() {
    this.free([...this.buildings, ...this.groves]);
    for (const shape of [...this.shapes.values()].flatMap(({ near, far, afar, shadow }) => [near, far, shadow, ...(afar ? [afar] : [])])) shape.dispose();
    this.yards.close();
    for (const material of this.materials.values()) material.dispose();
    this.unseen.dispose();
    this.shade.dispose();
    release();
  }
}
