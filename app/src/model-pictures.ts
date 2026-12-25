// Small pictures of what can stand on a map in 3D, to choose from.
import * as THREE from "three";
import type { Building } from "./buildings";
import { ALL_BUILDINGS, building } from "./models";

const SIZE = 144;
/** So many are drawn before the window may do something else. */
const AT_ONCE = 6;
let made: Promise<Map<Building, string>> | undefined;

/** Made once, when they are first needed. Fails when the computer has no 3D graphics. */
export const modelPictures = () => (made ??= draw());

async function draw() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.01, 10);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.1);
  sun.position.set(-3, 5, 4);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 1.75), sun);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const pictures = new Map<Building, string>();
  try {
    renderer.setSize(SIZE, SIZE, false);
    for (const [i, kind] of ALL_BUILDINGS.entries()) {
      if (i && i % AT_ONCE === 0) await new Promise((go) => setTimeout(go));
      const shape = building(kind);
      shape.computeBoundingSphere();
      const { center, radius } = shape.boundingSphere!;
      camera.position.set(0.35, 0.55, 1).setLength(radius * 4.7).add(center);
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
    material.dispose();
    renderer.dispose();
    // A window may have only a few of these at the same time.
    renderer.forceContextLoss();
  }
  return pictures;
}
