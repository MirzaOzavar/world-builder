// Small pictures of what can stand on a map in 3D, to choose from.
import * as THREE from "three";
import type { Building } from "./buildings";
import { ALL_BUILDINGS, building } from "./models";
import { release, sky, solid, surfaces } from "./surfaces";

const SIZE = 144;
let made: Promise<Map<Building, string>> | undefined;

/** Made once, when they are first needed. Fails when the computer has no 3D graphics. */
export const modelPictures = () => (made ??= draw());

async function draw() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const pictures = new Map<Building, string>();
  await surfaces();
  const material = solid();
  const cover = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false }));
  let shine: THREE.WebGLRenderTarget | undefined;
  try {
    const scene = new THREE.Scene();
    shine = sky(renderer);
    scene.environment = shine.texture;
    const camera = new THREE.PerspectiveCamera(24, 1, 0.01, 10);
    const sun = new THREE.DirectionalLight(0xffeed2, 2.5);
    sun.position.set(-3, 4, 3.4);
    scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x8a7a62, 1.15), sun);
    // What is in the ground is not seen.
    cover.position.y = -0.012;
    cover.renderOrder = -1;
    scene.add(cover);
    renderer.setSize(SIZE, SIZE, false);
    for (const kind of ALL_BUILDINGS) {
      // The window stays free to do something else in between.
      await new Promise((go) => setTimeout(go));
      const shape = building(kind);
      shape.computeBoundingBox();
      const { min, max } = shape.boundingBox!;
      min.y = Math.max(min.y, -0.012);
      const center = min.clone().add(max).divideScalar(2);
      const radius = min.distanceTo(max) / 2;
      camera.position.set(0.42, 0.52, 1).setLength(radius * 4.45).add(center);
      camera.lookAt(center);
      const mesh = new THREE.Mesh(shape, material);
      scene.add(mesh);
      renderer.render(scene, camera);
      // The drawing is there only until the browser goes on.
      pictures.set(kind, renderer.domElement.toDataURL());
      scene.remove(mesh);
      shape.dispose();
    }
  } finally {
    shine?.dispose();
    material.dispose();
    cover.geometry.dispose();
    cover.material.dispose();
    release();
    renderer.dispose();
    // A window may have only a few of these at the same time.
    renderer.forceContextLoss();
  }
  return pictures;
}
