// The small models that stand on a map in 3D. Each is one shape, however many
// parts it has, so all copies of it are drawn at once.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Sign } from "./look";

type Place = { x?: number; y?: number; z?: number; turn?: number };

/** One part in one color. The feet of all parts are a little below the ground,
 * because it is seldom level. */
function part(shape: THREE.BufferGeometry, color: THREE.ColorRepresentation, { x = 0, y = 0, z = 0, turn = 0 }: Place = {}) {
  const flat = shape.index ? shape.toNonIndexed() : shape;
  flat.rotateY(turn);
  flat.translate(x, y, z);
  flat.deleteAttribute("uv");
  flat.computeVertexNormals();
  const { r, g, b } = new THREE.Color(color);
  const colors = new Float32Array(flat.getAttribute("position").count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return flat;
}

const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cone = (radius: number, height: number, sides: number) => new THREE.ConeGeometry(radius, height, sides, 1, true);
const cylinder = (radius: number, height: number, sides: number) =>
  new THREE.CylinderGeometry(radius, radius * 1.08, height, sides, 1, true);

const [PLASTER, STONE, DARK, PALE] = [0xcbb893, 0xb9ab93, 0x7d7973, 0xd8d0be];
const [TILES, SLATE, BLUE] = [0xa8452f, 0x3d4048, 0x3f4a7a];

const house = (x: number, z: number, size: number, turn: number, roof = TILES) => [
  part(box(size, size * 1.6, size * 1.3), PLASTER, { x, y: size * 0.3, z, turn }),
  part(cone(size * 1.02, size * 0.8, 4), roof, { x, y: size * 1.5, z, turn: turn + Math.PI / 4 }),
];
const tower = (x: number, z: number, radius: number, height: number, walls: number, roof: number) => [
  part(cylinder(radius, height + 0.06, 8), walls, { x, y: height / 2 - 0.03, z }),
  part(cone(radius * 1.45, radius * 2.6, 8), roof, { x, y: height + radius * 1.3, z }),
];
const around = (count: number, radius: number, each: (x: number, z: number, angle: number) => THREE.BufferGeometry[], from = 0) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * 2 * Math.PI + from;
    return each(Math.cos(angle) * radius, Math.sin(angle) * radius, angle);
  }).flat();
const wall = (sides: number, radius: number, height: number, color: number, from = 0) => {
  const [length, middle] = [2 * radius * Math.sin(Math.PI / sides), radius * Math.cos(Math.PI / sides)];
  const place = (x: number, z: number, angle: number) => [
    part(box(length, height + 0.06, 0.025), color, { x, y: height / 2 - 0.03, z, turn: Math.PI / 2 - angle }),
  ];
  return around(sides, middle, place, from + Math.PI / sides);
};
const QUARTER = Math.PI / 4;

export type Building = "village" | "town" | "castle" | "temple" | "ruin";

/** What stands at a pin with this sign. At other pins nothing does. */
export const buildingOf = (sign: string) => BUILDINGS[sign as Sign];
const BUILDINGS: Partial<Record<Sign, Building>> = {
  settlement: "town",
  anchor: "town",
  village: "village",
  castle: "castle",
  temple: "temple",
  ruin: "ruin",
};

const SHAPES: Record<Building, () => THREE.BufferGeometry[]> = {
  village: () => [...house(-0.06, 0.03, 0.052, 0.3), ...house(0.05, 0.05, 0.046, -0.5, 0x8d3a2a), ...house(0.01, -0.07, 0.05, 1.1)],
  town: () => [
    ...wall(8, 0.19, 0.05, STONE),
    ...around(8, 0.19, (x, z) => tower(x, z, 0.02, 0.085, STONE, SLATE)),
    ...house(-0.1, 0.05, 0.05, 0.3),
    ...house(0.02, 0.11, 0.046, -0.4, 0x9a3d2b),
    ...house(0.11, 0.03, 0.05, 0.9),
    ...house(-0.05, -0.08, 0.046, 1.2, 0x8d3a2a),
    ...house(0.08, -0.08, 0.042, 0.1),
    ...tower(0, 0, 0.034, 0.21, STONE, BLUE),
  ],
  castle: () => [
    ...wall(4, 0.17, 0.09, DARK, QUARTER),
    ...around(4, 0.17, (x, z) => tower(x, z, 0.036, 0.15, DARK, SLATE), QUARTER),
    part(box(0.13, 0.22, 0.13), 0x8a857e, { y: 0.08 }),
    ...around(4, 0.09, (x, z) => tower(x, z, 0.018, 0.22, 0x8a857e, TILES), QUARTER),
    ...tower(0, 0, 0.04, 0.27, 0x8a857e, TILES),
  ],
  temple: () => [
    part(box(0.26, 0.09, 0.19), STONE, { y: -0.01 }),
    ...[-0.1, -0.05, 0, 0.05, 0.1].flatMap((x) =>
      [-0.07, 0.07].map((z) => part(cylinder(0.011, 0.11, 8), PALE, { x, y: 0.085, z })),
    ),
    part(box(0.24, 0.02, 0.17), PALE, { y: 0.145 }),
    // A roof with two slopes.
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.25, 3, 1).rotateX(Math.PI / 2).scale(1, 0.55, 1).rotateY(Math.PI / 2), 0x9b8f7a, { y: 0.18 }),
  ],
  ruin: () => [
    part(cylinder(0.05, 0.16, 8), DARK, { x: -0.06, y: 0.04 }),
    part(box(0.13, 0.13, 0.025), DARK, { x: 0.06, y: 0.02, z: 0.06, turn: 0.2 }),
    part(box(0.025, 0.1, 0.12), DARK, { x: 0.11, z: -0.02, turn: 0.1 }),
    ...[0, 1, 2, 3].map((i) => part(box(0.03, 0.03, 0.03), DARK, { x: 0.04 * i - 0.05, y: 0.005, z: -0.08 + 0.02 * (i % 2), turn: i })),
  ],
};
export const building = (kind: Building) => mergeGeometries(SHAPES[kind]());

/** How high the pin of each is above the ground. */
export const TALL: Record<Building, number> = { village: 0.1, town: 0.28, castle: 0.36, temple: 0.2, ruin: 0.12 };

/** Some trees that are always drawn together. `kind` gives other ones. */
export function grove(kind: number) {
  let chance = 7 + kind * 1000;
  const next = () => (chance = (chance * 16807) % 2147483647) / 2147483647;
  const trees: [number, number][] = [];
  const parts = [];
  for (let tries = 0; trees.length < 13 && tries < 900; tries++) {
    const [angle, away] = [next() * 2 * Math.PI, 0.125 * Math.sqrt(next())];
    const [x, z] = [Math.cos(angle) * away, Math.sin(angle) * away];
    if (trees.some((t) => Math.hypot(t[0] - x, t[1] - z) < 0.046)) continue;
    trees.push([x, z]);
    const height = 0.075 + next() * 0.045;
    const green = new THREE.Color().setHSL(0.27 + next() * 0.07, 0.34 + next() * 0.12, 0.18 + next() * 0.08);
    // The foot goes a little into the ground.
    parts.push(
      part(cylinder(0.006, 0.07, 4), 0x4a3520, { x, y: -0.012, z }),
      part(cone(0.031, height * 0.75, 6), green.clone().multiplyScalar(0.82), { x, y: 0.006 + height * 0.37, z, turn: next() }),
      part(cone(0.022, height * 0.6, 6), green, { x, y: 0.012 + height * 0.78, z, turn: next() }),
    );
  }
  return mergeGeometries(parts);
}
