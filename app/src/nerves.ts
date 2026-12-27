// Draws the network as nerve cells: bodies, the fibers between them, and the lights that
// run along. Everything is bent in the graphics card, so a cell that moves costs nothing
// but its new place.
import * as THREE from "three";
import { chance, direction, type Body } from "./network-form";

/** A body as it is drawn. */
export type Cell = Body & { color: string };
export type Fiber = { id: string; from: number; to: number; color: string; unsure: boolean };

/** How fine it is drawn. `fiber`, `twig`: parts along and around. */
export type Detail = { cell: number; fiber: [number, number]; twig: [number, number]; twigs: number };

/** How far a fiber leaves the straight way, as a part of its length. */
const SWAY = 0.24;
/** How many cells are in a row of a texture. */
const ROW = 64;

/** The space around: dark blue with a little violet and green. Far things fade into it. */
const SKY = `
vec3 skyAt(vec3 d) {
  float a = 0.5 + 0.5 * sin(d.x * 2.1 + d.y * 1.3 + 0.5);
  float b = 0.5 + 0.5 * sin(d.y * 2.4 - d.z * 1.9 + 2.0);
  float c = 0.5 + 0.5 * sin(d.z * 2.2 + d.x * 1.7 + 4.0);
  return vec3(0.022, 0.035, 0.105) + vec3(0.0, 0.075, 0.25) * a * a + vec3(0.2, 0.02, 0.24) * b * b * b + vec3(0.0, 0.12, 0.15) * c * c * c;
}
float noiseAt(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

const COMMON = `
uniform sampler2D places;
uniform sampler2D looks;
uniform float haze;
uniform float time;
uniform float focus;
uniform float faded;
uniform float pixel;
vec4 cellOf(sampler2D from, float index) { int i = int(index + 0.5); return texelFetch(from, ivec2(i % ${ROW}, i / ${ROW}), 0); }
float hazeAt(vec3 at) { float far = distance(at, cameraPosition) / haze; return 1.0 - exp(-far * far * 1.4); }
${SKY}
`;

/** The way of a fiber, the same as \`along\` below. */
const WAY = `
vec3 wayAt(vec3 a, vec3 c, vec3 d, vec3 b, float t) { float s = 1.0 - t; return s * s * s * a + 3.0 * s * s * t * c + 3.0 * s * t * t * d + t * t * t * b; }
vec3 aheadAt(vec3 a, vec3 c, vec3 d, vec3 b, float t) { float s = 1.0 - t; return 3.0 * (s * s * (c - a) + 2.0 * s * t * (d - c) + t * t * (b - d)); }
void pulls(vec3 a, vec3 b, vec4 first, vec3 second, out vec3 c, out vec3 d) {
  vec3 way = b - a;
  float by = length(way) * ${SWAY.toFixed(2)};
  float moved = time * 0.5 + first.w * 40.0;
  c = a + way * 0.33 + (first.xyz + 0.09 * vec3(sin(moved), cos(moved * 0.8), sin(moved * 0.7))) * by;
  d = a + way * 0.67 + (second + 0.09 * vec3(cos(moved * 0.9), sin(moved), cos(moved * 0.6))) * by;
}
/** Where the light of a fiber is just now. From 1 on there is none. */
float lightAt(float seed, float far, float touched) { return fract(time * 75.0 / far * mix(0.3, 1.0, touched) + seed * 7.0) * mix(3.2, 1.0, touched); }
`;

const FIBER_VERTEX = `
${COMMON}${WAY}
attribute vec4 ends;
attribute vec4 first;
attribute vec4 second;
attribute vec3 color;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vAt;
varying vec3 vSky;
varying vec4 vWay;
varying float vDim;
void main() {
  vec4 from = cellOf(places, ends.x);
  vec4 fromLook = cellOf(looks, ends.x);
  vec3 a = from.xyz;
  float t = position.x;
#ifdef TWIG
  // One that ends in nothing.
  vec3 b = a + second.xyz * from.w;
  vec3 far = second.xyz * 0.0 + first.xyz * 0.6;
  vec4 toLook = fromLook;
  float touched = 0.0;
#else
  vec4 to = cellOf(places, ends.y);
  vec4 toLook = cellOf(looks, ends.y);
  vec3 b = to.xyz;
  vec3 far = second.xyz;
  float touched = float(abs(ends.x - focus) < 0.5 || abs(ends.y - focus) < 0.5);
#endif
  vec3 c, d;
  pulls(a, b, first, far, c, d);
  vec3 middle = wayAt(a, c, d, b, t);
  vec3 ahead = normalize(aheadAt(a, c, d, b, t) + vec3(0.0001));
  float whole = max(1.0, distance(a, b));
  vec3 side = normalize(cross(ahead, normalize(cross(b - a, first.xyz) + vec3(0.0001, 0.0002, 0.0001))));
  vec3 up = cross(side, ahead);
  float eye = distance(middle, cameraPosition);
#ifdef TWIG
  float near = exp(-max(0.0, t * whole - 0.5 * from.w) / (0.8 * from.w));
  float thick = from.w * ends.z * near + (1.0 - t) * from.w * 0.07 + 0.12;
  thick = max(thick, eye * pixel * 0.35 * (1.0 - t));
  float cell = near;
  vWay = vec4(t, whole, 9.0, 0.0);
#else
  float atFrom = exp(-max(0.0, t * whole - 0.55 * from.w) / (0.85 * from.w));
  float atTo = exp(-max(0.0, (1.0 - t) * whole - 0.55 * to.w) / (0.85 * to.w));
  float thick = 1.25 + 0.35 * sin(t * whole * 0.045 + first.w * 30.0) + touched * 0.9 + from.w * ends.z * atFrom + to.w * ends.w * atTo;
  // From far away it is not thinner than what can be drawn.
  thick = max(thick, eye * pixel * (0.55 + 0.5 * touched));
  float cell = max(atFrom, atTo);
  vWay = vec4(t, whole, lightAt(first.w, whole, touched), second.w);
#endif
  vec3 out_ = side * position.y + up * position.z;
  vec3 at = middle + out_ * thick;
  vec3 ofCell = mix(fromLook.rgb, toLook.rgb, step(0.5, t));
#ifdef TWIG
  vColor = mix(ofCell, vec3(0.42, 0.3, 0.95), 0.5 * t);
  vDim = 1.0 - fromLook.a;
#else
  vColor = mix(color, ofCell, cell * 0.85);
  vDim = focus < -0.5 ? 0.0 : faded * 0.9 * (1.0 - touched);
#endif
  vNormal = out_;
  vAt = at;
  vSky = skyAt(normalize(at - cameraPosition));
  vDim = max(vDim, hazeAt(at));
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}
`;

/** Light from the eye, and an edge that shines. What is right before the eye dissolves. */
const LIGHT = `
void nearEye(vec3 at) { if (noiseAt(gl_FragCoord.xy) > (distance(at, cameraPosition) - 14.0) / 30.0) discard; }
vec3 lit(vec3 color, vec3 normal, vec3 at) {
  vec3 eye = normalize(cameraPosition - at);
  float facing = max(0.0, dot(normal, eye));
  float above = 0.5 + 0.5 * dot(normal, normalize(vec3(-0.35, 0.85, 0.3)));
  float edge = pow(1.0 - facing, 2.4);
  float shine = pow(max(0.0, dot(normal, normalize(eye + vec3(-0.35, 0.85, 0.3)))), 28.0);
  vec3 rim = mix(color, vec3(0.75, 0.62, 1.0), 0.55);
  return color * (0.16 + 0.5 * facing + 0.38 * above) + rim * edge * 0.75 + vec3(0.85, 0.85, 1.0) * shine * 0.3;
}
`;

const FIBER_FRAGMENT = `
${SKY}${LIGHT}
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vAt;
varying vec3 vSky;
varying vec4 vWay;
varying float vDim;
void main() {
  // A rumor, or what is not true, has gaps.
  if (vWay.w > 0.5 && fract(vWay.x * vWay.y / 22.0) > 0.58) discard;
  nearEye(vAt);
  vec3 color = lit(vColor, normalize(vNormal), vAt);
  float off = (vWay.x - vWay.z) * vWay.y / 16.0;
  color += vec3(1.0, 0.6, 0.25) * exp(-off * off) * 0.9;
  gl_FragColor = vec4(mix(color, vSky, vDim), 1.0);
}
`;

const CELL_VERTEX = `
${COMMON}
attribute float cell;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vAt;
varying vec3 vOn;
varying vec3 vSky;
varying float vDim;
varying float vChosen;
void main() {
  vec4 place = cellOf(places, cell);
  vec4 look = cellOf(looks, cell);
  vec3 n = normalize(position);
  // No two are quite round, or the same.
  vec3 s = vec3(sin(cell * 12.9), sin(cell * 7.3), sin(cell * 3.7)) * 9.0;
  vec3 p = n * 2.6 + s;
  vec3 q = n * 5.3 + s.zxy;
  float bump = 0.09 * (sin(p.x) + sin(p.y) + sin(p.z)) + 0.035 * (sin(q.x) + sin(q.y) + sin(q.z));
  vec3 slope = 0.09 * 2.6 * cos(p) + 0.035 * 5.3 * cos(q);
  vChosen = float(abs(cell - focus) < 0.5);
  float beat = 1.0 + vChosen * 0.035 * sin(time * 2.6);
  vNormal = normalize(n - (slope - n * dot(slope, n)));
  vec3 at = place.xyz + n * (0.92 + bump) * place.w * beat;
  vColor = look.rgb;
  vAt = at;
  vOn = n * 6.0 + s;
  vSky = skyAt(normalize(at - cameraPosition));
  vDim = max(1.0 - look.a, hazeAt(at));
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}
`;

const CELL_FRAGMENT = `
${SKY}${LIGHT}
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vAt;
varying vec3 vOn;
varying vec3 vSky;
varying float vDim;
varying float vChosen;
void main() {
  nearEye(vAt);
  vec3 normal = normalize(vNormal);
  float spots = sin(vOn.x * 2.3 + sin(vOn.y * 1.9)) * sin(vOn.y * 2.1 + sin(vOn.z * 2.4)) * sin(vOn.z * 2.2 + sin(vOn.x * 1.7));
  vec3 color = vColor * (1.0 + 0.45 * spots);
  // The light of its middle shines through.
  float inside = pow(max(0.0, dot(normal, normalize(cameraPosition - vAt))), 3.0);
  color = lit(color, normal, vAt) + mix(vColor, vec3(1.0), 0.45) * inside * (0.38 + 0.4 * vChosen);
  gl_FragColor = vec4(mix(color, vSky, vDim), 1.0);
}
`;

const GLOW_VERTEX = `
${COMMON}${WAY}
#ifdef RUNS
attribute vec4 ends;
attribute vec4 first;
attribute vec4 second;
#else
attribute float cell;
#endif
varying vec2 vOn;
varying vec4 vColor;
void main() {
#ifdef RUNS
  vec4 from = cellOf(places, ends.x);
  vec4 to = cellOf(places, ends.y);
  float touched = float(abs(ends.x - focus) < 0.5 || abs(ends.y - focus) < 0.5);
  float t = lightAt(first.w, max(1.0, distance(from.xyz, to.xyz)), touched);
  vec3 c, d;
  pulls(from.xyz, to.xyz, first, second.xyz, c, d);
  vec3 at = wayAt(from.xyz, c, d, to.xyz, min(t, 1.0));
  float size = t < 1.0 ? max(8.5, distance(at, cameraPosition) * pixel * 3.5) : 0.0;
  float strength = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.88, t) * (focus < -0.5 ? 1.0 : 1.0 - faded * 0.85 * (1.0 - touched));
  vec3 color = vec3(1.0, 0.62, 0.28);
#else
  vec4 place = cellOf(places, cell);
  vec4 look = cellOf(looks, cell);
  vec3 at = place.xyz;
  float chosen = float(abs(cell - focus) < 0.5);
  float size = place.w * mix(2.7, 4.2, chosen);
  float strength = look.a * look.a * mix(0.34, 0.75, chosen);
  vec3 color = mix(look.rgb, vec3(0.6, 0.35, 1.0), 0.25);
  // Close by it would only cover everything.
  strength *= smoothstep(1.0, 5.0, distance(at, cameraPosition) / place.w);
#endif
  vOn = position.xy;
  vColor = vec4(color, strength * (1.0 - hazeAt(at)));
  vec4 seen = viewMatrix * vec4(at, 1.0);
  seen.xy += position.xy * size;
  gl_Position = projectionMatrix * seen;
}
`;

const GLOW_FRAGMENT = `
varying vec2 vOn;
varying vec4 vColor;
void main() {
  float far = length(vOn);
  if (far > 1.0) discard;
  float soft = (1.0 - far) * (1.0 - far);
#ifdef RUNS
  gl_FragColor = vec4((vColor.rgb * soft + vec3(1.0, 0.95, 0.85) * pow(1.0 - far, 7.0)) * vColor.a, 1.0);
#else
  gl_FragColor = vec4(vColor.rgb * soft * vColor.a, 1.0);
#endif
}
`;

const SKY_VERTEX = `
varying vec3 vTo;
void main() {
  vTo = position;
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
}
`;
const SKY_FRAGMENT = `
${SKY}
varying vec3 vTo;
void main() { gl_FragColor = vec4(skyAt(normalize(vTo)) + (noiseAt(gl_FragCoord.xy) - 0.5) / 255.0, 1.0); }
`;

type Vector = [number, number, number];
/** What bends a fiber, always the same for the same one. */
function bendOf(id: string) {
  const next = chance(id);
  return { first: direction(next), second: direction(next), seed: next() };
}

/** The point after this part of a fiber, without its small movements. */
export function along(id: string, a: Body, b: Body, t: number): Vector {
  const { first, second } = bendOf(id);
  const by = SWAY * Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const s = 1 - t;
  return (["x", "y", "z"] as const).map((axis, i) => {
    const way = b[axis] - a[axis];
    const [c, d] = [a[axis] + way * 0.33 + first[i] * by, a[axis] + way * 0.67 + second[i] * by];
    return s ** 3 * a[axis] + 3 * s * s * t * c + 3 * s * t * t * d + t ** 3 * b[axis];
  }) as Vector;
}

const texture = (data: Float32Array, rows: number) => {
  const made = new THREE.DataTexture(data, ROW, rows, THREE.RGBAFormat, THREE.FloatType);
  made.needsUpdate = true;
  return made;
};

export class Nerves {
  readonly scene = new THREE.Scene();
  private readonly shared = {
    places: { value: texture(new Float32Array(ROW * 4), 1) },
    looks: { value: texture(new Float32Array(ROW * 4), 1) },
    haze: { value: 1000 },
    time: { value: 0 },
    focus: { value: -1 },
    faded: { value: 0 },
    pixel: { value: 0.001 },
  };
  private readonly fiber = this.material(FIBER_VERTEX, FIBER_FRAGMENT);
  private readonly twig = this.material(FIBER_VERTEX, FIBER_FRAGMENT, { TWIG: "" });
  private readonly cell = this.material(CELL_VERTEX, CELL_FRAGMENT);
  private readonly glow = this.shining(this.material(GLOW_VERTEX, GLOW_FRAGMENT));
  private readonly light = this.shining(this.material(GLOW_VERTEX, GLOW_FRAGMENT, { RUNS: "" }));
  private readonly sky = new THREE.Mesh(new THREE.IcosahedronGeometry(100, 2), this.material(SKY_VERTEX, SKY_FRAGMENT));
  private meshes: THREE.Mesh<THREE.InstancedBufferGeometry>[] = [];
  private cells: Cell[] = [];

  constructor() {
    Object.assign(this.sky.material, { side: THREE.BackSide, depthTest: false, depthWrite: false });
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
  }

  private material(vertexShader: string, fragmentShader: string, defines: Record<string, string> = {}) {
    return new THREE.ShaderMaterial({ vertexShader, fragmentShader, defines, uniforms: this.shared });
  }
  private shining(material: THREE.ShaderMaterial) {
    return Object.assign(material, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  }

  /** Everything new: other cells or fibers, or another detail. */
  make(cells: Cell[], fibers: Fiber[], detail: Detail) {
    this.clear();
    this.cells = cells;
    const rows = Math.max(1, Math.ceil(cells.length / ROW));
    for (const which of ["places", "looks"] as const) {
      this.shared[which].value.dispose();
      this.shared[which].value = texture(new Float32Array(ROW * rows * 4), rows);
    }
    const links = new Uint32Array(cells.length);
    for (const { from, to } of fibers) {
      links[from]++;
      links[to]++;
    }
    // Where many fibers begin, each is thinner there.
    const root = (cell: number) => Math.min(0.42, 1.25 / Math.sqrt(links[cell] + 3));
    const [ends, first, second, colors] = [4, 4, 4, 3].map((n) => new Float32Array(fibers.length * n));
    const color = new THREE.Color();
    fibers.forEach((fiber, i) => {
      const bend = bendOf(fiber.id);
      ends.set([fiber.from, fiber.to, root(fiber.from), root(fiber.to)], i * 4);
      first.set([...bend.first, bend.seed], i * 4);
      second.set([...bend.second, Number(fiber.unsure)], i * 4);
      colors.set(plain(color, fiber.color), i * 3);
    });
    const each = (values: Float32Array, size: number) => new THREE.InstancedBufferAttribute(values, size);
    const bends = { ends: each(ends, 4), first: each(first, 4), second: each(second, 4) };
    const ids = each(Float32Array.from(cells, (_, i) => i), 1);
    const quad = new THREE.PlaneGeometry(2, 2);
    this.add(tube(...detail.fiber), this.fiber, fibers.length, { ...bends, color: each(colors, 3) }, 0);
    this.add(new THREE.IcosahedronGeometry(1, detail.cell), this.cell, cells.length, { cell: ids }, 0);
    this.add(quad, this.glow, cells.length, { cell: ids }, 1);
    this.add(quad, this.light, fibers.length, bends, 2);
    if (detail.twigs) this.grow(cells, detail);
  }

  /** The short arms that lead nowhere. Two begin as one and then part. */
  private grow(cells: Cell[], { twig, twigs }: Detail) {
    const count = cells.length * twigs * 2;
    const [ends, first, second] = [4, 4, 4].map((n) => new Float32Array(count * n));
    let i = 0;
    cells.forEach((cell, index) => {
      const next = chance(`${cell.id} arms`);
      for (let arm = 0; arm < twigs; arm++) {
        const to = direction(next);
        const bend = direction(next);
        const seed = next();
        for (let half = 0; half < 2; half++, i++) {
          const aside = direction(next);
          const long = 2.6 + next() * 2.6;
          ends.set([index, index, 0.2, 0], i * 4);
          first.set([...bend, seed], i * 4);
          second.set([...to.map((n, axis) => (n + aside[axis] * 0.42) * long), 0], i * 4);
        }
      }
    });
    const each = (values: Float32Array) => new THREE.InstancedBufferAttribute(values, 4);
    const color = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.add(tube(...twig), this.twig, count, { ends: each(ends), first: each(first), second: each(second), color }, 0);
  }

  private add(shape: THREE.BufferGeometry, material: THREE.Material, count: number, each: Record<string, THREE.InstancedBufferAttribute>, order: number) {
    if (!count) return;
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = shape.index;
    geometry.setAttribute("position", shape.getAttribute("position"));
    for (const [name, values] of Object.entries(each)) geometry.setAttribute(name, values);
    geometry.instanceCount = count;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.meshes.push(mesh);
    this.scene.add(mesh);
  }

  /** The cells stand elsewhere now. */
  move() {
    const { value } = this.shared.places;
    const data = value.image.data as Float32Array;
    this.cells.forEach(({ x, y, z, size }, i) => {
      data[i * 4] = x;
      data[i * 4 + 1] = y;
      data[i * 4 + 2] = z;
      data[i * 4 + 3] = size;
    });
    value.needsUpdate = true;
  }

  /** `strength` is 1 for a cell that is seen as always, and less for one that stands back. */
  look(strength: (index: number) => number) {
    const { value } = this.shared.looks;
    const data = value.image.data as Float32Array;
    const color = new THREE.Color();
    this.cells.forEach((cell, i) => data.set([...plain(color, cell.color), strength(i)], i * 4));
    value.needsUpdate = true;
  }

  set(now: { time: number; focus: number; faded: number; haze: number; pixel: number }) {
    for (const [name, value] of Object.entries(now)) this.shared[name as keyof typeof now].value = value;
  }

  private clear() {
    for (const mesh of this.meshes) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    this.meshes = [];
  }

  close() {
    this.clear();
    this.sky.geometry.dispose();
    for (const material of [this.fiber, this.twig, this.cell, this.glow, this.light, this.sky.material]) material.dispose();
    this.shared.places.value.dispose();
    this.shared.looks.value.dispose();
  }
}

/** The numbers of a color as it is written, since these shaders do not convert it. */
const plain = (color: THREE.Color, css: string) => color.setStyle(css, THREE.LinearSRGBColorSpace).toArray() as Vector;

/** `x` is the part of the way, `y` and `z` lead around it. More points stand near the ends. */
function tube(parts: number, sides: number) {
  const [points, index]: number[][] = [[], []];
  for (let i = 0; i <= parts; i++) {
    const part = i / parts;
    for (let n = 0; n < sides; n++) {
      const angle = (n / sides) * 2 * Math.PI;
      points.push(part * part * (3 - 2 * part), Math.cos(angle), Math.sin(angle));
      if (i === parts) continue;
      const [a, b] = [i * sides + n, i * sides + ((n + 1) % sides)];
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  shape.setIndex(index);
  return shape;
}
