// The small models that stand on a map in 3D. Each is one shape, however many
// parts it has, so all copies of it are drawn at once.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Building } from "./buildings";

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
const [WOOD, CLOTH, ROCK, LEAVES] = [0x6b4a2c, 0xd9c9a3, 0x6d6862, 0x3f6b2f];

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
/** A bar from one point to another. */
const bar = (from: [number, number, number], to: [number, number, number], thick: number, color: number) => {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const shape = box(thick, thick, a.distanceTo(b));
  shape.lookAt(b.clone().sub(a));
  const { x, y, z } = a.add(b).divideScalar(2);
  return part(shape, color, { x, y, z });
};
const rock = (x: number, z: number, size: number, color = ROCK, y = size * 0.2) =>
  part(new THREE.DodecahedronGeometry(size).scale(1, 0.85, 1), color, { x, y, z, turn: x * 40 + z * 70 });
const tent = (x: number, z: number, size: number, turn: number, color = CLOTH) =>
  part(cone(size, size * 1.25, 4), color, { x, y: size * 0.6, z, turn });
/** Two posts and what lies on them. */
const gate = (wide: number, height: number, thick: number, color: number, y = 0) => [
  ...[-1, 1].map((side) => part(box(thick, height + 0.04, thick), color, { x: (side * wide) / 2, y: height / 2 - 0.02 + y })),
  part(box(wide + thick * 1.8, thick, thick * 1.1), color, { y: height + thick / 2 + y }),
];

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
  city: () => [
    ...wall(10, 0.27, 0.06, STONE),
    ...around(10, 0.27, (x, z) => tower(x, z, 0.023, 0.105, STONE, SLATE)),
    ...around(9, 0.19, (x, z, angle) => house(x, z, 0.046, angle, 0x9a3d2b), 0.2),
    ...around(5, 0.105, (x, z, angle) => house(x, z, 0.054, angle + 0.4), 0.5),
    ...tower(-0.02, 0, 0.04, 0.29, STONE, BLUE),
    ...tower(0.06, 0.03, 0.026, 0.2, STONE, BLUE),
  ],
  tower: () => [
    part(cylinder(0.058, 0.25, 10), STONE, { y: 0.1 }),
    part(cylinder(0.075, 0.035, 10), DARK, { y: 0.235 }),
    ...around(8, 0.068, (x, z, angle) => [part(box(0.02, 0.03, 0.028), DARK, { x, y: 0.265, z, turn: -angle })]),
    part(cone(0.055, 0.09, 10), SLATE, { y: 0.295 }),
  ],
  harbour: () => [
    ...house(-0.1, -0.09, 0.052, 0.1),
    ...house(0.02, -0.11, 0.05, -0.2, 0x9a3d2b),
    ...house(0.13, -0.08, 0.046, 0.3, 0x8d3a2a),
    part(box(0.36, 0.05, 0.05), STONE, { y: 0.005, z: -0.02 }),
    ...[-0.1, 0.08].flatMap((x) => [
      part(box(0.035, 0.014, 0.2), WOOD, { x, y: 0.035, z: 0.1 }),
      ...[0.06, 0.12, 0.18].map((z) => part(box(0.042, 0.09, 0.012), WOOD, { x, z })),
    ]),
    ...boat(-0.01, 0.12, 0.55),
  ],
  lighthouse: () => [
    rock(-0.05, 0.03, 0.07),
    rock(0.05, -0.03, 0.065),
    part(new THREE.CylinderGeometry(0.036, 0.05, 0.12, 12, 1, true), 0xe8e2d4, { y: 0.09 }),
    part(new THREE.CylinderGeometry(0.03, 0.036, 0.06, 12, 1, true), 0xb23a2c, { y: 0.18 }),
    part(new THREE.CylinderGeometry(0.026, 0.03, 0.05, 12, 1, true), 0xe8e2d4, { y: 0.235 }),
    part(new THREE.CylinderGeometry(0.04, 0.04, 0.01, 12), DARK, { y: 0.262 }),
    part(new THREE.CylinderGeometry(0.02, 0.02, 0.035, 8), 0xffd36b, { y: 0.284 }),
    part(cone(0.034, 0.035, 12), 0xb23a2c, { y: 0.318 }),
  ],
  farm: () => [
    ...[0, 1, 2].map((i) => part(box(0.055, 0.03, 0.2), [0xc9a94a, 0x7d8f3a, 0xb8923c][i], { x: 0.05 + i * 0.06, y: 0, z: 0.05 })),
    ...house(0.08, -0.12, 0.05, 1.5),
    part(new THREE.CylinderGeometry(0.036, 0.055, 0.19, 8, 1, true), PLASTER, { x: -0.09, y: 0.075, z: -0.02 }),
    part(cone(0.048, 0.055, 8), TILES, { x: -0.09, y: 0.195, z: -0.02 }),
    ...[-1, 1].map((side) => bar([-0.09 - 0.085, 0.165 - side * 0.085, 0.035], [-0.09 + 0.085, 0.165 + side * 0.085, 0.035], 0.012, 0xe8dcc0)),
  ],
  camp: () => [
    tent(-0.08, -0.03, 0.075, 0.3),
    tent(0.07, -0.06, 0.062, 1, 0xc4a873),
    tent(0.05, 0.08, 0.055, 0.1, 0xb5553c),
    ...around(5, 0.022, (x, z) => [part(box(0.014, 0.02, 0.014), DARK, { x: x - 0.03, y: 0.008, z: z + 0.07 })]),
    part(cone(0.013, 0.035, 5), 0xf08a2c, { x: -0.03, y: 0.022, z: 0.07 }),
    part(box(0.007, 0.2, 0.007), WOOD, { x: 0, y: 0.09, z: -0.09 }),
    part(box(0.06, 0.035, 0.004), 0xa8322c, { x: 0.032, y: 0.17, z: -0.09 }),
  ],
  mine: () => [
    ...hollow(),
    ...[-0.045, 0.045].map((x) => bar([x, -0.02, 0.105], [x, 0.09, 0.105], 0.017, WOOD)),
    bar([-0.06, 0.095, 0.105], [0.06, 0.095, 0.105], 0.02, WOOD),
    ...[-0.018, 0.018].map((x) => part(box(0.006, 0.02, 0.16), DARK, { x, y: 0.004, z: 0.18 })),
    part(box(0.052, 0.035, 0.06), WOOD, { y: 0.035, z: 0.19 }),
    part(box(0.04, 0.015, 0.046), 0xd6a53a, { y: 0.055, z: 0.19 }),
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
  cave: () => hollow(),
  bridge: () => [
    // The road rises to the middle, over two arches.
    ...[-1, 1].map((side) => bar([side * 0.23, 0.02, 0], [side * 0.075, 0.085, 0], 0.03, STONE)).map((p) => p.scale(1, 1, 2.6)),
    part(box(0.17, 0.03, 0.078), STONE, { y: 0.09 }),
    ...[-0.075, 0.075].map((x) => part(box(0.04, 0.12, 0.09), DARK, { x, y: 0.02 })),
    ...[-0.21, 0.21].map((x) => part(box(0.05, 0.09, 0.1), DARK, { x, y: 0 })),
    ...[-1, 1].map((side) => part(box(0.17, 0.02, 0.01), PALE, { y: 0.113, z: side * 0.036 })),
  ],
  stones: () => [
    ...around(5, 0.12, (x, z, angle) =>
      gate(0.07, 0.11, 0.028, 0x8f8b84).map((p) => p.rotateY(Math.PI / 2 - angle).translate(x, 0, z)),
    ),
    part(box(0.07, 0.04, 0.045), 0x7d7973, { y: 0.01, turn: 0.4 }),
  ],
  tree: () => [
    part(new THREE.CylinderGeometry(0.02, 0.036, 0.17, 7, 1, true), WOOD, { y: 0.06 }),
    ...around(5, 0.07, (x, z, angle) => [rock(x, z, 0.062, angle > 3 ? LEAVES : 0x4c7a38, 0.17 + 0.02 * Math.sin(angle * 2))]),
    rock(0, 0, 0.085, 0x568642, 0.225),
  ],
  ship: () => boat(0, 0, 1.25),
  portal: () => [
    part(new THREE.CylinderGeometry(0.13, 0.14, 0.05, 10), DARK, { y: 0 }),
    // A ring of stones that shines inside.
    part(new THREE.TorusGeometry(0.1, 0.02, 6, 14), 0x8f8b84, { y: 0.135 }),
    part(new THREE.CircleGeometry(0.088, 18), 0x7fd4ff, { y: 0.135 }),
    ...[-1, 1].map((side) => part(cone(0.018, 0.06, 5), 0x8f8b84, { x: side * 0.115, y: 0.05, z: 0.03 })),
  ],
  grave: () => [
    part(box(0.11, 0.1, 0.13), STONE, { x: -0.03, y: 0.03, z: -0.04 }),
    part(cone(0.1, 0.06, 4), SLATE, { x: -0.03, y: 0.11, z: -0.04, turn: QUARTER }),
    part(box(0.035, 0.06, 0.006), DARK, { x: -0.03, y: 0.03, z: 0.028 }),
    ...[[-0.11, 0.09], [-0.03, 0.11], [0.05, 0.1], [0.09, 0.02], [0.1, -0.07]].flatMap(([x, z]) => [
      part(box(0.03, 0.06, 0.011), PALE, { x, y: 0.012, z }),
    ]),
  ],
};
/** A small hill with an opening. */
function hollow() {
  return [
    rock(0, -0.02, 0.13),
    rock(-0.1, 0.0, 0.085, 0x77726b),
    rock(0.1, -0.01, 0.09, 0x635f59),
    part(new THREE.CircleGeometry(0.052, 12).scale(1, 1.35, 1), 0x14100d, { y: 0.02, z: 0.112 }),
    ...[[-0.06, 0.02], [0.062, 0.022]].map(([x, size]) => rock(x, 0.12, size + 0.012, 0x77726b)),
  ];
}
function boat(x: number, z: number, size: number) {
  const hull = new THREE.CylinderGeometry(0.05, 0.026, 0.045, 8).scale(1, 1, 2.3);
  return [
    part(hull, WOOD, { y: 0.022 }),
    part(box(0.007, 0.19, 0.007), 0x4a3520, { y: 0.13 }),
    part(new THREE.CylinderGeometry(0.075, 0.075, 0.11, 8, 1, true, -0.65, 1.3), CLOTH, { y: 0.15, z: -0.055 }),
    part(box(0.004, 0.018, 0.035), 0xa8322c, { y: 0.217, z: 0.018 }),
  ].map((p) => p.scale(size, size, size).translate(x, 0, z));
}
export const ALL_BUILDINGS = Object.keys(SHAPES) as Building[];
export const building = (kind: Building) => mergeGeometries(SHAPES[kind]());

/** How high the pin of each is above the ground. */
export const TALL: Record<Building, number> = {
  village: 0.1, town: 0.28, city: 0.38, castle: 0.36, tower: 0.33, harbour: 0.12, lighthouse: 0.33, farm: 0.24, camp: 0.19,
  mine: 0.14, temple: 0.2, ruin: 0.12, cave: 0.14, bridge: 0.12, stones: 0.14, tree: 0.3, ship: 0.28, portal: 0.25, grave: 0.14,
};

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
