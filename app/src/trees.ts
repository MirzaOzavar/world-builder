// The groups of trees that forests on a map in 3D are made of, in each of their styles.
import * as THREE from "three";
import { broad, coarsely, dice, finish, fir, part, rope, stuff, type Part, type Point } from "./shapes";
import type { Styles } from "./styles";
import type { Dress } from "./thing-styles";

export type ForestStyle = Styles["forest"];
type Tree = { x: number; z: number; height: number; leafy: boolean; color: THREE.Color; seed: number };

/** How many different groups of trees there are of each style. */
export const GROVES = 3;

/** The snow is not in the shapes, and neither are the lines of an old map. */
export const DRESS_OF: Partial<Record<ForestStyle, Dress>> = { snow: "snow", old: "outlined" };

const [AUTUMN, AUTUMN_FIR] = [[0xb8541c, 0xc9761f, 0xd39a2a, 0x9c3420, 0xc0861f, 0x86752c], 0x3d5a30];
const [CLEAR_LEAVES, CLEAR_FIRS] = [[0x63b83a, 0x7cc944, 0x4fa53c], [0x2f9152, 0x278048, 0x3a9f58]];
const [DEAD, INK, PAPER] = [[0x4a4148, 0x5c5050], 0x3b2716, 0xe2cf9f];

const stands = new Map<number, Tree[]>();
/** The trees of a group, by the numbers that `gone` in surfaces.ts goes by. The same ones
 * stand in each style, so a forest keeps its form when the style changes. */
export function treesOf(kind: number): readonly Readonly<Tree>[] {
  if (!stands.has(kind)) stands.set(kind, standing(kind));
  return stands.get(kind)!;
}

function standing(kind: number): Tree[] {
  const next = dice(7 + kind * 100);
  const trees: Tree[] = [];
  for (let tries = 0; trees.length < 14 && tries < 1500; tries++) {
    const [angle, away] = [next() * 2 * Math.PI, 0.132 * Math.sqrt(next())];
    const [x, z] = [Math.cos(angle) * away, Math.sin(angle) * away];
    const leafy = next() < [0.1, 0.45, 0.8][kind % 3];
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < (leafy || t.leafy ? 0.05 : 0.043))) continue;
    const color = new THREE.Color().setHSL(leafy ? 0.215 + next() * 0.075 : 0.29 + next() * 0.07, leafy ? 0.36 : 0.24 + next() * 0.1, leafy ? 0.27 + next() * 0.07 : 0.23 + next() * 0.06, THREE.SRGBColorSpace);
    trees.push({ x, z, leafy, color, height: leafy ? 0.078 + next() * 0.03 : 0.09 + next() * 0.055, seed: 1 + Math.floor(next() * 9999) });
  }
  return trees;
}

/** The same tree in the colors of a style. */
function dyed(tree: Tree, style: ForestStyle): Tree {
  const luck = dice(tree.seed + 5)();
  const one = (colors: number[]) => new THREE.Color(colors[Math.floor(luck * colors.length)]);
  if (style === "cartoon") return { ...tree, color: one(tree.leafy ? CLEAR_LEAVES : CLEAR_FIRS) };
  if (style === "dead") return { ...tree, color: one(DEAD) };
  if (style === "old") return { ...tree, color: new THREE.Color(PAPER) };
  if (style !== "autumn") return tree;
  // Most trees have leaves then, and a few firs stay green between them.
  if (!tree.leafy && luck <= 0.22) return { ...tree, color: new THREE.Color(AUTUMN_FIR) };
  return { ...tree, leafy: true, height: Math.min(tree.height, 0.105), color: one(AUTUMN) };
}

const usual = ({ x, z, height, leafy, color, seed }: Tree, fine: boolean): Part[] =>
  leafy ? broad(x, z, height, color, seed, fine ? 15 : 6) : fir(x, z, height, color, seed, fine ? 7 : 4, fine ? 7 : 5);

/** Round crowns and firs of three soft cones. */
function cartoon({ x, z, height, leafy, color, seed }: Tree, fine: boolean): Part[] {
  const trunk = part(new THREE.CylinderGeometry(height * 0.05, height * 0.075, height * 0.5, 6, 1, true), stuff("plain", 0x8a5a34), { x, y: height * 0.2, z, smooth: 1, light: () => 0.8 });
  if (leafy) {
    const turn = dice(seed)() * 6;
    const crown = (radius: number, y: number, away: number, angle: number) =>
      part(new THREE.IcosahedronGeometry(radius * height, fine ? 2 : 1).scale(1, 0.9, 1), stuff("plain", color), {
        x: x + away * height * Math.cos(angle),
        y: y * height,
        z: z + away * height * Math.sin(angle),
        smooth: 3,
        light: (_, at) => 0.55 + 0.45 * Math.min(1, Math.max(0, at / (height * 0.3) + 0.5)),
        bend: () => 0.1,
      });
    return [trunk, crown(0.36, 0.72, 0, 0), crown(0.25, 0.58, 0.24, turn), crown(0.23, 0.62, 0.25, turn + 0.6 + Math.PI)];
  }
  const tall = height * 0.92;
  const cones = [0, 1, 2].map((n) => {
    const [radius, high] = [tall * (0.32 - 0.075 * n), tall * 0.44];
    const outline: [number, number][] = [[0.0001, -high * 0.42], [radius * 0.8, -high * 0.5], [radius, -high * 0.42], [radius * 0.94, -high * 0.3], [radius * 0.12, high * 0.46], [0.0001, high * 0.5]];
    const shape = new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), fine ? 12 : 7);
    return part(shape, stuff("plain", color.clone().multiplyScalar(0.85 + 0.17 * n)), {
      x,
      y: tall * (0.4 + 0.235 * n),
      z,
      smooth: 0.9,
      light: (_, y) => 0.62 + 0.38 * Math.min(1, Math.max(0, y / high + 0.6)),
      bend: () => 0.08,
    });
  });
  return [trunk, ...cones];
}

/** A bare trunk with bare branches. */
function dead({ x, z, height, color, seed }: Tree, fine: boolean): Part[] {
  const next = dice(seed);
  next();
  const bark = stuff("bark", color);
  const tall = height * 0.95;
  const lean = (next() - 0.5) * 0.3;
  const along = (t: number): Point => [x + lean * tall * t * t, tall * t, z + 0.12 * tall * Math.sin(t * 4 + seed)];
  const parts = [rope([[x, -0.02, z], along(0.35), along(0.7), along(1)], height * 0.045, bark, fine ? 5 : 3, height * 0.008)];
  for (let i = 0; i < 9; i++) {
    const t = 0.32 + 0.066 * i;
    const angle = i * 2.4 + next();
    const long = tall * (0.46 - 0.3 * t) * (0.8 + 0.4 * next());
    const from = along(t);
    const point = (turn: number, away: number, up: number): Point => [from[0] + Math.cos(turn) * long * away, from[1] + long * up, from[2] + Math.sin(turn) * long * away];
    const middle = point(angle, 0.55, 0.2);
    parts.push(rope([from, middle, point(angle + 0.35, 1, 0.72)], height * 0.02, bark, 3, height * 0.005));
    if (!fine) continue;
    const twig: Point = [middle[0] + Math.cos(angle - 0.9) * long * 0.4, middle[1] + long * 0.35, middle[2] + Math.sin(angle - 0.9) * long * 0.4];
    parts.push(rope([middle, twig], height * 0.012, bark, 3, height * 0.004));
  }
  return parts;
}

/** Like the little trees on an old map: a pale shape, to which its dress adds a line. */
function old({ x, z, height, leafy, color }: Tree, fine: boolean): Part[] {
  const trunk = part(new THREE.CylinderGeometry(height * 0.05, height * 0.05, height * 0.5, 5, 1, true), stuff("plain", INK), { x, y: height * 0.2, z, light: () => 1 });
  const shape = leafy ? new THREE.IcosahedronGeometry(height * 0.38, fine ? 3 : 2) : new THREE.ConeGeometry(height * 0.3, height * 0.85, fine ? 12 : 8, 1);
  return [trunk, part(shape, stuff("plain", color), { x, y: height * (leafy ? 0.66 : 0.6), z, smooth: 1, light: () => 1 })];
}

const SHAPES: Partial<Record<ForestStyle, (tree: Tree, fine: boolean) => Part[]>> = { cartoon, dead, old };

/** From so far that a tree is only a few pixels wide. Darker below, as if there were branches. */
function simple({ x, z, height, leafy, color, seed }: Tree, style: ForestStyle): Part[] {
  const light = (_: number, y: number) => 0.75 + 0.6 * (y / height);
  // So few sides show less of the snow than the many small ones do from near.
  if (style === "snow") color = color.clone().lerp(new THREE.Color(0xe6edf4), 0.3);
  if (style === "dead") {
    // The trunk, and a few branches that go up from it.
    const thin = (radius: number, long: number, tilt: number, turn: number, y: number) =>
      part(new THREE.ConeGeometry(radius, long, 3, 1, true).translate(0, long / 2, 0).rotateZ(tilt).rotateY(turn), stuff("plain", color), { x, y, z, light: () => 0.8 });
    return [thin(height * 0.05, height * 0.95, 0, 0, 0), ...[0, 1, 2, 3].map((n) => thin(height * 0.035, height * 0.42, 0.95, seed + n * 1.7, height * (0.3 + 0.13 * n)))];
  }
  return [
    leafy
      ? part(new THREE.OctahedronGeometry(1, 0).scale(height * 0.4, height * 0.38, height * 0.4), stuff("plain", color), { x, y: height * 0.64, z, smooth: 1, light })
      : part(new THREE.ConeGeometry(height * 0.29, height * 0.9, 5, 1, true), stuff("plain", color), { x, y: height * 0.55, z, light: (_, y) => 0.7 + 0.6 * (y / height) }),
  ];
}

const PLAIN = stuff("plain", 0);
const shadowOf = ({ x, z, height, leafy }: Tree): Part =>
  leafy
    ? part(new THREE.IcosahedronGeometry(1, 0).scale(height * 0.36, height * 0.34, height * 0.36), PLAIN, { x, y: height * 0.64, z, light: () => 1 })
    : part(new THREE.ConeGeometry(height * 0.24, height * 0.88, 6, 1, true), PLAIN, { x, y: height * 0.55, z, light: () => 1 });

export type Grove = Record<"near" | "far" | "afar" | "shadow", THREE.BufferGeometry>;
const made = new Map<string, Grove>();

/** Some trees that are always drawn together: from near, from far, from so far that only
 * their shapes are seen, and as what throws their shadow. `kind` gives other ones. */
export function grove(kind: number, style: ForestStyle): Grove {
  const name = `${style} ${kind}`;
  if (!made.has(name)) made.set(name, newGrove(kind, style));
  return made.get(name)!;
}

function newGrove(kind: number, style: ForestStyle): Grove {
  const trees = treesOf(kind).map((tree) => dyed(tree, style));
  const shape = SHAPES[style] ?? usual;
  const far = coarsely(() => together(trees.map((tree) => shape(tree, false))));
  return {
    near: together(trees.map((tree) => shape(tree, true))),
    far,
    afar: together(trees.map((tree) => simple(tree, style))),
    // Light falls between bare branches.
    shadow: style === "dead" ? far : together(trees.map((tree) => [shadowOf(tree)])),
  };
}

/** One shape in which each corner knows the number of its tree. */
function together(trees: Part[][]): THREE.BufferGeometry {
  const numbers = trees.flatMap((parts, tree) => parts.flatMap((p) => new Array<number>(p.getAttribute("position").count).fill(tree)));
  return finish(trees.flat()).setAttribute("tree", new THREE.BufferAttribute(new Float32Array(numbers), 1));
}
