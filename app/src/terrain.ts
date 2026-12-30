// How the ground of a map in 3D looks from near: water has cut its slopes, and it is
// made of rock, grass and sand. None of it is saved; all follows from the heights.
import type * as THREE from "three";
import { much, muchOf, together, type Used } from "./blend";
import { hex } from "./cartoon";
import { GROUNDS, MOUNTAINS } from "./ground-styles";
import { layerOf } from "./surface-names";
import { GENTLE, LAYERS, SURFACE_CODE } from "./surfaces";

// ---- slopes cut by water -----------------------------------------------------------------

/** The same number for the same cell every time, from 0 to 1. */
const chance = (x: number, y: number, n: number) => {
  let h = (x * 374761393 + y * 668265263 + n * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Points of the grid from one gully to the next. */
const GULLIES = [10, 5];
/** The heights this far around a point matter for it. */
export const AROUND = 4;

/** The heights as they are shown, for a part of the grid. `size` is the length between two
 * points, and `lakes` stay level. What is below the sea stays as it is, and what is land
 * stays land. */
export function carve(
  { width, height, heights, lakes }: { width: number; height: number; heights: Float32Array; lakes: Uint8Array },
  into: Float32Array,
  [x0, y0, x1, y1]: [number, number, number, number],
  size: number,
) {
  for (let y = y0; y < y1; y++) {
    const [above, below] = [Math.max(0, y - AROUND) * width, Math.min(height - 1, y + AROUND) * width];
    for (let x = x0, i = y * width + x0; x < x1; x++, i++) {
      const h = heights[i];
      into[i] = h;
      if (h < 0.03 || lakes[i]) continue;
      const [left, right] = [Math.max(0, x - AROUND), Math.min(width - 1, x + AROUND)];
      const a = (heights[y * width + right] - heights[y * width + left]) / ((right - left) * size);
      const b = (heights[below + x] - heights[above + x]) / (((below - above) / width) * size);
      const slope = Math.hypot(a, b);
      if (slope < 0.06) continue;
      // Gullies lie beside each other along the slope, and run down it.
      const [sx, sy] = [-b / slope, a / slope];
      let cut = 0;
      for (let n = 0; n < GULLIES.length; n++) {
        const far = GULLIES[n];
        const [px, py] = [x / far, y / far];
        const [cx, cy] = [Math.floor(px), Math.floor(py)];
        let [wave, side, all] = [0, 0, 0];
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          for (let gx = cx - 1; gx <= cx + 1; gx++) {
            const [vx, vy] = [px - gx - chance(gx, gy, n), py - gy - chance(gx, gy, n + 9)];
            const near = Math.max(0, Math.exp(-2 * (vx * vx + vy * vy)) - 0.012);
            const phase = (vx * sx + vy * sy) * 2 * Math.PI;
            wave += near * Math.cos(phase);
            side += near * Math.sin(phase);
            all += near;
          }
        }
        const long = Math.hypot(wave, side);
        // Sharp above and round below.
        const ridge = long > 1e-6 ? (1 - Math.sqrt(1 - Math.min(1, (wave / long + 1) / 2)) * 1.6) * Math.min(1, (long / all) * 2.5) : 0;
        cut += ridge * far * size * 0.32;
      }
      const much = Math.min(1, (slope - 0.06) * 2.2) * Math.min(1, slope + 0.25) * Math.min(1, h * 5);
      into[i] = Math.max(h * 0.55, h + cut * much);
    }
  }
}

// ---- what the ground is made of ----------------------------------------------------------

export type GroundLook = {
  /** How high the heights are shown. */
  high: { value: number };
  /** Whether the map is a clean one, on which no snow and no beach is drawn yet. */
  bare: { value: number };
};

/** With `FINE` among the `defines` of the material its small parts are drawn. That is not
 * asked in the shader itself, because some graphics cards would do the work anyway.
 * Comes before `addWater`, which knows how deep the water is. Rock on slopes, grass on level
 * ground, snow on the tops and sand at the water. With the realistic look the color of the
 * map stays below all of it. How much there is of each look is known from `Blend`. */
export function addGround(material: THREE.MeshLambertMaterial, look: GroundLook, used: () => Used) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, LAYERS, look);
    const now = used();
    const [grounds, mountains] = [now.ground.map((style) => GROUNDS[style]), now.mountains.map((style) => MOUNTAINS[style])];
    const styled = muchOf("ground", now.ground, (style) => !!GROUNDS[style].code);
    const natural = muchOf("water", now.water, (style) => style === "realistic");
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float high;\nvarying vec3 land, face;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nland = vec3(position.x, position.y * high, position.z);\nface = vec3(normal.x * high, normal.y, normal.z * high);");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float bare, high;
        varying vec3 land, face;
        vec3 bend;
        ${SURFACE_CODE}
        vec3 color(vec2 at, float layer) { return texture(surfaceColor, vec3(at, layer)).rgb * 2.0; }
        vec2 slope(vec2 at, float layer) { return texture(surfaceRelief, vec3(at, layer)).rg * 2.0 - 1.0; }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        bend = vec3(0.0);
        #ifdef FINE
        float dry = (1.0 - smoothstep(0.02, 0.12, depth));
        ${styled !== "0.0" ? BANKS(styled, natural) : ""}
        if (dry > 0.0) {
          const float ROCK = ${layerOf("rock")}.0, GRASS = ${layerOf("grass")}.0, SAND = ${layerOf("sand")}.0, DIRT = ${layerOf("dirt")}.0;
          vec3 up = normalize(face);
          vec3 most = pow(abs(up), vec3(5.0));
          most /= most.x + most.y + most.z;
          vec2 flat_ = land.xz;
          // Large patches, so that the squares do not show.
          float patches = color(flat_ * 0.21, DIRT).g * 0.5 + color(flat_.yx * 0.077 + 0.3, DIRT).g * 0.5;
          float steep = 1.0 - up.y;
          float stone = smoothstep(0.1, 0.34, steep + (patches - 1.0) * 0.16);

          vec3 at = land * 1.9;
          vec3 near = land * 6.1;
          vec3 cliff = color(at.zy, ROCK) * most.x + color(at.xz, ROCK) * most.y + color(at.xy, ROCK) * most.z;
          cliff *= 0.55 + 0.45 * (color(near.zy, ROCK) * most.x + color(near.xz, ROCK) * most.y + color(near.xy, ROCK) * most.z);
          vec2 sx = slope(at.zy, ROCK) + 0.6 * slope(near.zy, ROCK), sy = slope(at.xz, ROCK) + 0.6 * slope(near.xz, ROCK), sz = slope(at.xy, ROCK) + 0.6 * slope(near.xy, ROCK);
          vec3 rough = vec3(0.0, sx.y, sx.x) * most.x + vec3(sy.x, 0.0, sy.y) * most.y + vec3(sz.x, sz.y, 0.0) * most.z;

          vec2 turf = mat2(0.8, 0.6, -0.6, 0.8) * flat_;
          vec3 grass = mix(color(flat_ * 4.3, GRASS), color(turf * 1.7, GRASS), 0.45);
          vec2 blades = slope(flat_ * 4.3, GRASS) * 0.5 + slope(turf * 1.7, GRASS) * 0.4;

          vec3 below = diffuseColor.rgb;
          float light = dot(below, vec3(0.3, 0.59, 0.11));
          vec3 ground = below * mix(vec3(1.0), grass, 0.62) * (0.8 + 0.2 * patches * patches);
          ground = mix(ground, ground * vec3(0.93, 1.03, 0.82), smoothstep(0.9, 1.2, patches));
          vec3 wall = mix(below, light * vec3(1.02, 0.98, 0.94), 0.4) * mix(vec3(1.0), cliff, 0.95) * 0.78;
          float tall = land.y / max(high, 0.2);
          float snow = mix(0.12, 0.75, bare) * smoothstep(0.7, 0.9, tall + (patches - 1.0) * 0.45) * smoothstep(0.62, 0.36, steep + (1.0 - cliff.g) * 0.25);
          ${together("ground", grounds.map(({ code }) => code), { ground: "vec3", blades: "vec2" })}
          ${together("mountains", mountains.map(({ code }) => code), { wall: "vec3", rough: "vec3", stone: "float", snow: "float" })}
          vec3 made = mix(ground, wall, stone);
          bend = mix(vec3(blades.x, 0.0, blades.y), rough * 1.05, stone);

          float beach = bare * ${muchOf("ground", now.ground, (style) => GROUNDS[style].beach)} * smoothstep(0.034, 0.012, land.y + (patches - 1.0) * 0.02) * (1.0 - stone);
          made = mix(made, mix(below, vec3(0.7, 0.58, 0.38), 0.6) * color(flat_ * 2.2, SAND), beach);
          made = mix(made, vec3(0.86, 0.9, 0.96) * (0.9 + 0.1 * grass.g), snow);
          bend *= 1.0 - 0.75 * snow;
          diffuseColor.rgb = mix(below, made, dry);
          bend *= dry;
        }
        ${plain(now)}
        #endif`,
      )
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(bend, 0.0)).xyz);")
      .replace(...GENTLE);
  };
}

/** The clean map draws its banks finer than the depth knows them. Where it has the color of
 * land, a ground of another color has to cover that too, and it goes as far as to where
 * water of another look begins. */
const BANKS = (styled: string, natural: string) => `#ifdef COAST
        dry = max(dry, (1.0 - ${natural} - wet) * ${styled});
        #endif
        dry = max(dry, smoothstep(0.0, 0.05, diffuseColor.r - diffuseColor.b) * ${styled} * ${natural});`;

/** The same without stone and grass, for the coarser pictures. */
function plain({ ground, mountains }: Used) {
  const usual = [muchOf("ground", ground, (style) => GROUNDS[style].plain === undefined), muchOf("mountains", mountains, (style) => MOUNTAINS[style].plain === undefined)];
  if (usual.every((part) => part === "1.0")) return "";
  const of = (color: number | undefined) => (color === undefined ? "diffuseColor.rgb" : hex(color));
  const mixed = (part: "ground" | "mountains", colors: (number | undefined)[]) =>
    colors.length === 1 ? of(colors[0]) : colors.map((color, n) => `${of(color)} * ${much(part, n)}`).join(" + ");
  const tops = muchOf("mountains", mountains, (style) => MOUNTAINS[style].tops);
  return `#else
        float dry = 1.0 - smoothstep(0.02, 0.12, depth);
        vec3 made = mix(${mixed("ground", ground.map((style) => GROUNDS[style].plain))}, ${mixed("mountains", mountains.map((style) => MOUNTAINS[style].plain))}, smoothstep(0.1, 0.3, 1.0 - normalize(face).y));
        made = mix(made, vec3(0.86, 0.9, 0.96), 0.75 * smoothstep(0.7, 0.8, land.y / max(high, 0.2)) * ${tops} * (1.0 - ${usual.join(" * ")}));
        diffuseColor.rgb = mix(diffuseColor.rgb, made, dry);`;
}

/** Lets a band or a yard on the ground look like trodden earth, in its own color. Its
 * attribute `layer` tells which surface it has at each point. */
export function earthen(material: THREE.Material) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, LAYERS);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 place;\nvarying float made;\nattribute float layer;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nplace = position.xz;\nmade = layer;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec2 place;\nvarying float made;\n${SURFACE_CODE}`)
      .replace("#include <color_fragment>", "#include <color_fragment>\nvec3 square = vec3(place * 6.5, floor(made + 0.5));\nvec3 earth = texture(surfaceColor, square).rgb * 2.0;\ndiffuseColor.rgb *= mix(vec3(1.0), earth, 0.85);")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nvec2 lean = texture(surfaceRelief, square).rg * 2.0 - 1.0;\nnormal = normalize(normal + (viewMatrix * vec4(lean.x, 0.0, lean.y, 0.0)).xyz * 0.6);")
      .replace(...GENTLE);
  };
}
