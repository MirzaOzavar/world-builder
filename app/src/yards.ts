// The trodden or paved ground around the buildings of a map in 3D. It lies on the ground
// and fades into it.
import * as THREE from "three";
import type { Yard } from "./models";
import type { Styles } from "./styles";
import { layerOf } from "./surface-names";
import { earthen } from "./terrain";

const [RINGS, ROUND] = [9, 36];
const LIFT = 0.004;

/** In which color a style dips them, and how much. */
const DIPS: Partial<Record<Styles["buildings"], [number, number]>> = { cartoon: [0xf0d398, 0.5], snow: [0xe6edf4, 0.6], old: [0xc7ad78, 0.85] };

/** `radius` is that of the yard on this map. Without a `style` it looks like the others. */
type Place = { yard: Yard; radius: number; spot: { u: number; v: number }; style?: Styles["buildings"] };

export class Yards {
  private readonly material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
  });
  readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
  private yards: Place[] = [];
  private style: Styles["buildings"] = "realistic";
  /** The triangles of all yards, one after the other. */
  private all: number[] = [];

  /** `size` is the one of the map in the scene. */
  constructor(
    private readonly ground: (u: number, v: number) => number,
    private readonly size: () => { wide: number; deep: number },
  ) {
    earthen(this.material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    // Roads and buildings come over it.
    this.mesh.renderOrder = -1;
  }

  show(yards: Place[]) {
    this.yards = yards;
    const count = yards.length * (RINGS * ROUND + 1);
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [["position", 3], ["normal", 3], ["color", 4], ["layer", 1]] as const) {
      geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size));
    }
    const index: number[] = [];
    yards.forEach((_, n) => {
      const first = n * (RINGS * ROUND + 1);
      for (let k = 0; k < ROUND; k++) {
        const next = (k + 1) % ROUND;
        index.push(first, first + 1 + next, first + 1 + k);
        for (let r = 0; r < RINGS - 1; r++) {
          const [a, b] = [first + 1 + r * ROUND, first + 1 + (r + 1) * ROUND];
          index.push(a + k, a + next, b + k, a + next, b + next, b + k);
        }
      }
    });
    this.all = index;
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
  }

  /** Which of them are shown. */
  choose(shown: (n: number) => boolean) {
    const each = this.all.length / (this.yards.length || 1);
    const index = this.yards.flatMap((_, n) => (shown(n) ? this.all.slice(n * each, (n + 1) * each) : []));
    this.mesh.geometry.setIndex(index);
    this.mesh.visible = index.length > 0;
  }

  /** It is seen after `settle`. */
  wear(style: Styles["buildings"]) {
    this.style = style;
  }

  /** After the ground changed, or a building moved. */
  settle() {
    if (!this.yards.length) return;
    const { wide, deep } = this.size();
    const { position, normal, color: dyed, layer } = this.mesh.geometry.attributes as Record<string, THREE.BufferAttribute>;
    const of = new THREE.Color();
    let i = 0;
    this.yards.forEach(({ yard, radius, spot, style = this.style }, n) => {
      of.set(yard.color);
      const [color, much] = DIPS[style] ?? [0, 0];
      if (much) of.lerp(new THREE.Color(color), much);
      const at = (x: number, z: number) => this.ground(spot.u + x / wide, spot.v + z / deep);
      const point = (x: number, z: number, seen: number) => {
        const y = at(x, z);
        // Not in the water, and not over the edge of the map.
        const [u, v] = [spot.u + x / wide, spot.v + z / deep];
        const dry = Math.min(1, Math.max(0, (y - 0.002) / 0.012)) * Number(u > 0 && u < 1 && v > 0 && v < 1);
        position.setXYZ(i, (u - 0.5) * wide, y + LIFT, (v - 0.5) * deep);
        const [a, b] = [(at(x - 0.02, z) - at(x + 0.02, z)) / 0.04, (at(x, z - 0.02) - at(x, z + 0.02)) / 0.04];
        const long = Math.hypot(a, 1, b);
        normal.setXYZ(i, a / long, 1 / long, b / long);
        dyed.setXYZW(i, of.r, of.g, of.b, seen * dry);
        layer.setX(i++, layerOf(yard.surface));
      };
      point(0, 0, 0.95);
      for (let r = 1; r <= RINGS; r++) {
        for (let k = 0; k < ROUND; k++) {
          const angle = (k / ROUND) * 2 * Math.PI;
          const uneven = 1 + 0.07 * Math.sin(angle * 3 + n) + 0.05 * Math.sin(angle * 7 + n * 2);
          const part = r / RINGS;
          const far = part * radius * uneven;
          point(Math.cos(angle) * far, Math.sin(angle) * far, 0.95 * (1 - Math.max(0, (part - 0.68) / 0.32) ** 1.3));
        }
      }
    });
    for (const attribute of [position, normal, dyed, layer]) attribute.needsUpdate = true;
  }

  close() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
