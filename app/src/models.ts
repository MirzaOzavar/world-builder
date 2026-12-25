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
const [THATCH, BONE, BRONZE] = [0xb89a5a, 0xe4dac2, 0x5f8a7c];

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
const round = (top: number, bottom: number, height: number, sides: number) => new THREE.CylinderGeometry(top, bottom, height, sides, 1, true);
/** The upper half of a ball. */
const half = (radius: number, sides = 12) => new THREE.SphereGeometry(radius, sides, 5, 0, 2 * Math.PI, 0, Math.PI / 2);
/** A roof with two slopes, on the height `y`. Its ridge goes along x. */
const gable = (long: number, wide: number, height: number, color: number, { x = 0, y = 0, z = 0 }: Place, turn = 0) => {
  // Three corners of a circle: one above, two at the foot, 1.5 radii lower.
  const shape = new THREE.CylinderGeometry(1, 1, long, 3, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
  shape.computeBoundingBox();
  const { min, max } = shape.boundingBox!;
  shape.translate(0, -min.y, 0).scale(1, height / (max.y - min.y), wide / (max.z - min.z));
  return part(shape, color, { x, y, z, turn });
};
const hut = (x: number, z: number, long: number, wide: number, turn: number, walls: number, roof: number) => [
  part(box(long, wide * 0.85, wide), walls, { x, y: wide * 0.3, z, turn }),
  gable(long * 1.12, wide * 1.25, wide * 0.6, roof, { x, y: wide * 0.7, z }, turn),
];
const spike = (x: number, z: number, radius: number, height: number, leanX: number, leanZ: number, color: number) =>
  part(cone(radius, height, 5).translate(0, height / 2 - 0.02, 0).rotateZ(leanX).rotateX(-leanZ), color, { x, z });
const palm = (x: number, z: number, height: number, lean: number) => {
  const top: [number, number, number] = [x + lean * height, height, z];
  const leaves = Array.from({ length: 6 }, (_, i) => {
    const [a, b] = [Math.cos(i * 1.05), Math.sin(i * 1.05)];
    const mid: [number, number, number] = [top[0] + a * 0.045, height + 0.012, z + b * 0.045];
    const tip: [number, number, number] = [top[0] + a * 0.085, height - 0.025, z + b * 0.085];
    return [bar(top, mid, 0.014, 0x4c8a3a), bar(mid, tip, 0.011, 0x3f7a34)];
  });
  return [bar([x, -0.01, z], top, 0.014, 0x8a6a44), ...leaves.flat()];
};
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
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.25, 3, 1).rotateX(-Math.PI / 2).scale(1, 0.55, 1).rotateY(Math.PI / 2), 0x9b8f7a, { y: 0.18 }),
  ],
  ruin: () => [
    part(cylinder(0.05, 0.16, 8), DARK, { x: -0.06, y: 0.04 }),
    part(box(0.13, 0.13, 0.025), DARK, { x: 0.06, y: 0.02, z: 0.06, turn: 0.2 }),
    part(box(0.025, 0.1, 0.12), DARK, { x: 0.11, z: -0.02, turn: 0.1 }),
    ...[0, 1, 2, 3].map((i) => part(box(0.03, 0.03, 0.03), DARK, { x: 0.04 * i - 0.05, y: 0.005, z: -0.08 + 0.02 * (i % 2), turn: i })),
  ],
  palace: () => [
    part(box(0.38, 0.05, 0.24), PALE, { y: 0 }),
    part(box(0.2, 0.15, 0.13), 0xe6dcc6, { y: 0.09 }),
    ...[-1, 1].flatMap((side) => [
      part(box(0.1, 0.11, 0.17), 0xe6dcc6, { x: side * 0.14, y: 0.07 }),
      ...tower(side * 0.17, 0.09, 0.024, 0.19, PALE, BLUE),
      part(cone(0.09, 0.05, 4), BLUE, { x: side * 0.14, y: 0.15, turn: QUARTER }),
    ]),
    part(half(0.062), 0xd9a93a, { y: 0.165 }),
    part(cone(0.008, 0.05, 5), 0xd9a93a, { y: 0.245 }),
    ...[-0.06, -0.02, 0.02, 0.06].map((x) => part(cylinder(0.008, 0.1, 6), PALE, { x, y: 0.07, z: 0.075 })),
  ],
  fort: () => [
    ...around(28, 0.18, (x, z) => [
      part(cylinder(0.02, 0.1, 5), WOOD, { x, y: 0.03, z }),
      part(cone(0.021, 0.03, 5), 0x8a6440, { x, y: 0.095, z }),
    ]),
    ...[-1, 1].flatMap((side) => [
      ...[-1, 1].flatMap((a) => [-1, 1].map((b) => bar([side * 0.13 + a * 0.03, -0.02, side * 0.1 + b * 0.03], [side * 0.13 + a * 0.024, 0.17, side * 0.1 + b * 0.024], 0.011, WOOD))),
      part(box(0.08, 0.035, 0.08), 0x8a6440, { x: side * 0.13, y: 0.17, z: side * 0.1 }),
      part(cone(0.066, 0.05, 4), THATCH, { x: side * 0.13, y: 0.225, z: side * 0.1, turn: QUARTER }),
    ]),
    ...hut(0.03, -0.05, 0.1, 0.075, 0.2, WOOD, THATCH),
    ...hut(-0.05, 0.06, 0.08, 0.06, 1.3, WOOD, THATCH),
  ],
  cabin: () => [
    ...hut(0, 0, 0.16, 0.12, 0.3, WOOD, 0x4d5a3a),
    part(box(0.028, 0.15, 0.028), STONE, { x: 0.05, y: 0.09, z: -0.045 }),
    part(box(0.03, 0.06, 0.006), 0x2c1d10, { x: 0.018, y: 0.025, z: 0.062, turn: 0.3 }),
    part(cone(0.045, 0.15, 6), 0x2f5530, { x: 0.13, y: 0.1, z: 0.01 }),
    part(cone(0.037, 0.12, 6), 0x3a6638, { x: -0.13, y: 0.08, z: -0.04 }),
  ],
  inn: () => [
    part(box(0.17, 0.08, 0.13), STONE, { y: 0.02 }),
    part(box(0.19, 0.07, 0.15), PLASTER, { y: 0.095 }),
    ...[-0.09, -0.03, 0.03, 0.09].map((x) => part(box(0.01, 0.07, 0.156), WOOD, { x, y: 0.095 })),
    gable(0.21, 0.17, 0.09, TILES, { y: 0.13 }),
    part(box(0.028, 0.08, 0.028), STONE, { x: -0.06, y: 0.2, z: -0.03 }),
    bar([0.12, -0.02, 0.09], [0.12, 0.11, 0.09], 0.01, WOOD),
    bar([0.12, 0.105, 0.09], [0.17, 0.105, 0.09], 0.008, WOOD),
    part(box(0.036, 0.03, 0.006), 0xd9a93a, { x: 0.15, y: 0.08, z: 0.09 }),
  ],
  market: () => [
    ...[[-0.1, -0.05, 0.2, 0xb5432f], [0.09, -0.07, -0.2, 0x35618e], [0, 0.09, 0.05, 0xcf9a34]].flatMap(([x, z, turn, color]) => [
      part(box(0.1, 0.05, 0.05), WOOD, { x, y: 0.015, z, turn }),
      part(cone(0.088, 0.045, 4), color, { x, y: 0.125, z, turn: turn + QUARTER }),
      ...[-1, 1].flatMap((a) => [-1, 1].map((b) => part(box(0.007, 0.13, 0.007), WOOD, { x: x + a * 0.045, y: 0.045, z: z + b * 0.045 }))),
    ]),
    part(cylinder(0.022, 0.03, 8), 0x8a6440, { x: 0.13, y: 0.01, z: 0.05 }),
    part(cylinder(0.018, 0.03, 8), 0x8a6440, { x: -0.13, y: 0.01, z: 0.06 }),
  ],
  mage: () => [
    rock(0.03, 0.02, 0.08),
    rock(-0.05, -0.01, 0.07, 0x77726b),
    part(round(0.036, 0.055, 0.22, 8), 0x7a6f8f, { y: 0.13 }),
    part(round(0.062, 0.04, 0.03, 8), 0x5d5376, { y: 0.25 }),
    part(cylinder(0.052, 0.045, 8), 0x7a6f8f, { y: 0.285 }),
    part(cone(0.074, 0.14, 8), 0x3d2f73, { y: 0.375 }),
    part(new THREE.OctahedronGeometry(0.02), 0x8fe3ff, { y: 0.47 }),
    part(cylinder(0.02, 0.08, 6), 0x7a6f8f, { x: 0.066, y: 0.2 }),
    part(cone(0.03, 0.06, 6), 0x3d2f73, { x: 0.066, y: 0.27 }),
  ],
  library: () => [
    part(box(0.26, 0.05, 0.19), STONE, { y: 0 }),
    part(box(0.21, 0.12, 0.13), PLASTER, { y: 0.085 }),
    ...[-0.09, -0.03, 0.03, 0.09].map((x) => part(cylinder(0.01, 0.12, 7), PALE, { x, y: 0.085, z: 0.08 })),
    part(box(0.25, 0.02, 0.19), PALE, { y: 0.155 }),
    part(cylinder(0.062, 0.04, 12), PALE, { y: 0.185 }),
    part(half(0.062), 0x4f8f7f, { y: 0.205 }),
  ],
  arena: () => [
    ...around(16, 0.17, (x, z, angle) => [
      part(box(0.022, 0.13, 0.03), 0xcdb88f, { x, y: 0.045, z, turn: -angle }),
    ]),
    ...[0.012, 0.068, 0.12].map((y, i) => part(new THREE.CylinderGeometry(0.185 - i * 0.002, 0.185, 0.022, 20, 1, true), 0xd8c59c, { y })),
    part(new THREE.CylinderGeometry(0.17, 0.1, 0.1, 20, 1, true), 0xb39b70, { y: 0.075 }),
    part(new THREE.CircleGeometry(0.115, 20).rotateX(-Math.PI / 2), 0xe0c98f, { y: 0.03 }),
  ],
  smithy: () => [
    part(box(0.13, 0.1, 0.12), STONE, { x: -0.05, y: 0.03 }),
    gable(0.15, 0.15, 0.07, SLATE, { x: -0.05, y: 0.08 }),
    part(box(0.04, 0.17, 0.04), DARK, { x: -0.1, y: 0.11, z: -0.03 }),
    part(box(0.03, 0.01, 0.03), 0xf08a2c, { x: -0.1, y: 0.198, z: -0.03 }),
    ...[-0.05, 0.05].map((z) => bar([0.13, -0.02, z], [0.13, 0.08, z], 0.01, WOOD)),
    part(box(0.13, 0.01, 0.13), WOOD, { x: 0.075, y: 0.09 }),
    part(box(0.02, 0.035, 0.02), WOOD, { x: 0.08, y: 0.012, z: 0.02 }),
    part(box(0.05, 0.018, 0.022), 0x35373c, { x: 0.08, y: 0.038, z: 0.02 }),
  ],
  gate: () => [
    ...[-1, 1].flatMap((side) => [
      ...tower(side * 0.085, 0, 0.042, 0.17, STONE, SLATE),
      part(box(0.1, 0.1, 0.04), STONE, { x: side * 0.17, y: 0.03 }),
      ...[0.135, 0.17, 0.205].map((x) => part(box(0.018, 0.02, 0.042), STONE, { x: side * x, y: 0.09 })),
    ]),
    part(box(0.12, 0.05, 0.05), STONE, { y: 0.125 }),
    part(box(0.1, 0.12, 0.012), WOOD, { y: 0.045 }),
    ...[-0.03, 0, 0.03].map((x) => part(box(0.005, 0.12, 0.016), DARK, { x, y: 0.045 })),
  ],
  church: () => [
    part(box(0.1, 0.14, 0.25), STONE, { y: 0.05 }),
    gable(0.27, 0.12, 0.09, SLATE, { y: 0.12 }, Math.PI / 2),
    part(box(0.23, 0.12, 0.08), STONE, { y: 0.04, z: -0.04 }),
    gable(0.24, 0.1, 0.07, SLATE, { y: 0.1, z: -0.04 }),
    ...[-0.05, 0.05].flatMap((x) => [
      part(box(0.05, 0.25, 0.05), 0xc7baa1, { x, y: 0.105, z: 0.13 }),
      part(cone(0.037, 0.12, 4), SLATE, { x, y: 0.29, z: 0.13, turn: QUARTER }),
    ]),
    part(new THREE.CircleGeometry(0.02, 10), 0x5f8fd0, { y: 0.13, z: 0.128 }),
    part(box(0.03, 0.06, 0.006), WOOD, { y: 0.02, z: 0.128 }),
  ],
  pagoda: () => [
    part(box(0.2, 0.04, 0.2), STONE, { y: 0 }),
    ...[0, 1, 2, 3].flatMap((i) => [
      part(box(0.12 - i * 0.022, 0.065, 0.12 - i * 0.022), i % 2 ? 0xe2d3b0 : 0xa8322c, { y: 0.05 + i * 0.075 }),
      part(new THREE.CylinderGeometry(0.055 - i * 0.012, 0.135 - i * 0.022, 0.032, 4, 1, true), 0x2f4a45, { y: 0.092 + i * 0.075, turn: QUARTER }),
    ]),
    part(cone(0.01, 0.07, 5), 0xd9a93a, { y: 0.36 }),
  ],
  shrine: () => [
    ...[-0.075, 0.075].map((x) => part(cylinder(0.012, 0.2, 7), 0xc23b28, { x, y: 0.08 })),
    part(box(0.18, 0.014, 0.018), 0xc23b28, { y: 0.135 }),
    part(box(0.23, 0.02, 0.03), 0xc23b28, { y: 0.182 }),
    part(box(0.25, 0.01, 0.036), 0x2b2b30, { y: 0.197 }),
    ...[0, 1, 2].map((i) => part(box(0.09, 0.012, 0.03), STONE, { y: 0, z: 0.05 + i * 0.045 })),
    ...hut(0, -0.1, 0.09, 0.07, 0, 0xe2d3b0, 0x2f4a45),
  ],
  pyramid: () => [
    ...[0, 1, 2, 3, 4].map((i) => part(box(0.34 - i * 0.066, 0.05, 0.34 - i * 0.066), i % 2 ? 0xc9a964 : 0xd6b974, { y: 0.01 + i * 0.044 })),
    part(cone(0.046, 0.04, 4), 0xe9c95c, { y: 0.23, turn: QUARTER }),
    part(box(0.04, 0.06, 0.02), 0x3a2c18, { y: 0.02, z: 0.166 }),
  ],
  obelisk: () => [
    part(box(0.12, 0.05, 0.12), STONE, { y: 0 }),
    part(box(0.08, 0.03, 0.08), PALE, { y: 0.035 }),
    part(new THREE.CylinderGeometry(0.024, 0.038, 0.25, 4, 1, true), 0xcabfa8, { y: 0.17, turn: QUARTER }),
    part(cone(0.024, 0.035, 4), 0xe9c95c, { y: 0.312, turn: QUARTER }),
  ],
  statue: () => [
    part(box(0.13, 0.05, 0.13), DARK, { y: 0 }),
    part(box(0.09, 0.07, 0.09), STONE, { y: 0.055 }),
    part(round(0.018, 0.036, 0.11, 7), BRONZE, { y: 0.14 }),
    part(round(0.03, 0.022, 0.035, 7), BRONZE, { y: 0.205 }),
    part(new THREE.IcosahedronGeometry(0.019), BRONZE, { y: 0.24 }),
    bar([0.024, 0.205, 0], [0.07, 0.25, 0.01], 0.014, BRONZE),
    bar([0.07, 0.22, 0.01], [0.074, 0.34, 0.01], 0.007, 0xb9c4c2),
    bar([-0.024, 0.21, 0], [-0.045, 0.15, 0.02], 0.014, BRONZE),
  ],
  crystal: () => [
    rock(0.02, 0.02, 0.06),
    rock(-0.05, -0.02, 0.05, 0x77726b),
    ...[[0, 0, 0.04, 0.24, 0, 0], [0.07, 0.03, 0.028, 0.16, 0.45, 0], [-0.07, 0.02, 0.026, 0.15, -0.5, 0.1], [0.01, -0.07, 0.024, 0.14, 0.05, -0.45], [-0.02, 0.08, 0.02, 0.11, -0.1, 0.5]].flatMap(
      ([x, z, radius, height, lean, tip], i) => {
        const color = [0x7fc8ff, 0xb58cff, 0x7fe0e8, 0x9aa8ff, 0xd59cff][i];
        const at = (shape: THREE.BufferGeometry, y: number) => part(shape.translate(0, y, 0).rotateX(tip).rotateZ(-lean), color, { x, z });
        return [at(round(radius, radius * 0.7, height * 0.75, 6), height * 0.375), at(cone(radius, height * 0.3, 6), height * 0.9)];
      },
    ),
  ],
  volcano: () => [
    part(new THREE.CylinderGeometry(0.055, 0.21, 0.2, 9, 1, true), 0x4f4642, { y: 0.07 }),
    part(new THREE.CylinderGeometry(0.055, 0.02, 0.03, 9, 1, true), 0x2e2725, { y: 0.157 }),
    part(new THREE.CircleGeometry(0.046, 9).rotateX(-Math.PI / 2), 0xff7a26, { y: 0.155 }),
    ...[0.4, 2.3, 4.4].map((angle) => {
      const [x, z] = [Math.cos(angle), Math.sin(angle)];
      return bar([x * 0.056, 0.172, z * 0.056], [x * 0.15, 0.062, z * 0.15], 0.02, 0xf2591d);
    }),
    rock(0.01, 0, 0.035, 0x8d8782, 0.235),
    rock(0.04, 0.01, 0.045, 0x9c9691, 0.29),
  ],
  oasis: () => [
    part(new THREE.CylinderGeometry(0.17, 0.18, 0.03, 14), 0xdcc07c, { y: 0.0 }),
    part(new THREE.CircleGeometry(0.085, 14).rotateX(-Math.PI / 2), 0x3fa3b8, { x: 0.03, y: 0.018, z: 0.04 }),
    ...palm(-0.08, -0.04, 0.2, 0.25),
    ...palm(0.07, -0.09, 0.16, -0.2),
    ...palm(-0.1, 0.07, 0.13, 0.35),
  ],
  mushroom: () =>
    [[0, -0.02, 1, 0xb23a2c], [0.1, 0.05, 0.62, 0xc9762f], [-0.09, 0.06, 0.5, 0x8a4a9e]].flatMap(([x, z, size, color]) => [
      part(round(0.022 * size, 0.034 * size, 0.18 * size + 0.02, 8), 0xe8dcc0, { x, y: 0.08 * size, z }),
      part(half(0.1 * size, 10).scale(1, 0.75, 1), color, { x, y: 0.15 * size, z }),
      part(new THREE.CircleGeometry(0.1 * size, 10).rotateX(Math.PI / 2), 0xd9c6a2, { x, y: 0.15 * size, z }),
      ...[0.3, 1.7, 3, 4.6].map((angle) =>
        part(new THREE.IcosahedronGeometry(0.013 * size), 0xf4ead6, { x: x + Math.cos(angle) * 0.063 * size, y: 0.205 * size, z: z + Math.sin(angle) * 0.063 * size }),
      ),
    ]),
  bones: () => [
    bar([0, 0.115, -0.17], [0, 0.15, -0.02], 0.02, BONE),
    bar([0, 0.15, -0.02], [0, 0.11, 0.11], 0.02, BONE),
    ...[-0.13, -0.08, -0.03, 0.02, 0.07].flatMap((z, i) =>
      [-1, 1].flatMap((side) => {
        const wide = [0.05, 0.075, 0.085, 0.08, 0.055][i];
        return [bar([0, 0.135, z], [side * wide, 0.1, z], 0.012, BONE), bar([side * wide, 0.1, z], [side * wide * 0.85, -0.02, z], 0.011, BONE)];
      }),
    ),
    part(box(0.07, 0.055, 0.085), BONE, { y: 0.07, z: 0.17 }),
    part(box(0.045, 0.03, 0.05), BONE, { y: 0.05, z: 0.225 }),
    ...[-1, 1].flatMap((side) => [
      part(box(0.018, 0.02, 0.01), 0x2a241c, { x: side * 0.02, y: 0.078, z: 0.214 }),
      bar([side * 0.03, 0.09, 0.15], [side * 0.075, 0.15, 0.11], 0.011, BONE),
    ]),
  ],
  spring: () => [
    ...around(9, 0.11, (x, z, angle) => [rock(x, z, 0.036 + 0.01 * Math.sin(angle * 3), angle > 3 ? ROCK : 0x8a847c)]),
    part(new THREE.CircleGeometry(0.105, 14).rotateX(-Math.PI / 2), 0x4fc0c9, { y: 0.022 }),
    ...[[0.02, 0.01, 0.02, 0.07], [-0.02, -0.02, 0.026, 0.12], [0.03, -0.01, 0.02, 0.165]].map(([x, z, size, y]) => rock(x, z, size, 0xe6f2f4, y)),
  ],
  wreck: () => [
    // On its side, with a broken mast and open ribs.
    ...boat(0, 0, 1.1, false).map((p) => p.rotateZ(0.55).translate(0, 0.0, 0)),
    bar([0.0, 0.02, 0.0], [-0.09, 0.15, 0.02], 0.011, 0x4a3520),
    bar([-0.09, 0.15, 0.02], [-0.16, 0.13, 0.06], 0.009, 0x4a3520),
    ...[-0.05, 0, 0.05].map((z) => bar([0.05, 0.0, z], [0.075, 0.1, z], 0.009, 0x8a6440)),
    rock(0.09, 0.09, 0.04),
    rock(-0.08, -0.09, 0.05, 0x77726b),
  ],
  airship: () => [
    part(new THREE.IcosahedronGeometry(0.1, 1).scale(1, 0.85, 1.9), 0xc7803a, { y: 0.28 }),
    ...[-0.08, 0, 0.08].map((z) => part(new THREE.TorusGeometry(0.093 - Math.abs(z) * 0.12, 0.005, 4, 16).scale(1, 0.87, 1), 0x7a4a22, { y: 0.28, z })),
    ...boat(0, 0, 0.75, false).map((p) => p.translate(0, 0.1, 0)),
    ...[-1, 1].flatMap((side) => [-0.05, 0.05].map((z) => bar([side * 0.03, 0.13, z], [side * 0.06, 0.225, z], 0.004, 0x4a3520))),
    part(box(0.004, 0.09, 0.07), 0xa8322c, { y: 0.3, z: -0.2 }),
    part(box(0.12, 0.004, 0.06), 0xa8322c, { y: 0.28, z: -0.19 }),
  ],
  wagon: () => [
    ...[[-0.02, 0, 0xe0d2b0], [0.03, -0.17, 0xc9a877]].flatMap(([x, z, color]) => [
      part(box(0.075, 0.03, 0.12), WOOD, { x, y: 0.045, z }),
      part(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 8, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, 1.2, 1), color, { x, y: 0.06, z }),
      ...[-1, 1].flatMap((side) => [-0.04, 0.04].map((along) => part(new THREE.CylinderGeometry(0.026, 0.026, 0.01, 9).rotateZ(Math.PI / 2), 0x3f2a18, { x: x + side * 0.044, y: 0.024, z: z + along }))),
    ]),
    // An ox.
    part(box(0.036, 0.038, 0.075), 0x6b4a34, { x: -0.02, y: 0.052, z: 0.13 }),
    part(box(0.024, 0.026, 0.03), 0x5a3d2a, { x: -0.02, y: 0.066, z: 0.18 }),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => part(box(0.009, 0.05, 0.009), 0x5a3d2a, { x: -0.02 + a * 0.012, y: 0.012, z: 0.13 + b * 0.028 }))),
  ],
  lair: () => [
    ...around(8, 0.12, (x, z, angle) => (angle > 1 && angle < 2.2 ? [] : [spike(x, z, 0.036, 0.13 + 0.05 * Math.sin(angle * 5), x * 1.6, z * 1.6, 0x4a4340)])),
    ...around(11, 0.066, (x, z, angle) => [bar([x, 0.012, z], [x + Math.sin(angle) * 0.045, 0.03, z - Math.cos(angle) * 0.045], 0.013, WOOD)]),
    ...[[0, 0.02, 0x7fae5a], [-0.03, -0.018, 0x9a5fb0], [0.032, -0.014, 0xd9a93a]].map(([x, z, color]) =>
      part(new THREE.IcosahedronGeometry(0.026, 1).scale(1, 1.4, 1), color, { x, y: 0.036, z }),
    ),
  ],
  treasure: () => [
    part(box(0.17, 0.08, 0.1), 0x7a4a22, { y: 0.03 }),
    part(new THREE.CylinderGeometry(0.052, 0.052, 0.17, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), 0x8a5a2c, { y: 0.095, z: -0.062 }),
    ...[-0.06, 0.06].map((x) => part(box(0.014, 0.084, 0.106), 0xd9a93a, { x, y: 0.03 })),
    part(box(0.024, 0.03, 0.012), 0xd9a93a, { y: 0.045, z: 0.052 }),
    ...[-0.05, -0.02, 0.015, 0.05].map((x, i) => rock(x, 0.01 * (i % 2), 0.028, 0xf0c545, 0.075)),
    ...[[0.1, 0.07], [0.07, 0.09], [-0.09, 0.08]].map(([x, z]) => part(new THREE.CylinderGeometry(0.014, 0.014, 0.01, 8), 0xf0c545, { x, y: 0.008, z })),
  ],
  banner: () => [
    rock(0, 0, 0.045),
    part(cylinder(0.008, 0.33, 6), WOOD, { y: 0.16 }),
    part(new THREE.IcosahedronGeometry(0.014), 0xd9a93a, { y: 0.335 }),
    bar([-0.012, 0.3, 0], [0.13, 0.3, 0], 0.008, WOOD),
    part(box(0.115, 0.13, 0.006), 0xa8322c, { x: 0.068, y: 0.232 }),
    ...[0.03, 0.068, 0.106].map((x) => part(cone(0.027, 0.04, 4).rotateX(Math.PI).scale(1, 1, 0.12), 0xa8322c, { x, y: 0.15 })),
    part(new THREE.CircleGeometry(0.03, 8), 0xf0c545, { x: 0.068, y: 0.235, z: 0.005 }),
  ],
  skyline: () => [
    part(box(0.36, 0.03, 0.3), 0x595e66, { y: 0 }),
    ...[[-0.1, -0.05, 0.07, 0.28], [0, -0.08, 0.08, 0.38], [0.11, -0.05, 0.07, 0.22], [-0.11, 0.07, 0.075, 0.15], [0, 0.05, 0.065, 0.24], [0.11, 0.07, 0.07, 0.13]].flatMap(([x, z, wide, height], i) => [
      part(box(wide, height, wide), [0x6f8fae, 0x8fa9c2, 0x59718c][i % 3], { x, y: height / 2, z }),
      // Floors.
      ...Array.from({ length: Math.floor(height / 0.045) }, (_, f) => part(box(wide + 0.004, 0.008, wide + 0.004), 0xd5dde6, { x, y: 0.04 + f * 0.045, z })),
    ]),
    part(cylinder(0.004, 0.08, 4), 0xd5dde6, { y: 0.42, z: -0.08 }),
  ],
  factory: () => [
    part(box(0.25, 0.1, 0.15), 0x9a5a44, { x: 0.02, y: 0.03 }),
    ...[-0.065, 0.02, 0.105].map((x) => gable(0.15, 0.084, 0.05, 0x59616b, { x, y: 0.08 }, Math.PI / 2)),
    ...[-0.02, 0.04].map((z) => part(round(0.015, 0.022, 0.26, 9), 0xb7aea2, { x: -0.14, y: 0.11, z: z - 0.02 })),
    ...[[-0.14, -0.04, 0.022, 0.265], [-0.12, -0.04, 0.03, 0.3], [-0.13, 0.02, 0.02, 0.27]].map(([x, z, size, y]) => rock(x, z, size, 0xc9c9c9, y)),
    ...[-0.05, 0.02, 0.09].map((x) => part(box(0.03, 0.035, 0.006), 0xf4d77a, { x, y: 0.04, z: 0.076 })),
  ],
  rocket: () => [
    part(new THREE.CylinderGeometry(0.12, 0.13, 0.03, 12), 0x595e66, { y: 0 }),
    part(round(0.04, 0.034, 0.2, 10), 0xe9ecef, { y: 0.15 }),
    part(cone(0.04, 0.09, 10), 0xc23b28, { y: 0.295 }),
    part(round(0.022, 0.032, 0.03, 10), DARK, { y: 0.04 }),
    part(new THREE.CylinderGeometry(0.041, 0.041, 0.02, 10, 1, true), 0xc23b28, { y: 0.2 }),
    ...around(4, 0.05, (x, z, angle) => [part(box(0.05, 0.075, 0.008), 0xc23b28, { x, y: 0.065, z, turn: -angle })]),
    ...[-0.014, 0.014].map((z) => bar([-0.09, 0, z], [-0.09, 0.27, z], 0.007, 0xd98b2b)),
    ...[0.08, 0.16, 0.24].map((y) => bar([-0.09, y, 0], [-0.035, y, 0], 0.007, 0xd98b2b)),
  ],
  dome: () => [
    ...[[0, 0, 0.12], [0.17, 0.05, 0.065], [-0.14, 0.1, 0.055]].flatMap(([x, z, size]) => [
      part(new THREE.CylinderGeometry(size * 1.06, size * 1.1, 0.035, 14), 0xb9c0c8, { x, y: 0.005, z }),
      part(new THREE.IcosahedronGeometry(size, 1), 0x8fd0e6, { x, y: 0.012, z }),
    ]),
    bar([0.08, 0.02, 0.03], [0.14, 0.02, 0.045], 0.03, 0xe3e7ea),
    bar([-0.06, 0.02, 0.06], [-0.11, 0.02, 0.085], 0.028, 0xe3e7ea),
    part(cylinder(0.004, 0.1, 4), 0xe3e7ea, { y: 0.16 }),
  ],
  antenna: () => [
    ...[0, 1, 2].flatMap((i) => {
      const [low, high] = [i * 0.1, (i + 1) * 0.1];
      const wide = (y: number) => 0.07 * (1 - y / 0.34);
      const corners = (y: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]): [number, number, number] => [a * wide(y), y - 0.01, b * wide(y)]);
      const [under, over] = [corners(low), corners(high)];
      return under.flatMap((from, k) => [
        bar(from, over[k], 0.009, i % 2 ? 0xe9ecef : 0xc23b28),
        bar(from, over[(k + 1) % 4], 0.005, 0xb9c0c8),
        bar(over[k], over[(k + 1) % 4], 0.006, 0xb9c0c8),
      ]);
    }),
    part(cylinder(0.005, 0.09, 5), 0xe9ecef, { y: 0.33 }),
    part(new THREE.IcosahedronGeometry(0.011), 0xff5a3c, { y: 0.38 }),
    part(new THREE.ConeGeometry(0.036, 0.022, 10, 1, true).rotateX(-Math.PI / 2), 0xe9ecef, { y: 0.2, z: 0.045 }),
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
function boat(x: number, z: number, size: number, sail = true) {
  const hull = new THREE.CylinderGeometry(0.05, 0.026, 0.045, 8).scale(1, 1, 2.3);
  return [
    part(hull, WOOD, { y: 0.022 }),
    ...(sail
      ? [
          part(box(0.007, 0.19, 0.007), 0x4a3520, { y: 0.13 }),
          part(new THREE.CylinderGeometry(0.075, 0.075, 0.11, 8, 1, true, -0.65, 1.3), CLOTH, { y: 0.15, z: -0.055 }),
          part(box(0.004, 0.018, 0.035), 0xa8322c, { y: 0.217, z: 0.018 }),
        ]
      : [part(new THREE.CircleGeometry(0.047, 8).rotateX(-Math.PI / 2).scale(1, 1, 2.3), 0x8a6440, { y: 0.04 })]),
  ].map((p) => p.scale(size, size, size).translate(x, 0, z));
}
export const ALL_BUILDINGS = Object.keys(SHAPES) as Building[];
export const building = (kind: Building) => mergeGeometries(SHAPES[kind]());

const heights = new Map<Building, number>();
/** How high the pin of each is above the ground. */
export function tallOf(kind: Building): number {
  if (!heights.has(kind)) {
    const shape = building(kind);
    shape.computeBoundingBox();
    heights.set(kind, shape.boundingBox!.max.y + 0.01);
  }
  return heights.get(kind)!;
}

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
