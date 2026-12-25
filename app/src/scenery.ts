// What stands on a map in 3D: buildings at its pins, and forests.
import * as THREE from "three";
import { CELL, cellsOf, type Relief } from "./heights";
import type { Building } from "./buildings";
import { building, grove } from "./models";

/** Seconds, for all that moves. */
export type Clock = { value: number };
export type Spot = { u: number; v: number };

const GROVES = 3;
/** How far to both sides the slope under a group of trees is measured. */
const NEAR = 0.006;
const UP = new THREE.Vector3(0, 1, 0);

/** The same number for the same cell every time, from 0 to 1. */
const chance = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

type Copy = { spot: Spot; turn: number; size: number; hidden?: boolean };

export class Scenery {
  readonly group = new THREE.Group();
  private readonly material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly leaves = this.material.clone();
  /** Each shape is made once and then only copied. */
  private readonly shapes = new Map<Building | number, THREE.BufferGeometry>();
  private buildings: { mesh: THREE.InstancedMesh; copies: Copy[] }[] = [];
  private groves: { mesh: THREE.InstancedMesh; copies: Copy[] }[] = [];

  constructor(
    clock: Clock,
    private readonly ground: (u: number, v: number, to: THREE.Vector3) => THREE.Vector3,
  ) {
    // Trees bend a little in the wind, more at the top.
    this.leaves.onBeforeCompile = (shader) => {
      shader.uniforms.time = clock;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float time;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float high = max(position.y - 0.02, 0.0);
          vec3 place = instanceMatrix[3].xyz;
          transformed.x += high * high * 0.9 * sin(time * 1.7 + place.x * 4.0 + position.x * 22.0);
          transformed.z += high * high * 0.6 * sin(time * 1.3 + place.z * 5.0 + position.z * 19.0);`,
        );
    };
  }

  /** `limit` is how many groups of trees this computer draws. None stand in the cells
   * that are `cleared`. */
  plant(relief: Relief, limit: number, cleared: Set<number>) {
    const { across } = cellsOf(relief);
    let cells: number[] = [];
    relief.forest.forEach((has, i) => has && !cleared.has(i) && cells.push(i));
    // Fewer trees are thinned out everywhere, instead of leaving a part empty.
    if (cells.length > limit) cells = cells.sort((a, b) => chance(a) - chance(b)).slice(0, limit);
    const copies = cells.map((cell) => {
      // Not in rows, but never far from its cell.
      const beside = (n: number) => 0.5 + (chance(cell + n) - 0.5) * 0.7;
      const u = Math.min(1, ((cell % across) + beside(0.3)) * (CELL / (relief.width - 1)));
      const v = Math.min(1, (Math.floor(cell / across) + beside(0.7)) * (CELL / (relief.height - 1)));
      return { spot: { u, v }, turn: chance(cell) * 6, size: 0.85 + chance(cell + 0.5) * 0.35 };
    });
    this.free(this.groves);
    this.groves = Array.from({ length: GROVES }, (_, kind) =>
      this.add(kind, () => grove(kind), this.leaves, copies.filter((_, i) => i % GROVES === kind)),
    );
    this.settle();
  }

  /** The spots are looked at again after each change, so a pin can be dragged. */
  build(spots: { spot: Spot; kind: Building }[]) {
    this.free(this.buildings);
    this.buildings = [...new Set(spots.map((s) => s.kind))].map((kind) => {
      const copies = spots.filter((s) => s.kind === kind).map(({ spot }) => ({ spot, turn: 0.4, size: 1 }));
      return this.add(kind, () => building(kind), this.material, copies);
    });
    this.settle();
  }

  /** Puts everything on the ground, after that or a pin moved. */
  settle() {
    for (const { mesh, copies } of this.buildings) this.place(mesh, copies);
    this.clear();
    for (const { mesh, copies } of this.groves) this.place(mesh, copies, true);
  }

  /** No tree grows in a building. */
  private clear() {
    const places = this.buildings.flatMap((b) => b.copies.map(({ spot }) => this.ground(spot.u, spot.v, new THREE.Vector3())));
    const where = new THREE.Vector3();
    for (const { copies } of this.groves) {
      for (const copy of copies) {
        this.ground(copy.spot.u, copy.spot.v, where);
        copy.hidden = places.some((p) => (p.x - where.x) ** 2 + (p.z - where.z) ** 2 < 0.09);
      }
    }
  }

  get count() {
    const sum = (all: { copies: Copy[] }[]) => all.reduce((n, { copies }) => n + copies.length, 0);
    return { groves: sum(this.groves), buildings: sum(this.buildings) };
  }

  /** With `slope` each tree of a group stands on the ground, still upright. */
  private place(mesh: THREE.InstancedMesh, copies: Copy[], slope = false) {
    const [west, east, slant] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];
    const rise = (u: number, v: number, du: number, dv: number) => {
      this.ground(Math.max(0, u - du), Math.max(0, v - dv), west);
      this.ground(Math.min(1, u + du), Math.min(1, v + dv), east);
      return (east.y - west.y) / (du ? east.x - west.x : east.z - west.z);
    };
    const [where, how, large, matrix] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Matrix4()];
    mesh.count = 0;
    for (const { spot, turn, size, hidden } of copies) {
      if (hidden) continue;
      this.ground(spot.u, spot.v, where);
      matrix.compose(where, how.setFromAxisAngle(UP, turn), large.setScalar(size));
      if (slope) {
        const [x, z] = [rise(spot.u, spot.v, NEAR, 0), rise(spot.u, spot.v, 0, NEAR)];
        slant.set(1, 0, 0, 0, x, 1, z, -x * where.x - z * where.z, 0, 0, 1, 0, 0, 0, 0, 1);
        matrix.premultiply(slant);
      }
      mesh.setMatrixAt(mesh.count++, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  private add(name: Building | number, make: () => THREE.BufferGeometry, material: THREE.Material, copies: Copy[]) {
    if (!this.shapes.has(name)) this.shapes.set(name, make());
    const mesh = new THREE.InstancedMesh(this.shapes.get(name), material, copies.length);
    mesh.castShadow = mesh.receiveShadow = true;
    // They are all over the map.
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return { mesh, copies };
  }

  private free(meshes: { mesh: THREE.InstancedMesh }[]) {
    for (const { mesh } of meshes) {
      this.group.remove(mesh);
      mesh.dispose();
    }
  }

  close() {
    this.free([...this.buildings, ...this.groves]);
    for (const shape of this.shapes.values()) shape.dispose();
    this.material.dispose();
    this.leaves.dispose();
  }
}
