// What stands on a map in 3D: buildings at its pins, and forests.
import * as THREE from "three";
import { CELL, cellsOf, isWood, type Relief } from "./heights";
import type { Building } from "./buildings";
import { building, sizeOf, YARDS } from "./models";
import type { Styles } from "./styles";
import { LAMPS, release, solid } from "./surfaces";
import type { Dress } from "./thing-styles";
import { DRESS_OF, grove, GROVES } from "./trees";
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
/** `from` is the zoom, in percent, from which it is shown. */
type Copy = { spot: Spot; turn: number; size: number; from?: number; hidden?: boolean };
type Shapes = { near: THREE.BufferGeometry; far: THREE.BufferGeometry; afar?: THREE.BufferGeometry; shadow: THREE.BufferGeometry };
/** All copies of one thing. Those near the eye have more parts, trees very far from it
 * have few, those out of sight are not drawn at all, and a simple one throws the shadow of each. */
type Kind = {
  style?: Styles["buildings"];
  copies: Copy[];
  /** Where each copy that is not hidden stands. */
  places: Float32Array;
  /** How large each of these is. */
  sizes: Float32Array;
  count: number;
  /** How far any part of it is from its place. */
  wide: number;
  near: Copies;
  far: Copies;
  afar?: Copies;
  shadow: Copies;
};

/** From so near all parts of a building or a tree are seen, in the units of the scene. */
const [NEAR_BUILDING, NEAR_GROVE] = [5, 3.4];
/** From so far a tree is only a few pixels wide. Slow computers do not look that closely. */
const [AFAR, AFAR_SIMPLE] = [9, 4];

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
  /** Slow computers get the simple shapes also from near. */
  private simple = false;

  constructor(
    private readonly clock: Clock,
    private readonly ground: (u: number, v: number, to: THREE.Vector3) => THREE.Vector3,
    surface: (u: number, v: number) => number,
    size: () => { wide: number; deep: number },
  ) {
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

  /** `limit` is how many groups of trees this computer draws. None stand in the cells
   * that are `cleared`. `styleAt` tells how the trees look at a place. */
  plant(relief: Pick<Relief, "width" | "height" | "forest">, limit: number, cleared: Set<number>, simple = false, styleAt = (_: Spot) => this.styles.forest) {
    this.simple = simple;
    this.dressBuildings();
    let cells: number[] = [];
    relief.forest.forEach((has, i) => isWood(has) && !cleared.has(i) && cells.push(i));
    // Fewer trees are thinned out everywhere, instead of leaving a part empty.
    if (cells.length > limit) cells = cells.sort((a, b) => chance(a) - chance(b)).slice(0, limit);
    const copies = cells.map((cell) => ({ spot: this.spotOf(relief, cell), turn: chance(cell) * 6, size: 0.85 + chance(cell + 0.5) * 0.35 }));
    this.free(this.groves);
    const styles = copies.map(({ spot }) => styleAt(spot));
    this.groves = [...new Set(styles)].flatMap((forest) => {
      const material = this.material(DRESS_OF[forest]);
      return Array.from({ length: GROVES }, (_, kind) =>
        this.add(`${forest} ${kind}`, () => grove(kind, forest), copies.filter((_, i) => i % GROVES === kind && styles[i] === forest), material),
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

  /** With `slope` each tree of a group stands on the ground, still upright. */
  private place(kind: Kind, slope = false) {
    const slant = new THREE.Matrix4();
    const [where, how, large, matrix] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Matrix4()];
    kind.count = 0;
    for (const { spot, turn, size, from = 0, hidden } of kind.copies) {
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
      matrix.toArray(kind.places, 16 * kind.count++);
    }
    kind.shadow.instanceMatrix.needsUpdate = true;
  }

  /** Chooses what is drawn, and how fine, before each picture from another place. */
  look(camera: THREE.PerspectiveCamera) {
    const seen = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const ball = new THREE.Sphere();
    const least = this.simple ? AFAR_SIMPLE : AFAR;
    for (const [kinds, close] of [[this.buildings, NEAR_BUILDING], [this.groves, NEAR_GROVE]] as const) {
      for (const { near, far, afar, places, sizes, count, wide } of kinds) {
        const all = afar ? [near, far, afar] : [near, far];
        for (const mesh of all) mesh.count = 0;
        for (let i = 0; i < count; i++) {
          ball.center.fromArray(places, i * 16 + 12);
          ball.radius = wide * sizes[i] * 1.25;
          if (!seen.intersectsSphere(ball)) continue;
          const away = ball.center.distanceTo(camera.position);
          const mesh = afar && away > least ? afar : !this.simple && away < close * sizes[i] ? near : far;
          (mesh.instanceMatrix.array as Float32Array).set(places.subarray(i * 16, i * 16 + 16), 16 * mesh.count++);
        }
        for (const mesh of all) mesh.instanceMatrix.needsUpdate = mesh.count > 0;
      }
    }
  }

  private add(name: string, make: () => Shapes, copies: Copy[], material: THREE.Material): Kind {
    if (!this.shapes.has(name)) this.shapes.set(name, make());
    const shapes = this.shapes.get(name)!;
    const places = new Float32Array(copies.length * 16);
    const [near, far, shadow, afar] = [shapes.near, shapes.far, shapes.shadow, ...(shapes.afar ? [shapes.afar] : [])].map((shape) => {
      const mesh: Copies = new THREE.InstancedMesh(shape, material, copies.length);
      mesh.receiveShadow = true;
      // `look` has done this.
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    });
    const kind: Kind = { copies, places, sizes: new Float32Array(copies.length), count: 0, near, far, afar, shadow, wide: 0 };
    shadow.instanceMatrix.array = places;
    shadow.material = this.unseen;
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
    }
  }

  close() {
    this.free([...this.buildings, ...this.groves]);
    for (const shape of [...this.shapes.values()].flatMap(({ near, far, afar, shadow }) => [near, far, shadow, ...(afar ? [afar] : [])])) shape.dispose();
    this.yards.close();
    for (const material of this.materials.values()) material.dispose();
    this.unseen.dispose();
    release();
  }
}
