// What the ground and the mountains of a map in 3D can look like. Each is a piece of the
// shader in `terrain.ts`, which goes there when the look is chosen, so that the graphics
// card never asks which one it is.
import { hex } from "./cartoon";
import type { Styles } from "./styles";
import { layerOf } from "./surface-names";

const [SAND, DIRT] = [`${layerOf("sand")}.0`, `${layerOf("dirt")}.0`];

type Look = {
  /** For computers that draw no stone and grass. Nothing keeps the color of the map. */
  plain: number | undefined;
  /** Changes what the realistic one has made. */
  code: string;
};
/** With a `beach` there is sand at the water. */
type GroundLook = Look & { beach: boolean };
/** With `tops` there is snow on the highest places, as on the realistic ones. */
type MountainLook = Look & { tops: boolean };

/** `patches`, `grass`, `flat_` and `land` are known, and `ground` and `blades` can be changed. */
export const GROUNDS: Record<Styles["ground"], GroundLook> = {
  realistic: { plain: undefined, beach: true, code: "" },
  meadow: {
    plain: 0x7e9841,
    beach: true,
    code: `ground = mix(${hex(0x6f8f3a)}, ${hex(0x8fa24a)}, smoothstep(0.85, 1.2, patches)) * mix(vec3(1.0), grass, 0.75);`,
  },
  cartoon: {
    plain: 0x80c545,
    beach: true,
    // Clear colors with a soft step between them.
    code: `ground = mix(${hex(0x7cc142)}, ${hex(0x94d24f)}, smoothstep(0.985, 1.0, patches));
      ground = mix(ground, ${hex(0x67ac3b)}, smoothstep(0.9, 0.885, patches));
      blades = vec2(0.0);`,
  },
  desert: {
    plain: 0xe0b069,
    beach: true,
    code: `ground = mix(${hex(0xd9a45c)}, ${hex(0xe8bd78)}, smoothstep(0.85, 1.15, patches)) * mix(vec3(1.0), color(flat_ * 1.1, ${SAND}), 0.9);
      blades = slope(flat_ * 1.1, ${SAND}) * 0.55;`,
  },
  snow: {
    plain: 0xebf1f7,
    beach: false,
    code: `ground = mix(${hex(0xdfe8f2)}, ${hex(0xf6f9fc)}, smoothstep(0.85, 1.15, patches)) * (0.93 + 0.07 * grass.g);
      blades *= 0.25;`,
  },
  ash: {
    plain: 0x5a544e,
    beach: false,
    code: `ground = mix(${hex(0x4b4743)}, ${hex(0x6a625a)}, smoothstep(0.85, 1.2, patches)) * mix(vec3(1.0), color(flat_ * 2.0, ${DIRT}), 0.8);`,
  },
  old: {
    plain: 0xe2ce9f,
    beach: false,
    // Paper with stains.
    code: `ground = ${hex(0xe6d3a6)} * mix(1.0, color(flat_ * 0.9, ${DIRT}).g * 0.5 + color(flat_.yx * 0.23, ${DIRT}).g * 0.5, 0.28);
      blades = vec2(0.0);`,
  },
};

/** Here also `face`, `steep`, `cliff` and how `tall` a place is, from 0 to 1, are known.
 * `wall`, `rough`, `stone` and `snow` can be changed: how much rock there is, and snow. */
export const MOUNTAINS: Record<Styles["mountains"], MountainLook> = {
  realistic: { plain: undefined, tops: true, code: "" },
  cartoon: {
    plain: 0x9b9199,
    tops: true,
    // One color for the side in the light and one for the other.
    code: `wall = mix(${hex(0x8d8396)}, ${hex(0xa99fae)}, smoothstep(0.0, 0.03, face.z * 0.35 - face.x * 0.7));
      rough = vec3(0.0);
      stone = smoothstep(0.2, 0.23, steep + (patches - 1.0) * 0.12);
      snow = smoothstep(0.55, 0.56, tall + (patches - 1.0) * 0.3);`,
  },
  snow: {
    plain: 0xc3cad3,
    tops: true,
    code: `wall = mix(wall, light * vec3(0.75, 0.8, 0.9), 0.6);
      snow = max(snow, 0.95 * smoothstep(0.1, 0.24, tall + (patches - 1.0) * 0.2) * smoothstep(0.75, 0.4, steep + (1.0 - cliff.g) * 0.3));`,
  },
  red: {
    plain: 0xb96b43,
    tops: false,
    // Layers, as in a canyon.
    code: `float layers = 0.5 + 0.5 * sin(tall * 48.0 + patches * 7.0);
      wall = mix(${hex(0xab5a35)}, ${hex(0xc67c4c)}, smoothstep(0.25, 0.75, layers)) * mix(vec3(1.0), cliff, 0.8);
      wall = mix(wall, ${hex(0xe6bd8e)} * cliff, smoothstep(0.93, 0.99, layers) * 0.6);
      snow = 0.0;
      stone = smoothstep(0.07, 0.2, steep + (patches - 1.0) * 0.12);`,
  },
  volcanic: {
    plain: 0x3e383d,
    tops: false,
    // It glows between the stones high up.
    code: `wall = mix(${hex(0x2d2a30)}, ${hex(0x544c50)}, smoothstep(0.1, 0.6, tall)) * mix(vec3(1.0), cliff, 0.95);
      wall += vec3(0.9, 0.13, 0.01) * smoothstep(0.82, 0.62, cliff.g) * smoothstep(0.45, 0.75, tall) * 0.55;
      snow = 0.0;
      stone = smoothstep(0.06, 0.22, steep + (patches - 1.0) * 0.14);`,
  },
  old: {
    plain: 0xb39a6d,
    tops: false,
    // Drawn with a pen: the darker the side, the thicker its lines.
    code: `float side = clamp(face.x * 0.75 - face.z * 0.1, 0.0, 1.5) / max(length(face), 0.001);
      float lines = flat_.y * 17.0 + land.y * 9.0 + (patches - 1.0) * 2.5;
      float thin = fwidth(lines);
      float ink = smoothstep(0.26 + thin, 0.26 - thin, abs(fract(lines) - 0.5) + 0.22 - side * 0.62);
      wall = mix(ground * 0.95, ${hex(0x4a3220)}, ink * 0.85 * smoothstep(0.1, 0.2, steep));
      rough = vec3(0.0);
      snow = 0.0;
      stone = smoothstep(0.06, 0.1, steep);`,
  },
};

/** The colors of the piece of land at its sides: above and below. */
export const EDGES: { ground: Partial<Record<Styles["ground"], [number, number]>>; water: Partial<Record<Styles["water"], [number, number]>> } = {
  ground: { snow: [0xb9c6d3, 0x4d5866], ash: [0x433e3a, 0x1f1c1b], old: [0xb89e6c, 0x5a4630], desert: [0xb27c42, 0x5a3b24] },
  water: { cartoon: [0x2b98cc, 0x14506f], frozen: [0x8fc0d6, 0x2c5a72], old: [0xa39a78, 0x57503c] },
};
