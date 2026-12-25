// Lays the colors of a political map over the ground of a map in 3D.
import * as THREE from "three";
import type { Piece } from "./colors-draw";
import type { Political } from "./political";

/** Shows nothing. */
const empty = () => {
  const texture = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  texture.needsUpdate = true;
  return texture;
};

export class Overlay {
  private readonly none = empty();
  private readonly shown: { value: THREE.Texture } = { value: this.none };
  private political: Political | undefined;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    material: THREE.Material,
    private readonly changed: () => void,
  ) {
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      shader.uniforms.painted = this.shown;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D painted;")
        .replace(
          "#include <map_fragment>",
          // Mixed as in 2D, so that the colors look the same.
          `#include <map_fragment>
          vec4 paint = texture2D(painted, vec2(vMapUv.x, 1.0 - vMapUv.y));
          if (paint.a > 0.0) {
            vec3 below = sRGBTransferOETF(diffuseColor).rgb;
            diffuseColor.rgb = sRGBTransferEOTF(vec4(below * (1.0 - paint.a) + paint.rgb, 1.0)).rgb;
          }`,
        );
    };
  }

  show(political: Political | undefined) {
    if (political === this.political) return;
    this.clear();
    this.political = political;
    if (political) {
      const texture = new THREE.CanvasTexture(political.canvas);
      Object.assign(texture, { flipY: false, premultiplyAlpha: true, generateMipmaps: false, minFilter: THREE.LinearFilter });
      this.renderer.initTexture(texture);
      this.shown.value = texture;
      political.onDrawn = (piece) => this.renew(texture, piece);
    }
    this.changed();
  }

  /** Only what was painted goes to the graphics card. */
  private renew(texture: THREE.Texture, { x, y, image }: Piece) {
    const part = new THREE.DataTexture(image.data, image.width, image.height);
    this.renderer.copyTextureToTexture(part, texture, null, new THREE.Vector2(x, y));
    this.changed();
  }

  private clear() {
    if (!this.political) return;
    this.political.onDrawn = () => {};
    this.political = undefined;
    this.shown.value.dispose();
    this.shown.value = this.none;
  }

  close() {
    this.clear();
    this.none.dispose();
  }
}
