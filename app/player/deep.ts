// The map in 3D. It is the one of Eä (src/relief.ts), made ready for a phone: fingers
// instead of a mouse, and room for the sheet that covers its lower part.
import * as THREE from "three";
import type { MapView } from "../src/backend";
import type { Coast } from "../src/coast-map";
import { placeOf } from "../src/lines";
import type { Political } from "../src/political";
import { ReliefMap } from "../src/relief";

type Options = { openPin: (id: string) => void; ground: () => void; failed: () => void; clean?: Coast };
/** How far away the whole map is seen, if the screen is as wide as it is high. */
const AWAY = 7.2;
/** How long the map takes to make room for the sheet, in milliseconds. */
const SLIDE = 260;

/** What belongs to the map itself and is not meant for others there. */
type Inside = {
  loaded: boolean;
  controls: { touches: object; screenSpacePanning: boolean; target: THREE.Vector3 };
  camera: THREE.PerspectiveCamera;
  size(): { width: number; height: number };
  hiddenPart(width: number): number;
  wake(): void;
  resize(): void;
  point(u: number, v: number): THREE.Vector3;
  fly(at: THREE.Vector3, target: THREE.Vector3, ms: number): void;
};

export type Deep = Awaited<ReturnType<typeof openDeep>>;

export async function openDeep(box: HTMLElement, view: MapView, { openPin, ground, failed, clean }: Options) {
  const map = new ReliefMap(box, view, { openPin, failed, clickMap: () => (ground(), true), clean });
  const inner = map as unknown as Inside;
  // As in map apps: one finger moves, two fingers turn and zoom.
  inner.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  inner.controls.screenSpacePanning = false;
  // The sheet covers the lower part, so the middle of the picture goes up.
  let covered = 0;
  const aim = () => {
    const { width, height } = inner.size();
    inner.camera.setViewOffset(width, height, -inner.hiddenPart(width) / 2, covered / 2, width, height);
    inner.wake();
  };
  const resize = inner.resize;
  inner.resize = () => {
    if (!box.clientWidth) return;
    resize.call(map);
    aim();
  };
  const whole = () => {
    const away = AWAY / Math.min(1, box.clientWidth / Math.max(1, box.clientHeight));
    map.showView({ at: [0, away, away * 1.04], target: [0, 0, 0.6] });
  };
  await map.ready;
  if (!inner.loaded) {
    map.close();
    throw new Error("the map could not be shown in 3D");
  }
  map.pave(view.roads);
  if (view.party) map.stand({ at: placeOf(view.party), title: "The party" });
  whole();
  let slide = 0;
  return {
    whole,
    close: () => map.close(),
    lay: (political: Political | undefined) => map.lay(political),
    mark: (pin?: string) => map.mark(...(pin ? [pin] : [])),
    /** Goes close enough to see the building, from where one looks now. */
    reveal(at: { x: number; y: number }) {
      const target = inner.point(...placeOf(at)).clone();
      const from = inner.camera.position.clone().sub(inner.controls.target);
      const flat = Math.hypot(from.x, from.z) || 1;
      // A lower look than on the whole map, so that it stands up.
      const to = new THREE.Vector3((from.x / flat) * 0.8, 0.6, (from.z / flat) * 0.8);
      inner.fly(to.multiplyScalar(Math.min(from.length(), 4.6)).add(target), target, 700);
    },
    /** Makes room on the left and below, in points of the screen. */
    cover(left: number, below: number) {
      map.cover(left);
      const [start, from, mine] = [covered, performance.now(), ++slide];
      const step = (now: number) => {
        if (mine !== slide) return;
        const t = Math.min(1, Math.max(0, (now - from) / SLIDE));
        covered = start + (below - start) * (1 - (1 - t) ** 3);
        aim();
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    },
  };
}
