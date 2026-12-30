// Several looks of the ground, the mountains and the water on one map in 3D. The graphics
// card gets a picture that tells how much of each look there is at each point, so that one
// goes over into the next without a hard edge.
import * as THREE from "three";
import type { Part } from "./coast-draw";
import type { Relief } from "./heights";
import type { Styles } from "./styles";

const BLENDED = ["ground", "mountains", "water"] as const;
type Blended = (typeof BLENDED)[number];
/** The looks that are on the map. The first one is that of the rest of it. */
export type Used = { [P in Blended]: Styles[P][] };
/** For each part its looks, and which of them a point has. */
export type Choice = { [P in Blended]: { styles: Styles[P][]; at: (point: number) => number } };

/** So many points far a look goes over the coast, where it is not seen itself, so that it is
 * whole up to it. And so many points far the border between two is soft. */
const [OVER, SOFT] = [9, 3];

/** How much of a look there is, in the shader. */
export const much = (part: Blended, n: number) => `much_${part}_${n}`;

/** Together, how much there is of those that are `meant`. */
export function muchOf<P extends Blended>(part: P, styles: Styles[P][], meant: (style: Styles[P]) => boolean): string {
  const which = styles.flatMap((style, n) => (meant(style) ? [n] : []));
  if (!which.length) return "0.0";
  return which.length === styles.length ? "1.0" : `(${which.map((n) => much(part, n)).join(" + ")})`;
}

/** Lets each piece of `codes` work for itself on the variables that it changes, and puts
 * together what comes out. */
export function together(part: Blended, codes: string[], variables: Record<string, "float" | "vec2" | "vec3" | "vec4">): string {
  if (codes.length === 1) return codes[0];
  const names = Object.keys(variables);
  return `${names.map((name) => `${variables[name]} ${name}First = ${name}, ${name}All = ${variables[name]}(0.0);`).join("\n")}
    ${codes
      .map(
        (code, n) => `if (${much(part, n)} > 0.004) {
      ${names.map((name) => `${name} = ${name}First;`).join(" ")}
      { ${code} }
      ${names.map((name) => `${name}All += ${name} * ${much(part, n)};`).join(" ")}
    }`,
      )
      .join("\n")}
    ${names.map((name) => `${name} = ${name}All;`).join(" ")}`;
}

export class Blend {
  readonly uniforms = { looks: { value: null as THREE.DataArrayTexture | null } };
  used: Used = { ground: ["realistic"], mountains: ["realistic"], water: ["realistic"] };

  /** The looks that need a channel in the picture. The first of each part is what is left. */
  private get channels() {
    return BLENDED.flatMap((part) => this.used[part].slice(1).map((_, n) => ({ part, n: n + 1 })));
  }

  /** What the shader depends on. */
  get key() {
    return JSON.stringify(this.used);
  }

  /** Looks at a part of the map again, or at all of it. Tells whether the shader has to be
   * made again. One that is no longer needed stays while it is painted. */
  update(choice: Choice, { width, height, heights, lakes }: Relief, area?: Part): boolean {
    const before = this.key;
    const stays = <P extends Blended>(part: P) => {
      const [old, now] = [this.used[part] as Styles[P][], choice[part].styles as Styles[P][]];
      return !!area && old[0] === now[0] && now.every((style) => old.includes(style));
    };
    const used = Object.fromEntries(BLENDED.map((part) => [part, stays(part) ? this.used[part] : choice[part].styles]));
    this.used = used as Used;
    const again = before !== this.key;
    const { channels } = this;
    const layers = Math.ceil(channels.length / 4);
    let texture = this.uniforms.looks.value;
    if (!layers) {
      texture?.dispose();
      this.uniforms.looks.value = null;
      return again;
    }
    const size = texture?.image as { width: number; height: number; depth: number } | undefined;
    if (size?.width !== width || size.height !== height || size.depth !== layers) {
      texture?.dispose();
      texture = new THREE.DataArrayTexture(new Uint8Array(width * height * 4 * layers), width, height, layers);
      Object.assign(texture, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
      this.uniforms.looks.value = texture;
      area = undefined;
    }
    if (again) area = undefined;
    const data = texture!.image.data as Uint8Array;
    const [x0, y0, x1, y1] = widened(area ?? [0, 0, width, height], OVER + 2 * SOFT, width, height);
    const [u0, v0, u1, v1] = widened([x0, y0, x1, y1], OVER + 2 * SOFT, width, height);
    const [w, h] = [u1 - u0, v1 - v0];
    const isWet = (i: number) => lakes[i] > 0 || heights[i] < 0;
    for (const part of BLENDED) {
      const mine = channels.flatMap((channel, c) => (channel.part === part ? [{ ...channel, c }] : []));
      if (!mine.length) continue;
      const { styles, at } = choice[part];
      const place = styles.map((style) => (this.used[part] as string[]).indexOf(style));
      const looks = new Uint8Array(w * h);
      const known = new Uint8Array(w * h);
      for (let y = 0, i = 0; y < h; y++) {
        for (let x = 0, from = (v0 + y) * width + u0; x < w; x++, i++, from++) {
          looks[i] = place[at(from)];
          known[i] = Number(isWet(from) === (part === "water"));
        }
      }
      spread(looks, known, w, h);
      for (const { n, c } of mine) {
        const soft = softened(Float32Array.from(looks, (look) => (look === n ? 255 : 0)), w, h);
        const start = Math.floor(c / 4) * width * height;
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) data[(start + y * width + x) * 4 + (c % 4)] = Math.round(soft[(y - v0) * w + x - u0]);
        }
      }
    }
    texture!.needsUpdate = true;
    return again;
  }

  /** Goes among the functions of the shader. */
  get head() {
    return this.channels.length ? "uniform highp sampler2DArray looks;" : "";
  }

  /** Goes to the beginning of its work: how much there is of each look. */
  get code() {
    const { channels } = this;
    const layers = Array.from({ length: Math.ceil(channels.length / 4) }, (_, n) => `vec4 layer_${n} = texture(looks, vec3(vMapUv.x, 1.0 - vMapUv.y, ${n}.0));`);
    const parts = BLENDED.filter((part) => this.used[part].length > 1).map((part) => {
      const mine = channels.flatMap((channel, c) => (channel.part === part ? [`float ${much(part, channel.n)} = layer_${Math.floor(c / 4)}[${c % 4}];`] : []));
      const others = this.used[part].slice(1).map((_, n) => much(part, n + 1));
      return `${mine.join(" ")} float ${much(part, 0)} = max(0.0, 1.0 - ${others.join(" - ")});`;
    });
    return [...layers, ...parts].join("\n");
  }

  close() {
    this.uniforms.looks.value?.dispose();
  }
}

const widened = ([x0, y0, x1, y1]: Part, by: number, width: number, height: number): Part => [Math.max(0, x0 - by), Math.max(0, y0 - by), Math.min(width, x1 + by), Math.min(height, y1 + by)];

/** Points that are not `known` get the look of the nearest one that is. */
function spread(looks: Uint8Array, known: Uint8Array, w: number, h: number) {
  let edge: number[] = [];
  const beside = (i: number) => {
    const x = i % w;
    return [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w].filter((n) => n >= 0 && n < looks.length && !known[n]);
  };
  known.forEach((is, i) => is && beside(i).length && edge.push(i));
  for (let step = 0; step < OVER && edge.length; step++) {
    const next: number[] = [];
    for (const i of edge) {
      for (const n of beside(i)) {
        looks[n] = looks[i];
        known[n] = 1;
        next.push(n);
      }
    }
    edge = next;
  }
}

/** Twice the mean of the points around each. */
function softened(from: Float32Array, w: number, h: number): Float32Array {
  const along = (a: Float32Array, count: number, lines: number, step: number, line: number) => {
    const out = new Float32Array(a.length);
    for (let l = 0; l < lines; l++) {
      const first = l * line;
      let sum = 0;
      const get = (n: number) => a[first + Math.min(count - 1, Math.max(0, n)) * step];
      for (let n = -SOFT; n <= SOFT; n++) sum += get(n);
      for (let n = 0; n < count; n++) {
        out[first + n * step] = sum / (2 * SOFT + 1);
        sum += get(n + SOFT + 1) - get(n - SOFT);
      }
    }
    return out;
  };
  const once = (a: Float32Array) => along(along(a, w, h, 1, w), h, w, w, 1);
  return once(once(from));
}
