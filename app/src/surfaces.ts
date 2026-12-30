// What the things on a map in 3D are made of: stone, tiles, wood, leaves and so on.
// The pictures come from app/surfaces/make.py. All are in one texture with layers, so
// a model with many of them is still drawn at once.
import * as THREE from "three";
import colorFile from "./surfaces/color.webp";
import reliefFile from "./surfaces/relief.webp";
import { FIRST_LEAF, NAMES } from "./surface-names";
import { DRESSES, type Dress } from "./thing-styles";

/** Points along each side of a square. */
const SIDE = 256;

const nothing = () => {
  const texture = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1);
  texture.needsUpdate = true;
  return { value: texture };
};
/** What the shaders use. There is nothing in it before `surfaces` is done. */
export const LAYERS = { surfaceColor: nothing(), surfaceRelief: nothing() };
let loaded: Promise<unknown> | undefined;

async function layers(file: string) {
  const picture = new Image();
  picture.src = file;
  await picture.decode();
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [picture.naturalWidth, picture.naturalHeight];
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.drawImage(picture, 0, 0);
  const { data } = c.getImageData(0, 0, canvas.width, canvas.height);
  const texture = new THREE.DataArrayTexture(new Uint8Array(data.buffer), SIDE, SIDE, NAMES.length);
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

/** Read once for the whole window. */
export const surfaces = () =>
  (loaded ??= Promise.all([layers(colorFile), layers(reliefFile)]).then(([color, relief]) => {
    LAYERS.surfaceColor.value = color;
    LAYERS.surfaceRelief.value = relief;
  }));
/** A window that shows 3D no longer lets go of its copy. Others bring theirs back. */
export const release = () => Object.values(LAYERS).forEach(({ value }) => value.dispose());

/** For shaders that use the surfaces: both textures, and how to turn a normal by them. */
export const SURFACE_CODE = /* glsl */ `
  uniform highp sampler2DArray surfaceColor, surfaceRelief;
  // The directions of the picture on the surface come from how it changes on the screen.
  vec3 bent(vec3 normal, vec3 eye, vec2 at, vec2 slope) {
    vec3 px = dFdx(eye), py = dFdy(eye);
    vec2 ax = dFdx(at), ay = dFdy(at);
    vec3 a = cross(py, normal), b = cross(normal, px);
    vec3 t = a * ax.x + b * ay.x, s = a * ax.y + b * ay.y;
    float most = max(dot(t, t), dot(s, s));
    if (most <= 0.0) return normal;
    float scale = inversesqrt(most) * sign(dot(px, a));
    return normalize(normal + (t * slope.x + s * slope.y) * scale);
  }
  // What is too bright for the screen gets close to white slowly, and keeps its color.
  // The colors of a map stay what they are.
  vec3 gentle(vec3 color) {
    float most = max(color.r, max(color.g, color.b));
    return most <= 0.72 ? color : color * (0.72 + 0.28 * (1.0 - exp((0.72 - most) / 0.28))) / most;
  }`;
/** Goes in place of the tone mapping of three.js, which changes all colors. */
export const GENTLE = ["#include <tonemapping_fragment>", "gl_FragColor.rgb = gentle(gl_FragColor.rgb);"] as const;

/** Lets single trees of a group be missing: `gone` has one bit for each of them. What has
 * neither of these values is all there. */
export const GONE = {
  head: "attribute float tree, gone;",
  code: "if (mod(floor(gone / exp2(tree)), 2.0) > 0.5) transformed = vec3(0.0);",
};

/** How bright windows and fires are by day. */
export const LAMPS = 1.6;
type Solid = { clock?: { value: number }; lamps?: { value: number }; plain?: boolean; dress?: Dress };

/** One material for everything that stands on a map. Its shapes come from `finish` in
 * shapes.ts. With `clock` the leaves move in the wind, and `lamps` is how bright the windows
 * are. A `plain` one is for computers without a graphics card: nothing shines, and the
 * surfaces are flat. */
export function solid({ clock = { value: 0 }, lamps = { value: LAMPS }, plain = false, dress }: Solid = {}): THREE.Material {
  const { color = "", rim = "" }: { color?: string; rim?: string } = dress ? DRESSES[dress] : {};
  const material = plain ? new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  if (plain) material.defines = { PLAIN: "" };
  // The shader depends on it, which three.js cannot see.
  material.customProgramCacheKey = () => `solid ${dress}`;
  // The edges of leaves cover a part of a point. That must not make holes in the picture.
  if (!plain) Object.assign(material, { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, LAYERS, { time: clock, lamps });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        // The color with its share of light, and: layer, metal, glow, how much it bends.
        attribute vec4 tint, kind;
        ${GONE.head}
        varying vec4 vTint;
        varying vec3 vKind;
        varying vec2 vAt;
        varying float vUp;
        uniform float time;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vTint = tint;
        vKind = kind.xyz * vec3(255.0, 1.0, 1.0);
        vAt = uv;
        vUp = normal.y;
        #ifdef USE_INSTANCING
        if (kind.w > 0.0) {
          vec3 place = instanceMatrix[3].xyz;
          transformed.x += kind.w * 0.022 * sin(time * 1.7 + place.x * 4.0 + position.x * 22.0);
          transformed.z += kind.w * 0.015 * sin(time * 1.3 + place.z * 5.0 + position.z * 19.0);
          transformed.y += kind.w * 0.004 * sin(time * 3.1 + position.x * 60.0 + position.z * 47.0);
        }
        ${GONE.code}
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec4 vTint;
        varying vec3 vKind;
        varying vec2 vAt;
        varying float vUp;
        uniform float lamps;
        ${SURFACE_CODE}`,
      )
      .replace(
        "#include <map_fragment>",
        `float layer = floor(vKind.x + 0.5);
        bool leaf = layer >= ${FIRST_LEAF}.0;
        vec4 relief = texture(surfaceRelief, vec3(vAt, layer));
        float shade = vTint.a;
        diffuseColor.rgb = vTint.rgb * texture(surfaceColor, vec3(vAt, layer)).rgb * 2.0 * mix(0.25, 1.0, shade);
        if (leaf) {
          // Smaller copies of the leaves are thinner than they should be.
          float coarse = clamp(log2(0.5 * (fwidth(vAt.x) + fwidth(vAt.y)) * ${SIDE}.0), 0.0, 2.5);
          float here = (relief.b * (1.0 + 0.22 * coarse) - 0.45) / max(fwidth(relief.b), 0.08) + 0.5;
          #ifdef PLAIN
          if (here < 0.5) discard;
          #else
          if (here <= 0.02) discard;
          diffuseColor.a = min(here, 1.0);
          #endif
        }
        ${color}`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = leaf ? 0.75 : relief.b;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vKind.y;")
      .replace(
        "#include <normal_fragment_maps>",
        `if (leaf) normal *= faceDirection;
        #ifndef PLAIN
        normal = bent(normal, -vViewPosition, vAt, (relief.rg * 2.0 - 1.0) * (leaf ? 0.5 : 1.0));
        #endif
        ${rim}`,
      )
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = vTint.rgb * (leaf ? 0.05 : vKind.z * lamps);")
      .replace(
        "#include <aomap_fragment>",
        `reflectedLight.indirectDiffuse *= mix(0.45, 1.0, shade);
        reflectedLight.indirectSpecular *= shade * shade;`,
      )
      .replace(...GENTLE);
  };
  return material;
}

/** The sky as things that shine show it. `from` is the side of the sun, to the east and to the south. */
export function sky(renderer: THREE.WebGLRenderer, from: [x: number, z: number] = [-9, -3]) {
  const scene = new THREE.Scene();
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { sun: { value: new THREE.Vector3(from[0], 8, from[1]).normalize() } },
    vertexShader: "varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 way;
      uniform vec3 sun;
      void main() {
        vec3 to = normalize(way);
        vec3 color = mix(vec3(0.75, 0.82, 0.92), vec3(0.2, 0.38, 0.72), smoothstep(0.0, 0.7, to.y));
        color = mix(color, vec3(0.2, 0.19, 0.16), smoothstep(0.03, -0.12, to.y));
        color += vec3(9.0, 7.6, 5.6) * smoothstep(0.93, 0.99, dot(to, sun));
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), material);
  scene.add(ball);
  const maker = new THREE.PMREMGenerator(renderer);
  const made = maker.fromScene(scene, 0.02, 0.1, 50);
  maker.dispose();
  ball.geometry.dispose();
  material.dispose();
  return made;
}
