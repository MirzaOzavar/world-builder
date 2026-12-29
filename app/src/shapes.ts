// The parts that the models of a map in 3D are made of. Each part has a surface, and
// `finish` makes one shape of them, darker where little light gets in.
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { FIRST_LEAF, layerOf, sizeOf, type Surface } from "./surface-names";

export type Part = THREE.BufferGeometry;
export type Place = { x?: number; y?: number; z?: number; turn?: number };
/** What a part is made of. `glow` is light of its own. */
export type Stuff = { surface: Surface; color: THREE.ColorRepresentation; metal?: number; glow?: number };
export type Point = [number, number, number];

export const stuff = (surface: Surface, color: THREE.ColorRepresentation, more: Partial<Stuff> = {}): Stuff => ({ surface, color, ...more });
export const dyed = (of: Stuff, color: THREE.ColorRepresentation): Stuff => ({ ...of, color });

// ---- small things that far away nobody misses --------------------------------------------

let fine = true;
/** Runs `make` without the parts that are only seen from near. */
export function coarsely<T>(make: () => T): T {
  fine = false;
  try {
    return make();
  } finally {
    fine = true;
  }
}
/** Parts that are left away on models that are far away. */
export const near = (make: () => Part[]) => (fine ? make() : []);
const sides = (count: number) => (fine ? count : Math.max(6, Math.ceil(count / 2)));

/** Numbers from 0 to 1 that are the same every time. */
export function dice(seed: number) {
  let last = (seed * 7919 + 13) % 2147483647;
  const next = () => (last = (last * 16807) % 2147483647) / 2147483647;
  next();
  return next;
}

// ---- one part ----------------------------------------------------------------------------

/** Lays the squares of a surface on each triangle: rows are level, and go down a slope. */
function project(at: ArrayLike<number>, uv: Float32Array, size: number) {
  const [a, b, c, n, across, down] = Array.from({ length: 6 }, () => new THREE.Vector3());
  for (let i = 0; i < at.length; i += 9) {
    const corners = [a.fromArray(at, i), b.fromArray(at, i + 3), c.fromArray(at, i + 6)];
    n.subVectors(b, a).cross(down.subVectors(c, a)).normalize();
    if (Math.abs(n.y) > 0.96) {
      across.set(1, 0, 0);
      down.set(0, 0, 1);
    } else {
      across.set(n.z, 0, -n.x).normalize();
      down.crossVectors(across, n);
      if (down.y > 0) down.negate();
    }
    corners.forEach((p, k) => {
      uv[(i / 3 + k) * 2] = p.dot(across) / size;
      uv[(i / 3 + k) * 2 + 1] = p.dot(down) / size;
    });
  }
}

type How = Place & {
  /** Edges flatter than this, in radians, are round. */
  smooth?: number;
  /** The shape has its own places on the surface. */
  own?: boolean;
  /** How much the wind moves it. */
  bend?: (x: number, y: number, z: number) => number;
  /** How much light gets to it, if it is not to be found out. */
  light?: (x: number, y: number, z: number) => number;
  /** The shape has its own normals. */
  shaded?: boolean;
};

export function part(shape: THREE.BufferGeometry, of: Stuff, how: How = {}): Part {
  let flat = shape.index ? shape.toNonIndexed() : shape;
  const count = flat.getAttribute("position").count;
  if (!how.own) {
    const uv = new Float32Array(count * 2);
    project(flat.getAttribute("position").array, uv, sizeOf(of.surface));
    flat.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  }
  // It takes corners for the same that are closer than a hundredth.
  if (how.smooth) flat = toCreasedNormals(flat.scale(1000, 1000, 1000), how.smooth).scale(0.001, 0.001, 0.001);
  else if (!how.shaded) flat.computeVertexNormals();
  const { r, g, b } = new THREE.Color(of.color);
  const at = flat.getAttribute("position");
  const [tint, kind] = [new Float32Array(count * 4), new Float32Array(count * 4)];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    // Below zero means that it is still to be found out.
    tint.set([r, g, b, how.light ? how.light(x, y, z) : -1], i * 4);
    kind.set([layerOf(of.surface) / 255, of.metal ?? 0, of.glow ?? 0, how.bend ? Math.min(1, how.bend(x, y, z)) : 0], i * 4);
  }
  flat.setAttribute("tint", new THREE.BufferAttribute(tint, 4));
  flat.setAttribute("kind", new THREE.BufferAttribute(kind, 4));
  for (const name of Object.keys(flat.attributes)) if (!["position", "normal", "uv", "tint", "kind"].includes(name)) flat.deleteAttribute(name);
  return put([flat], how)[0];
}

/** Turns parts and moves them, all together. */
export function put(parts: Part[], { x = 0, y = 0, z = 0, turn = 0, size = 1 }: Place & { size?: number }): Part[] {
  const matrix = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(size, size, size)).setPosition(x, y, z);
  for (const p of parts) p.applyMatrix4(matrix);
  return parts;
}

// ---- shapes ------------------------------------------------------------------------------

export const box = (x: number, y: number, z: number, of: Stuff, how?: How) => part(new THREE.BoxGeometry(x, y, z), of, how);
/** A box that stands on the height `y`, and goes a little below it. */
export const block = (x: number, y: number, z: number, of: Stuff, how: How = {}, below = 0) =>
  box(x, y + below, z, of, { ...how, y: (how.y ?? 0) + (y - below) / 2 });

/** A round shape: distances from the middle and heights, from the bottom to the top. */
export function turned(profile: [number, number][], of: Stuff, how: How & { count?: number; from?: number; angle?: number; sharp?: boolean } = {}) {
  const { count = 16, from = 0, angle = 2 * Math.PI } = how;
  const n = how.sharp ? count : sides(count);
  const shape = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-5), y)), n, from, angle);
  const size = sizeOf(of.surface);
  const widest = Math.max(...profile.map(([r]) => r));
  const times = Math.max(1, Math.round((widest * angle) / size));
  let long = 0;
  const down = profile.map(([r, y], i) => (long += i ? Math.hypot(r - profile[i - 1][0], y - profile[i - 1][1]) : 0));
  const uv = shape.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i <= n; i++) for (let k = 0; k < profile.length; k++) uv.setXY(i * profile.length + k, (i / n) * times, (long - down[k]) / size);
  return part(shape, of, { smooth: how.sharp ? undefined : 0.75, own: true, ...how });
}
export const post = (radius: number, height: number, of: Stuff, how: How = {}, count = 10) =>
  turned([[radius * 1.06, -0.03], [radius, height], [0, height]], of, { count, ...how });
export const ball = (radius: number, of: Stuff, how: How = {}, detail = 3) => part(new THREE.IcosahedronGeometry(radius, fine ? detail : 1), of, { smooth: 1, ...how });
/** The upper half of a ball, with height `tall`. */
export const cupola = (radius: number, tall: number, of: Stuff, how: How = {}, count = 20) =>
  turned(Array.from({ length: 9 }, (_, i): [number, number] => [radius * Math.cos((i / 8) * (Math.PI / 2)), tall * Math.sin((i / 8) * (Math.PI / 2))]), of, { count, ...how });

/** A bar from one point to another. The surface goes along it. */
export function bar(from: Point, to: Point, thick: number, of: Stuff, wide = thick): Part {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const long = a.distanceTo(b);
  const shape = new THREE.BoxGeometry(long, thick, wide).toNonIndexed();
  const size = sizeOf(of.surface);
  const [at, uv] = [shape.getAttribute("position"), shape.getAttribute("uv") as THREE.BufferAttribute];
  const shift = from[0] * 7 + to[2] * 13;
  for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / size + shift, (at.getY(i) + at.getZ(i)) / size + shift);
  const along = b.sub(a).divideScalar(long);
  // The thick side stays upright.
  const side = Math.abs(along.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(-along.z, 0, along.x).normalize();
  const up = new THREE.Vector3().crossVectors(side, along);
  shape.applyMatrix4(new THREE.Matrix4().makeBasis(along, up, side));
  return part(shape, of, { own: true, x: (from[0] + to[0]) / 2, y: (from[1] + to[1]) / 2, z: (from[2] + to[2]) / 2 });
}
/** A thin round bar through several points. */
export function rope(points: Point[], radius: number, of: Stuff, count = 5, ends = radius): Part {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const long = (points.length - 1) * (fine ? 5 : 2);
  const shape = new THREE.TubeGeometry(curve, long, radius, count, false);
  if (ends !== radius) {
    const at = shape.getAttribute("position") as THREE.BufferAttribute;
    const [p, middle] = [new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i <= long; i++) {
      curve.getPointAt(i / long, middle);
      for (let k = 0; k <= count; k++) {
        p.fromBufferAttribute(at, i * (count + 1) + k).sub(middle).multiplyScalar(1 + (ends / radius - 1) * (i / long)).add(middle);
        at.setXYZ(i * (count + 1) + k, p.x, p.y, p.z);
      }
    }
  }
  return part(shape, of, { smooth: 1.2 });
}
/** Any flat outline, made thick. It stands upright and looks along z. */
export function slab(outline: [number, number][], thick: number, of: Stuff, how?: How) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  return part(new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -thick / 2), of, how);
}

/** A stone as it lies in the field: a ball with sides cut off. */
export function rock(x: number, z: number, size: number, of: Stuff, y = size * 0.2, tall = 0.85): Part {
  const next = dice(Math.round(Math.abs(x * 991 + z * 577 + size * 3331) * 100) + 1);
  const cuts = Array.from({ length: 11 }, () => {
    const [a, up] = [next() * 2 * Math.PI, next() * 2 - 1];
    const flat = Math.sqrt(1 - up * up);
    return { way: new THREE.Vector3(Math.cos(a) * flat, up, Math.sin(a) * flat), at: 0.62 + next() * 0.3 };
  });
  const shape = new THREE.IcosahedronGeometry(1, fine ? (size > 0.05 ? 7 : 4) : 2);
  const at = shape.getAttribute("position") as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    const wave = 0.035 * (Math.sin(p.x * 7 + p.y * 5) + Math.sin(p.z * 8 - p.y * 6 + 1) + Math.sin(p.x * 13 - p.z * 11));
    for (const { way, at: far } of cuts) {
      const over = p.dot(way) - far;
      if (over > 0) p.addScaledVector(way, -over * 0.92);
    }
    p.multiplyScalar(size * (1 + wave));
    at.setXYZ(i, p.x, p.y * tall, p.z);
  }
  return part(shape, of, { smooth: 0.5, x, y, z });
}

// ---- plants ------------------------------------------------------------------------------

export const BARK = stuff("bark", 0x5b4532);

/** Branches that hang around a stem, in rings. `rings` and `count` say how fine. */
export function fir(x: number, z: number, height: number, color: THREE.ColorRepresentation, seed: number, rings = 6, count = 7): Part[] {
  const next = dice(seed);
  const wide = height * (0.27 + next() * 0.07);
  const parts = [turned([[height * 0.035, -0.03], [height * 0.012, height * 0.9]], BARK, { count: 5, x, z, sharp: true, light: (_, y) => 0.6 - (0.5 * y) / height })];
  const [at, up, uv]: number[][] = [[], [], []];
  for (let ring = 0; ring < rings; ring++) {
    const t = ring / (rings - 0.55);
    const outer = wide * (1 - t) ** 0.85 * (0.92 + next() * 0.16);
    const top = height * (0.13 + 0.87 * (t + 1.35 / rings) * 0.97);
    const low = height * (0.1 + 0.87 * t);
    const turn = next() * 6;
    for (let i = 0; i < count; i++) {
      const [a, b] = [turn + (i / count) * 2 * Math.PI, turn + ((i + 1) / count) * 2 * Math.PI];
      const [ra, rb] = [outer * (0.9 + 0.2 * ((i * 5 + ring) % 3) / 2), outer * (0.9 + 0.2 * (((i + 1) % count) * 5 + ring) % 3 / 2)];
      const inner = outer * 0.1;
      const y = Math.min(top, height);
      const p = [[Math.cos(a) * inner, y, Math.sin(a) * inner], [Math.cos(b) * inner, y, Math.sin(b) * inner], [Math.cos(b) * rb, low, Math.sin(b) * rb], [Math.cos(a) * ra, low, Math.sin(a) * ra]];
      const [u0, u1] = [(i / count) * 2, ((i + 1) / count) * 2];
      const s = [[u0, 0.06], [u1, 0.06], [u1, 0.99], [u0, 0.99]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        at.push(...p[k]);
        const angle = k === 1 || k === 2 ? b : a;
        const n = new THREE.Vector3(Math.cos(angle), 0.75, Math.sin(angle)).normalize();
        up.push(n.x, n.y, n.z);
        uv.push(...s[k]);
      }
    }
  }
  const shape = leafy(at, up, uv);
  const light = (px: number, y: number, pz: number) => Math.min(1, 0.12 + 0.62 * (Math.hypot(px, pz) / wide) + 0.5 * (y / height));
  parts.push(part(shape, stuff("fir", color), { own: true, shaded: true, x, z, light, bend: (_, y) => (y / height) ** 2 * (height / 0.12) * 0.5 }));
  return parts;
}

const leafy = (at: number[], up: number[], uv: number[]) =>
  new THREE.BufferGeometry()
    .setAttribute("position", new THREE.BufferAttribute(new Float32Array(at), 3))
    .setAttribute("normal", new THREE.BufferAttribute(new Float32Array(up), 3))
    .setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2));

/** A crown: bunches of leaves on a ball that is `wide` and `tall`. */
export function crown(x: number, y: number, z: number, wide: number, tall: number, color: THREE.ColorRepresentation, seed: number, bunches = 16, large = 0.95): Part {
  const next = dice(seed);
  const [at, up, uv, each]: number[][] = [[], [], [], []];
  const [out, a, b, p] = Array.from({ length: 4 }, () => new THREE.Vector3());
  // Some larger lumps, so that no crown is a ball.
  const lumps = Array.from({ length: 5 }, () => new THREE.Vector3(next() * 2 - 1, next() * 1.5 - 0.5, next() * 2 - 1).normalize());
  for (let i = 0; i < bunches; i++) {
    // Evenly over the ball, but none straight below.
    const high = 1 - (1.72 * (i + 0.5)) / bunches;
    const [angle, flat] = [i * 2.39996 + next(), Math.sqrt(Math.max(0, 1 - high * high))];
    out.set(Math.cos(angle) * flat, high, Math.sin(angle) * flat);
    const far = 0.44 + 0.34 * Math.max(...lumps.map((l) => l.dot(out))) ** 3 + 0.1 * next();
    const size = large * (0.75 + next() * 0.4) * (bunches > 9 ? 0.66 : 0.85);
    a.set(-out.z, next() * 1.6 - 0.8, out.x + 0.01).normalize();
    b.crossVectors(out, a).normalize();
    const [lean, tip] = [next() - 0.5, next() - 0.5];
    const lighter = 0.8 + 0.4 * next();
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      p.copy(out).multiplyScalar(far).addScaledVector(a, s * size).addScaledVector(b, t * size).addScaledVector(out, (lean * s + tip * t) * 0.62 - 0.1);
      at.push(p.x * wide, p.y * tall, p.z * wide);
      const n = p.clone().multiplyScalar(0.7).add(out).normalize();
      up.push(n.x, n.y, n.z);
      uv.push((s + 1) / 2, (t + 1) / 2);
      each.push(lighter);
    }
  }
  let corner = 0;
  const light = (px: number, py: number, pz: number) => Math.min(1, (0.3 + 0.3 * Math.hypot(px / wide, pz / wide) + 0.42 * (py / tall)) * each[corner++]);
  return part(leafy(at, up, uv), stuff("leaves", color), { own: true, shaded: true, x, y, z, light, bend: (_, py) => 0.22 + 0.12 * (py / tall) });
}

export const broad = (x: number, z: number, height: number, color: THREE.ColorRepresentation, seed: number, bunches = 14): Part[] => {
  const wide = height * (0.36 + dice(seed)() * 0.08);
  return [turned([[height * 0.055, -0.03], [height * 0.03, height * 0.25], [height * 0.02, height * 0.6]], BARK, { count: 5, x, z, sharp: true, light: () => 0.6 }), crown(x, height * 0.66, z, wide, height * 0.36, color, seed, bunches)];
};

export function palm(x: number, z: number, height: number, lean: number, turn = 0): Part[] {
  const top: Point = [lean * height, height, 0];
  const parts = [rope([[0, -0.02, 0], [lean * height * 0.25, height * 0.45, 0], top], 0.0095, stuff("bark", 0x9a7c56), 7, 0.006)];
  const [at, up, uv]: number[][] = [[], [], []];
  const count = 9;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * 2 * Math.PI + 0.3;
    const [c, s, long] = [Math.cos(angle), Math.sin(angle), height * (0.42 + 0.07 * (i % 3))];
    const rise = 0.35 - 0.3 * (i % 2);
    const steps = 4;
    const point = (t: number, side: number) => {
      const y = rise * t - 1.05 * t * t;
      const w = side * long * 0.24;
      return [top[0] + c * long * t * 0.95 - s * w, top[1] + y * long * 0.75 - Math.abs(side) * long * 0.05, s * long * t * 0.95 + c * w];
    };
    for (let k = 0; k < steps; k++) {
      const [t0, t1] = [k / steps, (k + 1) / steps];
      for (const side of [-1, 1]) {
        const corners = [[t0, 0], [t0, side], [t1, side], [t1, 0]];
        for (const n of [0, 1, 2, 0, 2, 3]) {
          const [t, e] = corners[n];
          at.push(...point(t, e));
          up.push(...new THREE.Vector3(c * t * 0.8, 1, s * t * 0.8).normalize().toArray());
          uv.push(0.5 + e * 0.48, 0.02 + t * 0.96);
        }
      }
    }
  }
  parts.push(part(leafy(at, up, uv), stuff("frond", 0x5d8f35), { own: true, shaded: true, light: () => 0.95, bend: (px, _, pz) => 0.1 + 2 * Math.hypot(px - top[0], pz) }));
  return put(parts, { x, z, turn });
}

// ---- all together ------------------------------------------------------------------------

/** One shape with small numbers, and the light that gets to each corner. */
export function finish(parts: Part[]): THREE.BufferGeometry {
  const shape = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  shade(shape);
  const bytes = (name: string, signed = false) => {
    const { array, itemSize, count } = shape.getAttribute(name);
    // The graphics card wants four of them.
    const out = signed ? new Int8Array(count * 4) : new Uint8Array(count * 4);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < itemSize; k++) out[i * 4 + k] = Math.round(Math.min(1, Math.max(signed ? -1 : 0, array[i * itemSize + k])) * (signed ? 127 : 255));
    }
    shape.setAttribute(name, new THREE.BufferAttribute(out, 4, true));
  };
  bytes("normal", true);
  bytes("tint");
  bytes("kind");
  return shape;
}

/** Directions into which light is looked for, around the normal. */
const WAYS = Array.from({ length: 13 }, (_, i) => {
  const up = 1 - (i + 0.5) / 15;
  const [angle, flat] = [i * 2.39996, Math.sqrt(1 - up * up)];
  return [Math.cos(angle) * flat, up, Math.sin(angle) * flat];
});
const STEPS = [1.4, 2.4, 3.8, 6, 9];

/** Finds out how much of the sky each corner sees, on a coarse copy made of cubes. */
function shade(shape: THREE.BufferGeometry) {
  const [at, normal, tint, kind] = ["position", "normal", "tint", "kind"].map((n) => shape.getAttribute(n).array as Float32Array);
  shape.computeBoundingBox();
  const { min, max } = shape.boundingBox!;
  const size = Math.max(0.0035, Math.max(max.x - min.x, max.y - min.y, max.z - min.z) / 72);
  const [w, h, d] = [max.x - min.x, max.y - min.y, max.z - min.z].map((n) => Math.ceil(n / size) + 2);
  const full = new Uint8Array(w * h * d);
  const cell = (x: number, y: number, z: number) => {
    const [i, j, k] = [Math.floor((x - min.x) / size) + 1, Math.floor((y - min.y) / size) + 1, Math.floor((z - min.z) / size) + 1];
    return i < 0 || j < 0 || k < 0 || i >= w || j >= h || k >= d ? -1 : (k * h + j) * w + i;
  };
  const leaf = (i: number) => Math.round(kind[i * 4] * 255) >= FIRST_LEAF;
  for (let i = 0; i < at.length; i += 9) {
    // Leaves let light through.
    if (leaf(i / 3)) continue;
    const e = [at[i + 3] - at[i], at[i + 4] - at[i + 1], at[i + 5] - at[i + 2], at[i + 6] - at[i], at[i + 7] - at[i + 1], at[i + 8] - at[i + 2]];
    const parts = Math.ceil(Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[3], e[4], e[5])) / size / 0.8) || 1;
    for (let a = 0; a <= parts; a++) {
      for (let b = 0; a + b <= parts; b++) {
        const [s, t] = [a / parts, b / parts];
        const c = cell(at[i] + e[0] * s + e[3] * t, at[i + 1] + e[1] * s + e[4] * t, at[i + 2] + e[2] * s + e[5] * t);
        if (c >= 0) full[c] = 1;
      }
    }
  }
  // Corners of the same place and direction have the same light. A number is found faster than a text.
  const known = new Map<number, number>();
  const whole = (n: number, low: number, fine: number, places: number) => Math.round((n - low) * fine) % places;
  for (let i = 0; i < at.length / 3; i++) {
    if (tint[i * 4 + 3] >= 0) continue;
    const [x, y, z] = [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
    const [nx, ny, nz] = [normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]];
    const place = (whole(x, min.x, 500, 1024) * 1024 + whole(y, min.y, 500, 1024)) * 1024 + whole(z, min.z, 500, 1024);
    const key = ((place * 128 + whole(nx, -1, 60, 128)) * 128 + whole(ny, -1, 60, 128)) * 128 + whole(nz, -1, 60, 128);
    let light = known.get(key);
    if (light === undefined) {
      // Two directions beside the normal.
      const [ax, ay, az] = Math.abs(ny) < 0.9 ? [nz, 0, -nx] : [0, -nz, ny];
      const long = Math.hypot(ax, ay, az) || 1;
      const [tx, ty, tz] = [ax / long, ay / long, az / long];
      const [bx, by, bz] = [ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx];
      let dark = 0;
      for (const [a, up, b] of WAYS) {
        const [vx, vy, vz] = [tx * a + nx * up + bx * b, ty * a + ny * up + by * b, tz * a + nz * up + bz * b];
        for (const step of STEPS) {
          const far = step * size;
          const py = y + ny * size + vy * far;
          const c = cell(x + nx * size + vx * far, py, z + nz * size + vz * far);
          if (py < 0 || (c >= 0 && full[c])) {
            dark += 1 - step / 12;
            break;
          }
        }
      }
      light = Math.max(0, 1 - (dark / WAYS.length) * 1.25);
      known.set(key, light);
    }
    tint[i * 4 + 3] = light;
  }
}
