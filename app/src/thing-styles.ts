// What buildings and trees on a map in 3D can be made to look like, whatever their models
// are made of. Each is a piece of the shader in `surfaces.ts`.
import { hex } from "./cartoon";
import { layerOf } from "./surface-names";

const bright = "dot(vTint.rgb, vec3(0.3, 0.59, 0.11))";
const [INK, PAPER] = [hex(0x4a3220), hex(0xead9b0)];

/** `color` goes where the color of the surface is known, `leaf`, `shade` and `vUp`, which is
 * how much it looks up. `rim` goes where the normal is known. */
export const DRESSES = {
  /** One clear color for each part. */
  cartoon: {
    color: `if (!leaf) {
      vec3 clear = max(mix(vec3(${bright}), vTint.rgb, 1.55), 0.0) * 1.35;
      diffuseColor.rgb = clear * mix(0.55, 1.0, shade);
    }
    relief = vec4(0.5, 0.5, 0.95, relief.a);`,
  },
  /** Like pieces of a board game. */
  wooden: {
    color: `vec3 grain = texture(surfaceColor, vec3(vAt * 0.35, ${layerOf("planks")}.0)).rgb * 2.0;
    diffuseColor.rgb = mix(${hex(0x7a4a26)}, ${hex(0xe2b57c)}, smoothstep(0.02, 0.45, ${bright})) * mix(vec3(1.0), grain, 0.45) * mix(0.4, 1.0, shade);
    relief = vec4(0.5, 0.5, 0.55, relief.a);`,
  },
  /** Snow lies on what looks up. */
  snow: {
    color: `float flakes = texture(surfaceColor, vec3(vAt * 0.5, ${layerOf("dirt")}.0)).g;
    float snow = leaf ? smoothstep(0.62, 0.98, vUp * 0.55 + flakes * 0.42 + (shade - 0.5) * 0.75) * 0.9 : smoothstep(0.3, 0.5, vUp + (flakes - 0.6) * 0.35) * 0.95;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.95) * mix(0.55, 1.0, shade), snow);`,
  },
  /** The dark parts are ink, and the others paper. */
  old: {
    color: `diffuseColor.rgb = mix(${INK}, ${PAPER}, smoothstep(0.015, 0.3, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))));
    relief.b = 0.95;`,
  },
  /** A line of ink around each shape. */
  outlined: {
    rim: `float rim = abs(dot(normalize(normal), normalize(vViewPosition)));
    diffuseColor.rgb = mix(${INK}, vTint.rgb * (0.88 + 0.12 * vUp), vTint.r < 0.1 ? 0.0 : smoothstep(0.42, 0.5, rim));`,
  },
} satisfies Record<string, { color?: string; rim?: string }>;
export type Dress = keyof typeof DRESSES;
