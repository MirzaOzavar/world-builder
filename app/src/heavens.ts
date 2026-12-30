// The sky around a map in 3D: its colors, the sun or the moon, clouds and stars. It is
// only looked at. The clouds stand still, so they are drawn once and then only copied.
import * as THREE from "three";
import type { Styles } from "./styles";

type Heaven = {
  /** From the top down to the horizon, and then the haze below it, in which the map lies. */
  colors: [high: number, middle: number, low: number, under: number];
  /** Around the sun or the moon. */
  glow: number;
  disc: number;
  /** How high the sun or the moon stands, as a part of the way to the top. By day it is higher than one can look. */
  high: number;
  clouds: [bright: number, dark: number, much: number];
  stars: number;
};
const HEAVENS: Record<Styles["light"], Heaven> = {
  sunrise: { colors: [0x4a7fc0, 0xb9c3de, 0xffd3a8, 0x8a7f92], glow: 0xffb27a, disc: 0xfff0c8, high: 0.13, clouds: [0xffd9c4, 0x9a8fb4, 0.95], stars: 0 },
  day: { colors: [0x2f6fc4, 0x86b9ea, 0xd9e8f2, 0x6f8ca6], glow: 0xfff3d6, disc: 0xfffbe8, high: 0.64, clouds: [0xffffff, 0xb4c4d6, 0.95], stars: 0 },
  dusk: { colors: [0x2c3f7c, 0x8a5f94, 0xff8a4a, 0x4a3550], glow: 0xff6a2a, disc: 0xffd890, high: 0.11, clouds: [0xff9a6a, 0x54406e, 0.95], stars: 0.25 },
  night: { colors: [0x060a1c, 0x101a3c, 0x2a3a66, 0x0a1024], glow: 0x5a78c8, disc: 0xf2f4ff, high: 0.15, clouds: [0x3a4874, 0x10172e, 0.7], stars: 1 },
};

/** The clouds are a strip around the horizon that is this high. One can never look above it. */
const STRIP = "0.4";
const FINE = [4096, 384];
/** For computers without a graphics card. */
const COARSE = [1024, 96];

const NOISE = `
float hashOf(vec3 p) {
  p = fract(p * 0.3183 + 0.1) * 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 at) {
  vec3 i = floor(at), f = fract(at);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hashOf(i), hashOf(i + vec3(1, 0, 0)), f.x), mix(hashOf(i + vec3(0, 1, 0)), hashOf(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hashOf(i + vec3(0, 0, 1)), hashOf(i + vec3(1, 0, 1)), f.x), mix(hashOf(i + vec3(0, 1, 1)), hashOf(i + vec3(1)), f.x), f.y), f.z);
}
float layers(vec3 at) {
  float sum = 0.0, much = 0.5;
  for (int i = 0; i < 6; i++) {
    sum += much * noise(at);
    at = at * 2.03 + vec3(7.1, 3.7, 5.3);
    much *= 0.5;
  }
  return sum;
}`;

/** Red is how much cloud there is, and green how dark it is. */
const CLOUDS = `
varying vec2 on;
uniform vec3 sun;
uniform float much;
${NOISE}
void main() {
  float up = on.y * ${STRIP}, turn = (on.x - 0.5) * 6.2831853;
  vec3 to = vec3(cos(turn) * sqrt(1.0 - up * up), up, sin(turn) * sqrt(1.0 - up * up));
  vec3 at = vec3(to.x, to.y * 3.2, to.z) * 3.4;
  float bent = layers(at * 1.7) * 0.7;
  float cloud = layers(at + bent), toSun = layers(at + sun * 0.22 + bent);
  float cover = smoothstep(0.7 - much * 0.35, 0.86 - much * 0.25, cloud) * smoothstep(0.015, 0.1, up);
  gl_FragColor = vec4(cover, clamp((toSun - cloud) * 3.0 + smoothstep(0.55, 0.85, cloud) * 0.55 + 0.15, 0.0, 1.0), 0.0, 1.0);
}`;

const SKY = `
varying vec3 way;
uniform vec3 high, middle, low, under, glow, disc, bright, dark, sun;
uniform float stars;
uniform sampler2D clouds;
${NOISE}
void main() {
  vec3 to = normalize(way);
  float up = to.y, near = max(dot(to, sun), 0.0);
  vec3 color = mix(mix(low, middle, smoothstep(0.0, 0.16, up)), high, smoothstep(0.1, 0.65, up));
#ifdef STARS
  vec3 at = to * 210.0, cell = floor(at);
  float far = length(fract(at) - 0.5 - (vec3(hashOf(cell + 9.0), hashOf(cell + 17.0), hashOf(cell + 31.0)) - 0.5) * 0.5);
  color += stars * vec3(0.9, 0.94, 1.0) * step(0.965, hashOf(cell + 3.0)) * smoothstep(0.26, 0.04, far) * (0.4 + 0.8 * hashOf(cell + 5.0)) * smoothstep(0.0, 0.12, up);
#endif
#ifdef MOON
  color += (1.0 - color) * glow * (0.11 * pow(near, 8.0) + 0.15 * pow(near, 90.0));
  vec3 face = disc * (0.76 + 0.24 * noise(to * 70.0) + 0.1 * noise(to * 150.0));
#else
  color += (1.0 - color) * glow * (0.45 * pow(near, 8.0) + 0.6 * pow(near, 90.0));
  vec3 face = disc;
#endif
  color = mix(color, face, smoothstep(0.9995, 0.9997, dot(to, sun)));
  vec4 cloud = texture2D(clouds, vec2(atan(to.z, to.x) / 6.2831853 + 0.5, up / ${STRIP}));
  vec3 lit = mix(bright, dark, cloud.g);
#ifndef MOON
  lit += glow * 0.35 * pow(near, 6.0);
#endif
  color = mix(color, lit, cloud.r * 0.9 * step(0.0, up));
  color = mix(color, under, smoothstep(0.0, -0.28, up));
  // Without it one would see steps between the colors.
  gl_FragColor = vec4(color + (hashOf(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0, 1.0);
}`;

const COLORS = ["high", "middle", "low", "under", "glow", "disc", "bright", "dark"] as const;

export class Heavens {
  /** three.js keeps the first ones it gets, so only their values change. */
  private readonly uniforms = {
    ...(Object.fromEntries(COLORS.map((name) => [name, { value: new THREE.Color() }])) as Record<(typeof COLORS)[number], { value: THREE.Color }>),
    sun: { value: new THREE.Vector3() },
    stars: { value: 0 },
    clouds: { value: null as THREE.Texture | null },
  };
  /** Lies behind all else, so that only what is seen of it costs something. */
  readonly mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.uniforms,
      vertexShader: "varying vec3 way; void main() { way = position; gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0)).xyww; }",
      fragmentShader: SKY,
    }),
  );
  private clouds: THREE.WebGLRenderTarget | undefined;
  private shown: Styles["light"] | undefined;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /** `from` is where the light comes from, to the east and to the south. */
  show(light: Styles["light"], from: [x: number, z: number], fine: boolean) {
    if (light === this.shown) return;
    this.shown = light;
    const { colors, glow, disc, high, clouds, stars } = HEAVENS[light];
    const { uniforms } = this;
    const { material } = this.mesh;
    const flat = Math.sqrt(1 - high * high) / Math.hypot(...from);
    uniforms.sun.value.set(from[0] * flat, high, from[1] * flat);
    this.drawClouds(uniforms.sun.value, clouds[2], fine);
    // As the screen shows them, because this shader does not go through three.js' colors.
    [...colors, glow, disc, clouds[0], clouds[1]].forEach((color, i) => uniforms[COLORS[i]].value.setHex(color, THREE.LinearSRGBColorSpace));
    uniforms.stars.value = stars;
    uniforms.clouds.value = this.clouds!.texture;
    material.defines = { ...(stars && { STARS: "" }), ...(light === "night" && { MOON: "" }) };
    material.needsUpdate = true;
  }

  private drawClouds(sun: THREE.Vector3, much: number, fine: boolean) {
    this.clouds?.dispose();
    const [width, height] = fine && this.renderer.capabilities.maxTextureSize >= FINE[0] ? FINE : COARSE;
    this.clouds = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, wrapS: THREE.RepeatWrapping });
    const material = new THREE.ShaderMaterial({
      depthTest: false,
      uniforms: { sun: { value: sun }, much: { value: much } },
      vertexShader: "varying vec2 on; void main() { on = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: CLOUDS,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    sheet.frustumCulled = false;
    const { renderer } = this;
    // The shadows wait for a picture of the map.
    const waiting = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(this.clouds);
    renderer.render(sheet, new THREE.Camera());
    renderer.setRenderTarget(null);
    renderer.shadowMap.needsUpdate = waiting;
    sheet.geometry.dispose();
    material.dispose();
  }

  close() {
    this.clouds?.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
