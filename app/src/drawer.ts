// Finds out whether a graphics card draws, or only the processor.
import * as THREE from "three";

const SIZE = 512;
/** In milliseconds. A graphics card needs a few, a processor many times more. */
const LIMIT = 60;

let known: boolean | undefined;

/** Whether the processor has to draw. Asked once for the whole window. */
export const withoutCard = (renderer: THREE.WebGLRenderer) => (known ??= find(renderer));

function find(renderer: THREE.WebGLRenderer) {
  const context = renderer.getContext();
  const names = context.getExtension("WEBGL_debug_renderer_info");
  const name = names ? String(context.getParameter(names.UNMASKED_RENDERER_WEBGL)) : "";
  if (/swiftshader|llvmpipe|basic render|software/i.test(name)) return true;
  return measured(renderer) > LIMIT;
}

/** Some web views do not say what draws, so a small but costly picture is measured. */
export function measured(renderer: THREE.WebGLRenderer) {
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false });
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `varying vec2 at;
      void main() {
        vec4 sum = vec4(at, at.yx);
        for (int i = 0; i < 640; i++) sum = sin(sum * 1.7 + sum.yzwx);
        gl_FragColor = sum;
      }`,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  const camera = new THREE.Camera();
  const pixel = new Uint8Array(4);
  let least = Infinity;
  // The first one makes the shader too.
  for (let i = 0; i < 3; i++) {
    const from = performance.now();
    renderer.setRenderTarget(target);
    renderer.render(sheet, camera);
    // Waits for the picture.
    renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
    if (i) least = Math.min(least, performance.now() - from);
  }
  renderer.setRenderTarget(null);
  for (const thing of [target, material, sheet.geometry]) thing.dispose();
  return least;
}
