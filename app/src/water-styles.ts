// More looks of the water of a map in 3D: frozen, and as on an old map. They know where
// the coast is, like the cartoon one, whose `COAST` comes before them.
import { CARTOON, hex } from "./cartoon";
import type { Styles } from "./styles";

const FROZEN = /* glsl */ `
  if (wet > 0.0) {
    #ifdef FINE
    float cloudy = 0.5 * texture2D(cells, spot * 0.17).g + 0.5 * texture2D(cells, spot.yx * 0.29).g;
    // Cracks go through all of it, and smaller ones between them.
    float cracks = texture2D(cells, spot * 0.33 + 0.06 * vec2(sin(spot.y * 4.0), sin(spot.x * 3.0))).r;
    float small = texture2D(cells, mat2(0.8, 0.6, -0.6, 0.8) * spot * 0.8).r;
    #else
    float cloudy = 0.5, cracks = 1.0, small = 1.0;
    #endif
    // Far out it breaks up, and the water is seen.
    float open = (1.0 - lake) * smoothstep(0.75, 1.15, off + (cloudy - 0.5) * 0.9);
    vec3 ice = mix(${hex(0xa9d3e6)}, ${hex(0xe4f1f7)}, smoothstep(0.35, 0.7, cloudy));
    ice = mix(ice, ${hex(0x5fa3c4)}, 0.75 * smoothstep(0.035, 0.0, cracks) + 0.25 * smoothstep(0.04, 0.0, small) * (1.0 - open));
    ice = mix(ice, ${hex(0x1f5578)}, smoothstep(0.05 + 0.4 * open, 0.02 + 0.36 * open, cracks) * open);
    // Snow lies at the coast. Lakes and rivers stay blue, to be seen in the snow.
    ice = mix(ice, ${hex(0xf4f8fb)}, smoothstep(0.12, 0.0, off + (cloudy - 0.5) * 0.1) * 0.9 * (1.0 - lake));
    ice = mix(ice, ${hex(0x8fc4dd)}, lake * 0.75);
    diffuseColor.rgb = mix(diffuseColor.rgb, max(ice + names, 0.0), wet);
  }`;

const line = (away: number, much: number) => `ink = max(ink, ${much.toFixed(2)} * open * smoothstep(0.006 + edge, 0.006 - edge, abs(uneven - ${away.toFixed(2)})));`;
const OLD = /* glsl */ `
  if (wet > 0.0) {
    #ifdef FINE
    float stains = 0.5 * texture2D(cells, spot * 0.13).g + 0.5 * texture2D(cells, spot.yx * 0.31).g;
    #else
    float stains = 0.5;
    #endif
    float open = 1.0 - lake;
    vec3 sea = mix(${hex(0xc9bf98)}, ${hex(0xb3b295)}, smoothstep(0.0, 0.8, off)) * (0.9 + 0.2 * stains);
    sea = mix(sea, ${hex(0xa9ad94)}, lake * 0.7);
    // The coast is drawn with ink, and paler lines follow it out to the sea.
    float width = mix(0.012, 0.0035, lake);
    float ink = smoothstep(width + edge, width - edge, off);
    float uneven = off + (stains - 0.5) * 0.02;
    ${[line(0.06, 0.8), line(0.13, 0.6), line(0.22, 0.4), line(0.33, 0.25)].join("\n    ")}
    sea = mix(sea, ${hex(0x4a3220)}, ink);
    diffuseColor.rgb = mix(diffuseColor.rgb, max(sea + names * (1.0 - ink), 0.0), wet);
  }`;

/** The realistic one is made of the map itself, in `water.ts`. */
export const WATERS: Record<Exclude<Styles["water"], "realistic">, string> = { cartoon: CARTOON, frozen: FROZEN, old: OLD };
