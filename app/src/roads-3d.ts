// Roads and the party's way on a map in 3D: bands that lie on the ground.
import * as THREE from "three";
import { nearest, type Place } from "./lines";
import { earthen } from "./terrain";

export type Path = { id: string; line: Place[] };

/** Half the width of a road, in the units of the scene. */
const HALF = 0.032;
/** The same of the party's way, and how long a dash of it is together with the gap. */
const [WAY, DASH] = [0.05, 0.26];
/** So close together it follows the ground. */
const STEP = 0.025;
/** Across a road: where, and which part of it is the darker edge. */
const ACROSS = [-1, -0.68, 0.68, 1];
const [EDGE, TOP, MARKED] = [0x3a2614, 0xa07a55, 0xffe9b0].map((c) => new THREE.Color(c));
const [PAST, NOW, MEASURED] = [[0xe9d3b4, 0xa8483c], [0xfff3df, 0xe8322a], [0x0f2a3d, 0x45e0ff]].map((colors) => colors.map((c) => new THREE.Color(c)));

/** How bands lie over each other where they meet. */
type Layer = { lift: number; before: number };
/** `colors` are those of the edges and of the top. */
type Band = { line: Place[]; half: number; colors: THREE.Color[]; dash?: number };

/** Bands that lie on the ground. */
class Bands {
  protected readonly material: THREE.MeshLambertMaterial;
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  /** Where each point lies on the map. */
  private spots = new Float32Array(0);
  /** How far along its band each piece of it ends, and which band it is. */
  protected pieces: { band: number; to: number }[] = [];

  constructor(
    private readonly ground: (u: number, v: number) => number,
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
    const [at, up, color, index]: number[][] = [[], [], [], []];
    this.pieces = [];
    bands.forEach(({ line, half, colors: [edge, top], dash }, band) => {
      const points = close(line.map(([u, v]) => [(u - 0.5) * wide, (v - 0.5) * deep]));
      let long = 0;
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
    geometry.setIndex(index);
    this.mesh.geometry = geometry;
    this.mesh.visible = index.length > 0;
    this.settle();
  }

  /** After the ground changed. */
  settle() {
    if (!this.mesh.visible) return;
    const at = this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < at.count; i++) at.setY(i, this.ground(this.spots[2 * i], this.spots[2 * i + 1]) + this.layer.lift);
    at.needsUpdate = true;
  }

  close() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

export class RoadBands extends Bands {
  private paths: Path[] = [];

  constructor(ground: (u: number, v: number) => number) {
    super(ground, { lift: 0.007, before: 1 });
  }

  show(paths: Path[], marked: string | undefined, wide: number, deep: number) {
    this.paths = paths;
    this.lay(paths.map(({ id, line }) => ({ line, half: HALF, colors: [EDGE, id === marked ? MARKED : TOP] })), wide, deep);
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

  constructor(ground: (u: number, v: number) => number) {
    super(ground, { lift: 0.012, before: 3 });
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
    // Two triangles for each strip of a piece.
    this.mesh.geometry.setDrawRange(0, (before + walked) * (ACROSS.length - 1) * 6);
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
