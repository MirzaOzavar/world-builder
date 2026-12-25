// Roads on a map in 3D: bands that lie on the ground.
import * as THREE from "three";
import { nearest, type Place } from "./lines";

export type Path = { id: string; line: Place[] };

/** Half the width of a road, in the units of the scene. */
const HALF = 0.032;
/** Above the ground, so that it is not lost in it. */
const LIFT = 0.007;
/** So close together it follows the ground. */
const STEP = 0.025;
/** Across a road: where, and which part of it is the darker edge. */
const ACROSS = [-1, -0.68, 0.68, 1];
const [EDGE, TOP, MARKED] = [0x3a2614, 0xa07a55, 0xffe9b0].map((c) => new THREE.Color(c));

export class RoadBands {
  private readonly material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    // In front of ground that is drawn with fewer points.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
  readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
  /** Where each point lies on the map. */
  private spots = new Float32Array(0);
  private paths: Path[] = [];

  constructor(private readonly ground: (u: number, v: number) => number) {
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** `wide` and `deep` are the size of the map in the scene. */
  show(paths: Path[], marked: string | undefined, wide: number, deep: number) {
    this.paths = paths;
    const spots: number[] = [];
    const [at, up, color, index]: number[][] = [[], [], [], []];
    for (const { id, line } of paths) {
      const top = id === marked ? MARKED : TOP;
      const points = close(line.map(([u, v]) => [(u - 0.5) * wide, (v - 0.5) * deep]));
      points.forEach(([x, z], i) => {
        const [before, after] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
        const [dx, dz] = [after[0] - before[0], after[1] - before[1]];
        const long = Math.hypot(dx, dz) || 1;
        const first = at.length / 3;
        ACROSS.forEach((side, n) => {
          const [px, pz] = [x - (dz / long) * side * HALF, z + (dx / long) * side * HALF];
          at.push(px, 0, pz);
          up.push(0, 1, 0);
          spots.push(px / wide + 0.5, pz / deep + 0.5);
          const { r, g, b } = n === 0 || n === ACROSS.length - 1 ? EDGE : top;
          color.push(r, g, b);
        });
        if (!i) return;
        for (let n = 0; n < ACROSS.length - 1; n++) {
          const [a, b] = [first - ACROSS.length + n, first + n];
          index.push(a, a + 1, b, a + 1, b + 1, b);
        }
      });
    }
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
    for (let i = 0; i < at.count; i++) at.setY(i, this.ground(this.spots[2 * i], this.spots[2 * i + 1]) + LIFT);
    at.needsUpdate = true;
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

  close() {
    this.mesh.geometry.dispose();
    this.material.dispose();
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
