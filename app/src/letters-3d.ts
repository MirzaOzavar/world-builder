// The names that are written large over a map in 3D. Each lies on a band that bends with it
// and goes over the land like a cloth, so that no mountain cuts a letter.
import * as THREE from "three";
import type { Lettering, Pin } from "./backend";
import { lay, lookFor, middleOf, strength, withFonts, write, type Laid } from "./lettering";

/** The longer side of the map in the scene. */
const LONG = 16;
/** So far over the land, and so many points across a band. */
const [LIFT, ROWS] = [0.035, 5];
/** A band has a point about every so many units, but not more than these. */
const [STEP, MOST] = [0.12, 90];
/** So far towards the eye a name counts as being, so that trees, rocks and the slope right
 * before it do not cut its letters. A mountain farther before it still hides it. */
const BEFORE = 0.7;
/** Seen from the side letters that lie on the land look low, so they are so much taller. */
const TALLER = 1.35;
/** The points of a picture with a name: for the height of its type, and for its longer side. */
const [TYPE, LARGEST] = [120, 2048];

type Shown = { pin: Pin; lettering: Lettering; laid: Laid; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; columns: number; middle: THREE.Vector3 };
type Ground = {
  /** The height of what is drawn there. */
  height: (u: number, v: number) => number;
  size: () => { wide: number; deep: number };
  changed: () => void;
};

export class LandLetters {
  readonly group = new THREE.Group();
  private shown = new Map<string, Shown>();
  private pins: Pin[] = [];
  private marked: string[] = [];
  /** The name that is being changed. */
  private held: string | undefined;
  private closed = false;

  constructor(private readonly ground: Ground) {}

  show(pins: Pin[]) {
    this.pins = pins;
    withFonts(() => this.closed || this.draw());
  }

  mark(pins: string[]) {
    const before = this.marked;
    this.marked = pins;
    for (const pin of this.pins) if (before.includes(pin.id) !== pins.includes(pin.id)) this.drawOne(pin);
  }

  hold(pin: string | undefined) {
    this.held = pin;
    this.ground.changed();
  }

  change(pin: Pin) {
    this.pins = this.pins.map((p) => (p.id === pin.id ? pin : p));
    this.drawOne(pin);
  }

  private draw() {
    for (const id of [...this.shown.keys()]) this.forget(id);
    for (const pin of this.pins) this.drawOne(pin);
    this.ground.changed();
  }

  private forget(id: string) {
    const shown = this.shown.get(id);
    if (!shown) return;
    this.group.remove(shown.mesh);
    shown.mesh.geometry.dispose();
    shown.mesh.material.map?.dispose();
    shown.mesh.material.dispose();
    this.shown.delete(id);
  }

  private drawOne(pin: Pin) {
    this.forget(pin.id);
    this.ground.changed();
    const { lettering } = pin;
    if (!lettering) return;
    const laid = lay(pin, lettering);
    const columns = Math.min(MOST, Math.max(8, Math.ceil((laid.long * LONG) / STEP))) + 1;
    const map = this.picture(pin, lettering, laid);
    const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * max(0.1, 1.0 - ${BEFORE.toFixed(2)} / length(mvPosition.xyz)), 1.0);
        gl_Position.z = nearer.z / nearer.w * gl_Position.w;`,
      );
    };
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    mesh.frustumCulled = false;
    // Over what else is transparent.
    mesh.renderOrder = 3;
    const count = columns * ROWS;
    const uv = new Float32Array(count * 2);
    const index: number[] = [];
    const [left, top, right, bottom] = laid.box;
    for (let i = 0; i < columns; i++) {
      for (let k = 0; k < ROWS; k++) {
        const n = i * ROWS + k;
        const { x, y } = placed(laid, i / (columns - 1), k, 1);
        uv.set([(x - left) / (right - left), 1 - (y - top) / (bottom - top)], n * 2);
        if (i && k) index.push(n - ROWS - 1, n - ROWS, n - 1, n - 1, n - ROWS, n);
      }
    }
    mesh.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    mesh.geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    mesh.geometry.setIndex(index);
    const shown: Shown = { pin, lettering, laid, mesh, columns, middle: new THREE.Vector3() };
    this.shown.set(pin.id, shown);
    this.group.add(mesh);
    this.put(shown);
  }

  private picture(pin: Pin, lettering: Lettering, laid: Laid) {
    const [left, top, right, bottom] = laid.box;
    const scale = Math.min(TYPE / laid.type, LARGEST / Math.max(right - left, bottom - top));
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil((right - left) * scale);
    canvas.height = Math.ceil((bottom - top) * scale);
    const c = canvas.getContext("2d")!;
    c.translate(-left * scale, -top * scale);
    write(c, laid, lookFor(pin, lettering, this.marked.includes(pin.id)), scale);
    const map = new THREE.CanvasTexture(canvas);
    Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
    return map;
  }

  /** Lays a name over the land where it stands now. */
  private put({ pin, lettering, laid, mesh, columns, middle }: Shown) {
    const { wide, deep } = this.ground.size();
    const { u, v } = middleOf(pin, lettering);
    const at = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const turn = (lettering.turn * Math.PI) / 180;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const highest: number[] = [];
    for (let i = 0; i < columns; i++) {
      let most = 0;
      for (let k = 0; k < ROWS; k++) {
        const { x, y } = placed(laid, i / (columns - 1), k);
        const [px, pz] = [(u - 0.5) * wide + (x * cos - y * sin) * LONG, (v - 0.5) * deep + (x * sin + y * cos) * LONG];
        at.setXYZ(i * ROWS + k, px, 0, pz);
        most = Math.max(most, this.ground.height(px / wide + 0.5, pz / deep + 0.5));
      }
      highest.push(most);
    }
    const reach = Math.max(1, Math.round((laid.type * 0.7) / (laid.long / columns)));
    level(highest, reach).forEach((y, i) => {
      for (let k = 0; k < ROWS; k++) at.setY(i * ROWS + k, y + LIFT);
    });
    at.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
    const n = (columns >> 1) * ROWS + (ROWS >> 1);
    middle.set(at.getX(n), at.getY(n), at.getZ(n));
  }

  /** After the ground changed. */
  settle() {
    for (const shown of this.shown.values()) this.put(shown);
  }

  /** Shows a name with its middle there, before that is kept. */
  move(id: string, to: { u: number; v: number }) {
    const shown = this.shown.get(id);
    if (!shown) return;
    const { u, v } = middleOf(shown.pin, { ...shown.lettering, dx: 0, dy: 0 });
    shown.lettering = { ...shown.lettering, dx: (to.u - u) * 1e6, dy: (to.v - v) * 1e6 };
    this.put(shown);
    this.ground.changed();
  }

  /** Which names are seen from here, and how strongly. `high` is the height of the window. */
  look(camera: THREE.PerspectiveCamera, high: number, isShown: (pin: Pin) => boolean) {
    const unit = high / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (const [id, { pin, laid, mesh, middle }] of this.shown) {
      const held = id === this.held;
      const strong = held ? 1 : strength((laid.type * 0.7 * LONG * unit) / camera.position.distanceTo(middle), high);
      mesh.visible = held || (strong > 0 && isShown(pin));
      mesh.material.opacity = strong;
    }
  }

  /** The names that a ray meets before it has gone `far`, the nearest first. */
  under(ray: THREE.Raycaster, far: number): { pin: string; opacity: number }[] {
    const seen = [...this.shown.values()].filter((s) => s.mesh.visible);
    const met = ray.intersectObjects(seen.map((s) => s.mesh), false).filter((m) => m.distance < far);
    return met.map(({ object }) => seen.find((s) => s.mesh === object)!).map(({ pin, mesh }) => ({ pin: pin.id, opacity: mesh.material.opacity }));
  }

  get isEmpty() {
    return !this.shown.size;
  }

  /** What is shown, for the self-test. */
  get now() {
    return [...this.shown.values()].map(({ pin, mesh, middle }) => ({ pin: pin.id, visible: mesh.visible, opacity: mesh.material.opacity, middle }));
  }

  close() {
    this.closed = true;
    for (const id of [...this.shown.keys()]) this.forget(id);
  }
}

/** A point of a band, before the name is turned: `part` of the way along it, in row `k`. */
function placed({ at, across }: Laid, part: number, k: number, taller = TALLER) {
  const { x, y, angle } = at(part);
  // A little further at both ends, where the first and the last letter have their edges.
  const along = part === 0 ? -across * 0.3 : part === 1 ? across * 0.3 : 0;
  const side = ((2 * k) / (ROWS - 1) - 1) * across * taller;
  return { x: x + along * Math.cos(angle) - side * Math.sin(angle), y: y + along * Math.sin(angle) + side * Math.cos(angle) };
}

/** Smooth heights that are nowhere below the given ones. */
function level(heights: number[], reach: number): number[] {
  const around = (of: number[], what: (part: number[]) => number) => of.map((_, i) => what(of.slice(Math.max(0, i - reach), i + reach + 1)));
  const highest = around(heights, (part) => Math.max(...part));
  return around(highest, (part) => part.reduce((sum, h) => sum + h, 0) / part.length);
}
