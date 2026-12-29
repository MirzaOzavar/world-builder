// The second look of the water of a map in 3D, like in a cartoon: clear colors, a net of
// light, and white waves that run toward the coast.
import * as THREE from "three";
import { blurred, distances } from "./grids";
import type { Relief } from "./heights";

/** A color for a shader. */
export const hex = (color: number) => `vec3(${new THREE.Color(color).toArray().map((n) => n.toFixed(4)).join(", ")})`;

/** So many points of the heights from a coast its waves begin. */
const REACH = 40;
/** The same for the land behind it, which makes the line of the coast smooth. */
const INLAND = 8;
/** So far a point also changes others when the distances are softened, and by `BREADTH`. */
const SOFT = 8;
/** So many points away the breadth of the water still matters for the foam. */
const BREADTH = 5;

/** How broad the water around each point is, by the farthest from the coast that can be
 * reached through water in a few steps. The land at the coast has it too, because the
 * graphics card mixes neighbors. */
function breadths(out: Float32Array, w: number, h: number): Float32Array {
  let [from, to]: Float32Array[] = [out, new Float32Array(out.length)];
  for (let step = 0; step < BREADTH + 2; step++) {
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        let most = from[i];
        // The last two go onto the land.
        if (most || step >= BREADTH) {
          if (x && from[i - 1] > most) most = from[i - 1];
          if (x < w - 1 && from[i + 1] > most) most = from[i + 1];
          if (y && from[i - w] > most) most = from[i - w];
          if (y < h - 1 && from[i + w] > most) most = from[i + w];
        }
        to[i] = most;
      }
    }
    [from, to] = [to, from === out ? new Float32Array(out.length) : from];
  }
  return from;
}
/** Points along each side of the square with the net. */
const SIDE = 256;
const CELLS = 7;

/** The same number for the same cell every time, from 0 to 1. */
const chance = (x: number, y: number, n: number) => {
  const h = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
  return h - Math.floor(h);
};

/** A square that fits to itself on all sides. Red: how far it is to the border between two
 * cells, which makes the net. Green: soft patches. As a texture it costs the graphics card
 * next to nothing, and its smaller copies keep it calm from far away. */
function pattern() {
  const data = new Uint8Array(SIDE * SIDE * 4);
  const around = (n: number, all: number) => ((n % all) + all) % all;
  const soft = (x: number, y: number, cells: number) => {
    const [cx, cy] = [Math.floor(x * cells), Math.floor(y * cells)];
    const [a, b] = [x * cells - cx, y * cells - cy].map((t) => t * t * (3 - 2 * t));
    const at = (i: number, j: number) => chance(around(cx + i, cells), around(cy + j, cells), cells);
    return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
  };
  for (let y = 0, o = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++, o += 4) {
      const [u, v] = [(x / SIDE) * CELLS, (y / SIDE) * CELLS];
      const [cx, cy] = [Math.floor(u), Math.floor(v)];
      let [first, second] = [9, 9];
      for (let j = cy - 1; j <= cy + 1; j++) {
        for (let i = cx - 1; i <= cx + 1; i++) {
          const [n, m] = [around(i, CELLS), around(j, CELLS)];
          const far = Math.hypot(i + 0.12 + 0.76 * chance(n, m, 1) - u, j + 0.12 + 0.76 * chance(n, m, 2) - v);
          if (far < first) [first, second] = [far, first];
          else if (far < second) second = far;
        }
      }
      data[o] = Math.min(255, (second - first) * 255);
      data[o + 1] = 255 * (0.65 * soft(x / SIDE, y / SIDE, 5) + 0.35 * soft(x / SIDE, y / SIDE, 13));
      data[o + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, SIDE, SIDE);
  Object.assign(texture, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
    anisotropy: 4,
    needsUpdate: true,
  });
  return texture;
}

/** What all looks but the realistic one need to know of one map. Nothing is made before it is used. */
export class Shore {
  readonly uniforms = {
    /** How far it is to the coast, whether the water is a lake or a river, and how broad it is. */
    shore: { value: null as THREE.DataTexture | null },
    cells: { value: null as THREE.Texture | null },
    /** The length of `REACH` in the scene. */
    reach: { value: 1 },
  };
  /** What is water, to know when that changes. */
  private wet = new Uint8Array(0);
  /** The size of the grid that `shore` was made for. */
  private made = "";

  /** Looks where the coast is now. `size` is the length between two points. */
  update({ width, height, heights, lakes }: Pick<Relief, "width" | "height" | "heights" | "lakes">, size: number) {
    const { uniforms } = this;
    uniforms.cells.value ??= pattern();
    uniforms.reach.value = REACH * size;
    if (this.made !== `${width} ${height}`) {
      this.made = `${width} ${height}`;
      // No kind of water, so that all of it is new.
      this.wet = new Uint8Array(width * height).fill(9);
      uniforms.shore.value?.dispose();
      const texture = new THREE.DataTexture(new Uint8Array(width * height * 4), width, height);
      Object.assign(texture, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
      uniforms.shore.value = texture;
    }
    const { wet } = this;
    let [left, top, right, bottom] = [width, height, -1, -1];
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const now = lakes[i] ? 2 : heights[i] < 0 ? 1 : 0;
        if (wet[i] === now) continue;
        wet[i] = now;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        bottom = y;
      }
    }
    if (right < 0) return;
    // Only what is near a change can have another distance, so a brush does not wait for the whole map.
    const around = (by: number) => [Math.max(0, left - by), Math.max(0, top - by), Math.min(width, right + 1 + by), Math.min(height, bottom + 1 + by)];
    const [x0, y0, x1, y1] = around(REACH + SOFT);
    // Each of these can have its nearest coast as far away again.
    const [u0, v0, u1, v1] = around(2 * (REACH + SOFT));
    const [w, h] = [u1 - u0, v1 - v0];
    const near = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) near.set(wet.subarray((v0 + y) * width + u0, (v0 + y) * width + u1), y * w);
    const [out, into] = [distances((i) => !near[i], w, h), distances((i) => !!near[i], w, h)];
    // The coast itself lies in the middle between a point of land and one of water.
    // Softened, waves have no corners.
    const far = blurred(out.map((d, i) => Math.max(-INLAND, Math.min(REACH, near[i] ? d - 0.5 : 0.5 - into[i]))), w, h, 1.2);
    // Softened, a narrow inlet would be land.
    for (let i = 0; i < far.length; i++) if (near[i]) far[i] = Math.max(0.3, far[i]);
    const broad = breadths(far.map((d, i) => (near[i] ? d : 0)), w, h);
    const texture = uniforms.shore.value!;
    const data = texture.image.data as Uint8Array;
    for (let y = y0; y < y1; y++) {
      for (let x = x0, i = y * width + x0; x < x1; x++, i++) {
        const n = (y - v0) * w + x - u0;
        data[i * 4] = ((far[n] + INLAND) / (REACH + INLAND)) * 255;
        data[i * 4 + 1] = wet[i] === 2 ? 255 : 0;
        data[i * 4 + 2] = Math.min(1, broad[n] / REACH) * 255;
      }
    }
    texture.needsUpdate = true;
  }

  close() {
    for (const { value } of [this.uniforms.shore, this.uniforms.cells]) value?.dispose();
  }
}

/** Among the functions of the shader. */
export const COAST_CODE = /* glsl */ `
  uniform sampler2D shore, cells;
  uniform float reach;
  /** From 0 to 1: thin lines of light that drift and melt into each other. */
  float net(vec2 at) {
    vec2 bent = at + 0.05 * vec2(sin(at.y * 3.1 + time * 0.7), sin(at.x * 2.7 - time * 0.6));
    float one = texture2D(cells, bent * 0.6 + time * vec2(0.006, 0.004)).r;
    float two = texture2D(cells, mat2(0.8, 0.6, -0.6, 0.8) * bent * 0.41 - time * vec2(0.005, 0.007)).r;
    return max(smoothstep(0.15, 0.03, one), 0.5 * smoothstep(0.13, 0.02, two));
  }`;

/** For all looks that know where the coast is. `off` is how far it is. */
export const COAST = /* glsl */ `
  vec3 coast = texture2D(shore, vec2(vMapUv.x, 1.0 - vMapUv.y)).rgb;
  // How far the coast is, in the units of the scene.
  float off = (coast.r * ${(REACH + INLAND).toFixed(1)} - ${INLAND.toFixed(1)}) / ${REACH.toFixed(1)} * reach;
  float edge = max(fwidth(off), 0.002);
  wet = smoothstep(-edge, edge, off);
  float lake = smoothstep(0.3, 0.7, coast.g);
  // Names and signs that are drawn on the sea of a picture can still be read.
  vec3 names = vec3(0.0);
  if (bare < 0.5) names = texture2D(map, vMapUv).rgb - texture2D(map, vMapUv, 5.0).rgb;`;

/** Gives the water its color. `spot` comes from water.ts. */
export const CARTOON = /* glsl */ `
  if (wet > 0.0) {
    #ifdef FINE
    // Two that lie askew, so that no squares can be seen.
    vec2 drift = time * vec2(0.004, -0.003);
    float patches = 0.5 * texture2D(cells, mat2(0.87, 0.5, -0.5, 0.87) * spot * 0.11 + drift).g + 0.5 * texture2D(cells, mat2(0.6, -0.8, 0.8, 0.6) * spot * 0.17 - drift).g;
    #else
    float patches = 0.5;
    #endif
    float far = off + (patches - 0.5) * 0.22;
    // Three clear colors with a soft step between them.
    vec3 sea = mix(${hex(0x7ce3dc)}, ${hex(0x3fbfd9)}, smoothstep(0.12, 0.2, far));
    sea = mix(sea, ${hex(0x2b98cc)}, smoothstep(0.42, 0.56, far));
    sea = mix(sea, ${hex(0x5cc8e4)}, lake);
    float white = 0.0;
    float open = 1.0 - lake;
    #ifdef FINE
    // It is strong in shallow water, and comes and goes farther out.
    float light = net(spot) * mix(smoothstep(0.36, 0.62, patches), 1.0, smoothstep(0.55, 0.1, off));
    sea = mix(sea, ${hex(0xd9fbfa)}, light * mix(0.45, 0.22, smoothstep(0.1, 0.6, off)) * mix(1.0, 0.6, lake));
    // Two waves are always on their way in. They break up far out, and are whole at the coast.
    float torn = texture2D(cells, spot * 0.55 + time * vec2(0.008, 0.005)).g;
    float wash = 0.0;
    for (int i = 0; i < 2; i++) {
      float way = fract(time * 0.085 + float(i) * 0.5 + 0.12 * sin(spot.x * 0.9 + spot.y * 0.7));
      float front = (1.0 - way) * 0.5;
      float width = 0.012 + 0.014 * way;
      float line = smoothstep(width + edge, width * 0.5, abs(off - front + (torn - 0.5) * 0.05));
      white = max(white, line * smoothstep(0.62 - 0.45 * way, 0.72 - 0.45 * way, torn) * smoothstep(0.0, 0.25, way) * open);
      wash = max(wash, smoothstep(0.86, 1.0, way) + smoothstep(0.25, 0.0, way));
    }
    float foam = 0.003 + open * (0.021 + 0.03 * min(wash, 1.0) + 0.03 * (torn - 0.5));
    #else
    float foam = 0.003 + 0.025 * open;
    #endif
    // A pond or a narrow bay is not all foam.
    foam = min(foam, 0.4 * coast.b * reach);
    white = max(white, smoothstep(foam + edge, foam - edge, off) * mix(1.0, 0.6, lake));
    sea = mix(sea, ${hex(0xffffff)}, white * 0.92);
    diffuseColor.rgb = mix(diffuseColor.rgb, max(sea + names * (1.0 - white), 0.0), wet);
  }`;
