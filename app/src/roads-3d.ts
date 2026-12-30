// Roads and the party's way on a map in 3D: bands that lie on the ground.
import * as THREE from "three";
import type { Road } from "./backend";
import { LONGEST_BRIDGE } from "./bridges";
import { nearest, type Place } from "./lines";
import type { Styles } from "./styles";
import { layerOf, type Surface } from "./surface-names";
import { earthen } from "./terrain";

/** Without a `style` it looks like the other roads. */
export type Path = { id: string; line: Place[]; draft?: Road["draft"]; style?: Styles["roads"] };

/** Half the width of a road, in the units of the scene. */
const HALF = 0.012;
/** The same of the party's way, and how long a dash of it is together with the gap. */
const [WAY, DASH] = [0.05, 0.26];
/** So close together it follows the ground. */
const STEP = 0.025;
/** The same as in 2D, where the longer side of the map is 16 units. A bridge is so much
 * higher in the middle, for each unit of its length. */
const [BRIDGE, ARCH] = [16 * LONGEST_BRIDGE, 0.09];
/** Across a road: where, and which part of it is the darker edge. */
const ACROSS = [-1, -0.68, 0.68, 1];
const MARKED = new THREE.Color(0xffe9b0);
type RoadLook = { edge: THREE.Color; top: THREE.Color; surface: Surface; stone: THREE.Color; parapet: THREE.Color; dash?: number };
/** `stone` and `parapet` are those of its bridges. */
const roadLook = (edge: number, top: number, surface: Surface, stone = 0xb9b2a4, parapet = 0x5b554c, dash?: number): RoadLook => {
  const [a, b, c, d] = [edge, top, stone, parapet].map((color) => new THREE.Color(color));
  return { edge: a, top: b, surface, stone: c, parapet: d, dash };
};
const LOOKS: Record<Styles["roads"], RoadLook> = {
  realistic: roadLook(0x3a2614, 0xa07a55, "dirt"),
  paved: roadLook(0x4a4640, 0xa39c90, "cobble"),
  cartoon: roadLook(0xb98a4e, 0xf0d398, "plain", 0xd9d2e0, 0x8d8396),
  snow: roadLook(0xb9c0c8, 0xa8927c, "dirt"),
  // A line of ink that is broken.
  old: roadLook(0x4a3220, 0x4a3220, "plain", 0x7a5c3c, 0x4a3220, 0.16),
};
/** Roads that are not added yet: one that will be, and one that will not. */
const DRAFT = { taken: new THREE.Color(0x9be35a), left: new THREE.Color(0x6d7480) };
const [PAST, NOW, MEASURED] = [[0xe9d3b4, 0xa8483c], [0xfff3df, 0xe8322a], [0x0f2a3d, 0x45e0ff]].map((colors) => colors.map((c) => new THREE.Color(c)));

/** So many corners of triangles has a strip along a piece, and all strips of it together. */
const [STRIP, PIECE] = [6, 6 * (ACROSS.length - 1)];

/** How bands lie over each other where they meet. */
type Layer = { lift: number; before: number; /** It lies on the sea, which is at 0, and not on its ground. */ afloat?: boolean };
/** `colors` are those of the edges and of the top. */
type Band = { line: Place[]; half: number; colors: THREE.Color[]; surface?: Surface; dash?: number };

/** Bands that lie on the ground. */
class Bands {
  protected readonly material: THREE.MeshLambertMaterial;
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
  /** Where each point lies on the map. */
  private spots = new Float32Array(0);
  /** How far along its band each piece of it ends, and which band it is. */
  protected pieces: { band: number; to: number }[] = [];
  /** Where each band begins among its points */
  protected begins: number[] = [];
  /** Whether each point is on a bridge. */
  protected bridges = new Uint8Array(0);

  constructor(
    private readonly ground: (u: number, v: number) => number,
    /** Whether there is a river or a lake. */
    private readonly isFresh: (u: number, v: number) => boolean,
    private readonly layer: Layer,
  ) {
    this.material = new THREE.MeshLambertMaterial({
      vertexColors: true,
      // In front of ground that is drawn with fewer points.
      polygonOffset: true,
      polygonOffsetFactor: -2 * layer.before,
      polygonOffsetUnits: -8 * layer.before,
    });
    earthen(this.material);
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** `wide` and `deep` are the size of the map in the scene. */
  protected lay(bands: Band[], wide: number, deep: number) {
    const spots: number[] = [];
    const [at, up, color, layer, index]: number[][] = [[], [], [], [], []];
    this.pieces = [];
    this.begins = [];
    bands.forEach(({ line, half, colors: [edge, top], surface = "dirt", dash }, band) => {
      const points = close(line.map(([u, v]) => [(u - 0.5) * wide, (v - 0.5) * deep]));
      let long = 0;
      this.begins.push(at.length / 3 / ACROSS.length);
      points.forEach(([x, z], i) => {
        const [before, after] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
        const [dx, dz] = [after[0] - before[0], after[1] - before[1]];
        const step = Math.hypot(dx, dz) || 1;
        const first = at.length / 3;
        ACROSS.forEach((side, n) => {
          const [px, pz] = [x - (dz / step) * side * half, z + (dx / step) * side * half];
          at.push(px, 0, pz);
          up.push(0, 1, 0);
          spots.push(px / wide + 0.5, pz / deep + 0.5);
          const { r, g, b } = n === 0 || n === ACROSS.length - 1 ? edge : top;
          color.push(r, g, b);
          layer.push(layerOf(surface));
        });
        if (!i) return;
        // Between two dashes there is nothing.
        const gap = dash && (long / dash) % 1 > 0.62;
        long += Math.hypot(x - before[0], z - before[1]);
        if (gap) return;
        for (let n = 0; n < ACROSS.length - 1; n++) {
          const [a, b] = [first - ACROSS.length + n, first + n];
          index.push(a, a + 1, b, a + 1, b + 1, b);
        }
        this.pieces.push({ band, to: long });
      });
    });
    this.spots = new Float32Array(spots);
    this.mesh.geometry.dispose();
    const geometry = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries({ position: at, normal: up, color })) {
      geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(values), 3));
    }
    geometry.setAttribute("layer", new THREE.BufferAttribute(new Float32Array(layer), 1));
    geometry.setIndex(index);
    this.mesh.geometry = geometry;
    this.mesh.visible = index.length > 0;
    this.settle();
  }

  /** After the ground changed. */
  settle() {
    if (!this.mesh.visible) return;
    const at = this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < at.count; i++) {
      const ground = this.ground(this.spots[2 * i], this.spots[2 * i + 1]);
      at.setY(i, (this.layer.afloat ? Math.max(0, ground) : ground) + this.layer.lift);
    }
    this.bridge(at);
    at.needsUpdate = true;
  }

  /** Over a river it goes from bank to bank. */
  private bridge(at: THREE.BufferAttribute) {
    const count = at.count / ACROSS.length;
    this.bridges = new Uint8Array(count);
    const isWet = (point: number) => {
      const first = point * ACROSS.length;
      const [a, b] = [first, first + ACROSS.length - 1];
      return this.isFresh((this.spots[2 * a] + this.spots[2 * b]) / 2, (this.spots[2 * a + 1] + this.spots[2 * b + 1]) / 2);
    };
    const heightOf = (point: number) => Math.max(...ACROSS.map((_, n) => at.getY(point * ACROSS.length + n)));
    this.begins.forEach((begin, band) => {
      const end = this.begins[band + 1] ?? count;
      for (let i = begin; i < end; i++) {
        if (!isWet(i)) continue;
        let last = i;
        while (last + 1 < end && isWet(last + 1)) last++;
        // It begins a little before the water. One that ends in it is none.
        const [from, to] = [i - 3, last + 3];
        i = last;
        if (from < begin || to >= end) continue;
        const [one, other] = [from * ACROSS.length, to * ACROSS.length];
        const long = Math.hypot(at.getX(one) - at.getX(other), at.getZ(one) - at.getZ(other));
        if (long > BRIDGE) continue;
        const [a, b] = [heightOf(from), heightOf(to)];
        for (let n = from; n <= to; n++) {
          const part = (n - from) / (to - from);
          const y = a + (b - a) * part + ARCH * long * 4 * part * (1 - part);
          this.bridges[n] = 1;
          for (let k = 0; k < ACROSS.length; k++) at.setY(n * ACROSS.length + k, Math.max(y, at.getY(n * ACROSS.length + k)));
        }
      }
    });
  }

  close() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

export class RoadBands extends Bands {
  private paths: Path[] = [];
  private style: Styles["roads"] = "realistic";
  /** The colors without bridges. */
  private plain: Float32Array | undefined;
  /** The middle of the roads, over all edges, so that nothing crosses a road where others meet it. */
  private readonly over: THREE.MeshLambertMaterial;

  constructor(ground: (u: number, v: number) => number, isFresh: (u: number, v: number) => boolean) {
    super(ground, isFresh, { lift: 0.007, before: 1, afloat: true });
    this.over = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 });
    earthen(this.over);
    this.mesh.material = [this.material, this.over];
  }

  /** It is seen when they are shown again. */
  wear(style: Styles["roads"]) {
    this.style = style;
  }

  private lookOf({ style = this.style }: Path) {
    return LOOKS[style];
  }

  show(paths: Path[], marked: string | undefined, wide: number, deep: number) {
    this.paths = paths;
    this.plain = undefined;
    const bands = paths.map((path): Band => {
      const { id, line, draft } = path;
      const { edge, top, surface, dash } = this.lookOf(path);
      return { line, half: HALF, colors: [edge, id === marked ? MARKED : draft ? DRAFT[draft] : top], surface, dash: draft === "left" ? DASH : dash };
    });
    this.lay(bands, wide, deep);
    this.sort();
  }

  /** The edges of all roads first, then what is between them. */
  private sort() {
    const { geometry } = this.mesh;
    const all = Array.from(geometry.getIndex()!.array);
    const isEdge = (i: number) => i % PIECE < STRIP || i % PIECE >= PIECE - STRIP;
    const edges = all.filter((_, i) => isEdge(i));
    geometry.setIndex([...edges, ...all.filter((_, i) => !isEdge(i))]);
    geometry.addGroup(0, edges.length, 0);
    geometry.addGroup(edges.length, all.length - edges.length, 1);
  }

  close() {
    super.close();
    this.over.dispose();
  }

  /** A bridge is made of stone. */
  settle() {
    super.settle();
    if (!this.mesh.visible) return;
    const color = this.mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
    this.plain ??= Float32Array.from(color.array);
    color.array.set(this.plain);
    let path = 0;
    this.bridges.forEach((is, point) => {
      while (point >= this.begins[path + 1]) path++;
      if (!is) return;
      const { parapet, stone } = this.lookOf(this.paths[path]);
      ACROSS.forEach((_, n) => {
        const { r, g, b } = n === 0 || n === ACROSS.length - 1 ? parapet : stone;
        color.setXYZ(point * ACROSS.length + n, r, g, b);
      });
    });
    color.needsUpdate = true;
  }

  /** The road at a place, or not farther from it than `within`, a part of the scene. */
  near({ u, v }: { u: number; v: number }, within: number, wide: number, deep: number) {
    let found: { id: string; away: number } | undefined;
    for (const { id, line } of this.paths) {
      const { away } = nearest(line.map(([a, b]): Place => [a * wide, b * deep]), [u * wide, v * deep]);
      if (away < Math.max(HALF, within) && away < (found?.away ?? Infinity)) found = { id, away };
    }
    return found?.id;
  }
}

/** The party's way, over the roads. */
export class WayBands extends Bands {
  /** What stands before it is seen faintly through mountains and trees. */
  readonly hidden: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

  constructor(ground: (u: number, v: number) => number, isFresh: (u: number, v: number) => boolean) {
    super(ground, isFresh, { lift: 0.012, before: 3 });
    this.mesh.receiveShadow = false;
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false });
    this.hidden = new THREE.Mesh(this.mesh.geometry, material);
    this.hidden.frustumCulled = false;
    this.hidden.visible = false;
  }

  /** A way that is measured. It is no dashed line. */
  showMeasured(line: Place[], wide: number, deep: number) {
    this.lay(line.length ? [{ line, half: WAY, colors: MEASURED }] : [], wide, deep);
    this.shown();
  }

  private shown() {
    this.hidden.geometry = this.mesh.geometry;
    this.hidden.visible = this.mesh.visible;
  }

  /** The last one is the one that is looked at. */
  show(past: Place[][], now: Place[], wide: number, deep: number) {
    const bands: Band[] = past.map((line) => ({ line, half: WAY * 0.8, colors: PAST, dash: DASH }));
    this.lay([...bands, { line: now, half: WAY, colors: NOW, dash: DASH }], wide, deep);
    this.shown();
  }

  /** Leaves away what comes after this part of the last one. */
  travel(part: number, bands: number) {
    const last = this.pieces.filter((p) => p.band === bands);
    const before = this.pieces.length - last.length;
    const long = last.at(-1)?.to ?? 0;
    const walked = part < 1 ? last.filter((p) => p.to <= long * part).length : last.length;
    this.mesh.geometry.setDrawRange(0, (before + walked) * PIECE);
  }

  close() {
    super.close();
    this.hidden.material.dispose();
  }
}

/** The same line with points close to each other. */
function close(line: Place[]): Place[] {
  const points = line.slice(0, 1);
  for (let i = 1; i < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
    const parts = Math.ceil(Math.hypot(bx - ax, by - ay) / STEP);
    for (let n = 1; n <= parts; n++) points.push([ax + ((bx - ax) * n) / parts, ay + ((by - ay) * n) / parts]);
  }
  return points;
}
