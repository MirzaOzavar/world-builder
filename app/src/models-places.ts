// Models of places where people live, for a map in 3D.
import * as THREE from "three";
import type { Building } from "./buildings";
import {
  arch, BEAM, BLUE, column, DARK, doorway, FIELD, flag, gable, gatehouse, GOLD, GREY, home, house, IRON, keep, LINEN, LIT, MARBLE, PALE, pane, PLANKS, PLASTER, RED, ROCK, ROCK2,
  SLATE, STONE, THATCH, TILES, tower, wall, WOOD,
} from "./houses";
import { ball, bar, block, box, broad, cupola, dice, dyed, fir, near, part, post, put, rock, rope, slab, stuff, turned, type Part, type Point, type Stuff } from "./shapes";

const TURN = 2 * Math.PI;
const around = (count: number, radius: number, each: (x: number, z: number, angle: number, i: number) => Part[], from = 0) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * TURN + from;
    return each(Math.cos(angle) * radius, Math.sin(angle) * radius, angle, i);
  }).flat();

const [HAY, SAIL, BRONZE] = [stuff("thatch", 0xd8b04a), stuff("cloth", 0xeadfc6), stuff("metal", 0x6b9384, { metal: 0.35 })];
const crate = (x: number, z: number, size = 0.012, y = 0) => [box(size, size, size, PLANKS, { x, y: y + size / 2 - 0.001, z, turn: x * 50 }), ...near(() => [box(size * 1.06, size * 0.18, size * 1.06, BEAM, { x, y: y + size * 0.85, z, turn: x * 50 })])];
const barrel = (x: number, z: number, size = 0.008, y = 0) => [
  turned([[size * 0.75, 0], [size, size * 1.1], [size * 0.75, size * 2.2], [0, size * 2.2]], PLANKS, { x, y, z, count: 10 }),
  ...near(() => [0.45, 1.75].map((h) => turned([[size * 0.93, size * h - 0.0008], [size * 0.99, size * h], [size * 0.93, size * h + 0.0014]], IRON, { x, y, z, count: 10 }))),
];
const fence = (points: [number, number][]) =>
  points.slice(1).flatMap(([bx, bz], i) => {
    const [ax, az] = points[i];
    const count = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 0.022));
    return near(() => [
      ...Array.from({ length: count + 1 }, (_, n) => bar([ax + ((bx - ax) * n) / count, -0.015, az + ((bz - az) * n) / count], [ax + ((bx - ax) * n) / count, 0.014, az + ((bz - az) * n) / count], 0.0026, WOOD)),
      ...[0.005, 0.011].map((y) => bar([ax, y, az], [bx, y, bz], 0.0018, WOOD)),
    ]);
  });
const well = (x: number, z: number) => [
  turned([[0.0125, -0.03], [0.0125, 0.012], [0.0085, 0.012], [0.0085, 0.004], [0, 0.004]], FIELD, { x, z, count: 14 }),
  ...near(() => [...[-1, 1].map((s) => bar([x + s * 0.0115, 0.01, z], [x + s * 0.0115, 0.034, z], 0.0024, BEAM)), ...gable(0.032, 0.026, 0.01, THATCH, { x, y: 0.032, z }), bar([x - 0.011, 0.026, z], [x + 0.011, 0.026, z], 0.002, WOOD)]),
];

/** Walls with towers around a town, and a gate at the front. */
function ringed(sides: number, radius: number, tall: number, r: number, roof: Stuff) {
  const from = Math.PI / 2 + Math.PI / sides;
  const corner = (i: number): [number, number] => [Math.cos((i / sides) * TURN + from) * radius, Math.sin((i / sides) * TURN + from) * radius];
  return Array.from({ length: sides }, (_, i) => {
    const [a, b] = [corner(i), corner(i + 1)];
    const at = tower({ x: a[0], z: a[1], r, tall: tall * 1.65, roof, count: 14, windows: 1, turn: -((i / sides) * TURN + from) });
    if (i !== sides - 1) return [...at, ...wall(a, b, tall)];
    const middle = (a[1] + b[1]) / 2;
    const half = 0.045;
    return [...at, ...wall(a, [half, middle], tall), ...wall([-half, middle], b, tall), ...gatehouse({ z: middle })];
  }).flat();
}

/** Church of a town. */
const chapel = (how: { x: number; z: number; turn?: number; size?: number }) =>
  put(
    [
      block(0.034, 0.034, 0.062, STONE, { z: -0.012 }, 0.03),
      ...gable(0.066, 0.043, 0.03, SLATE, { y: 0.033, z: -0.012, turn: Math.PI / 2 }),
      slab([[-0.017, 0], [0.017, 0], [0, 0.027]], 0.06, STONE, { y: 0.034, z: -0.012 }),
      block(0.022, 0.078, 0.022, STONE, { z: 0.026 }, 0.03),
      box(0.025, 0.003, 0.025, PALE, { y: 0.076, z: 0.026 }),
      part(new THREE.ConeGeometry(0.0175, 0.052, 4, 1, true).rotateY(Math.PI / 4), SLATE, { y: 0.104, z: 0.026 }),
      ...near(() => [
        bar([0, 0.128, 0.026], [0, 0.142, 0.026], 0.0016, GOLD),
        bar([-0.004, 0.137, 0.026], [0.004, 0.137, 0.026], 0.0016, GOLD),
        ...doorway(0.009, 0.017, { z: 0.037 }),
        arch(0.007, 0.014, DARK, { y: 0.055, z: 0.0365 }, 0.004, true),
        ...[-1, 1].flatMap((s) => [-0.034, -0.018, -0.002].map((z) => arch(0.006, 0.018, LIT, { x: s * 0.017, y: 0.01, z, turn: Math.PI / 2 }, 0.003, true))),
      ]),
    ],
    how,
  );

/** Houses in rings around a square, each looking to the middle, none where `free` says so. */
function streets(rings: { count: number; radius: number; from?: number }[], seed: number, free: (x: number, z: number) => boolean) {
  const next = dice(seed);
  return rings.flatMap(({ count, radius, from = 0 }, ring) =>
    around(count, radius, (x, z, angle, i) => {
      const [a, b] = [x + (next() - 0.5) * 0.007, z + (next() - 0.5) * 0.007];
      return free(a, b) ? [] : home(a, b, -angle - Math.PI / 2 + (next() - 0.5) * 0.25, seed + ring * 40 + i, 0.92 + next() * 0.16);
    }, from),
  );
}
const lane = (x: number, z: number) => z > 0.03 && Math.abs(x) < 0.02;

const cloud = (points: [number, number, number, number][], color = 0xf2f2f0) =>
  points.map(([x, y, z, size], i) => {
    const shape = new THREE.IcosahedronGeometry(size, 5);
    const at = shape.getAttribute("position");
    for (let n = 0; n < at.count; n++) {
      const [px, py, pz] = [at.getX(n) / size, at.getY(n) / size, at.getZ(n) / size];
      const swell = 1 + 0.13 * (Math.sin(px * 5 + i) * Math.sin(py * 6 + 1) + Math.sin(pz * 5.5 + i * 2) * Math.sin(px * 4));
      at.setXYZ(n, px * size * swell, py * size * swell * 0.85, pz * size * swell);
    }
    return part(shape, stuff("plain", color), { x, y, z, smooth: 1.2, light: (_, py) => 0.8 + (0.2 * py) / size });
  });
export { around, barrel, crate, cloud, HAY, BRONZE, SAIL };

/** A stall with a striped roof. */
const stall = (how: { x: number; z: number; turn: number }, color: number) => {
  const cloth = Array.from({ length: 6 }, (_, i) => {
    const shape = new THREE.PlaneGeometry(0.0165, 0.06, 1, 4).rotateX(-Math.PI / 2).translate((i - 2.5) * 0.0165, 0, 0);
    const at = shape.getAttribute("position");
    for (let n = 0; n < at.count; n++) at.setY(n, 0.079 - 0.022 * (at.getZ(n) / 0.03 + 1) * 0.5 - 0.004 * Math.cos((at.getZ(n) / 0.03) * 2));
    return [part(shape, stuff("cloth", i % 2 ? 0xe9dfc8 : color), { smooth: 1 }), box(0.0165, 0.009, 0.001, stuff("cloth", i % 2 ? 0xe9dfc8 : color), { x: (i - 2.5) * 0.0165, y: 0.0535, z: 0.03 })];
  }).flat();
  return put(
    [
      ...cloth,
      ...[-1, 1].flatMap((a) => [bar([a * 0.045, -0.02, 0.028], [a * 0.045, 0.058, 0.028], 0.0032, WOOD), bar([a * 0.045, -0.02, -0.028], [a * 0.045, 0.078, -0.028], 0.0032, WOOD)]),
      block(0.088, 0.024, 0.022, PLANKS, { z: 0.012 }, 0.02),
      box(0.094, 0.003, 0.028, WOOD, { y: 0.025, z: 0.012 }),
      ...near(() => [-0.03, -0.01, 0.01, 0.03].flatMap((x, i) => [box(0.015, 0.005, 0.018, PLANKS, { x, y: 0.029, z: 0.012 }), ...[0, 1, 2, 3, 4].map((n) => ball(0.0032, stuff("plain", [0xc23c2a, 0xe0a030, 0x6d9a3a, 0x8b3f6e][i]), { x: x - 0.0045 + (n % 3) * 0.0045, y: 0.0325, z: 0.008 + (n >> 1) * 0.0045 }, 1))])),
    ],
    how,
  );
};

const tent = (x: number, z: number, size: number, turn: number, of = LINEN) => {
  const half = size * 0.62;
  const shape = new THREE.PlaneGeometry(1, 1, 8, 6);
  const flat = [-1, 1].map((side) => {
    const s = shape.clone();
    const at = s.getAttribute("position");
    for (let n = 0; n < at.count; n++) {
      const [u, v] = [at.getX(n) * 2, at.getY(n) + 0.5];
      const ridge = size * (1.08 - 0.07 * (1 - u * u));
      const sag = 0.1 * Math.sin(v * Math.PI);
      at.setXYZ(n, u * size * 0.95, v * ridge - 0.004, side * (1 - v) * half * (1 - sag * 1.6));
    }
    return part(s, of, { smooth: 1 });
  });
  return put(
    [
      ...flat,
      ...near(() => [
        ...[-1, 1].flatMap((e) => [
          bar([e * size * 0.95, -0.01, 0], [e * size * 0.95, size * 1.16, 0], 0.0028, WOOD),
          bar([e * size * 0.95, size * 1.05, 0], [e * size * 1.45, 0, 0], 0.0009, LINEN),
          ...[-1, 1].map((s) => bar([e * size * 0.5, size * 0.5, s * half * 0.5], [e * size * 0.55, 0, s * half * 1.5], 0.0009, LINEN)),
        ]),
        slab([[-half * 0.9, 0], [half * 0.9, 0], [0, size * 0.98]], 0.001, dyed(of, new THREE.Color(of.color).multiplyScalar(0.8)), { x: -size * 0.9, turn: Math.PI / 2 }),
        slab([[-half * 0.25, 0], [half * 0.25, 0], [0, size * 0.8]], 0.002, DARK, { x: size * 0.88, turn: Math.PI / 2 }),
        slab([[-half * 0.9, 0], [-half * 0.25, 0], [0, size * 0.8], [0, size * 0.98]], 0.0012, of, { x: size * 0.9, turn: Math.PI / 2 }),
        slab([[half * 0.9, 0], [half * 0.25, 0], [0, size * 0.8], [0, size * 0.98]], 0.0012, of, { x: size * 0.9, turn: Math.PI / 2 }),
      ]),
    ],
    { x, z, turn },
  );
};

const fire = (x: number, z: number, size = 1) =>
  put(
    [
      ...around(9, 0.0165, (a, b) => [rock(a, b, 0.0062, ROCK, 0.002)]),
      ...[0, 1, 2, 3].map((i) => bar([Math.cos(i * 1.57) * 0.012, 0.002, Math.sin(i * 1.57) * 0.012], [0, 0.018, 0], 0.0036, WOOD)),
      ...[0, 1, 2].map((i) => turned([[0.0055 - i * 0.001, 0], [0.0062 - i * 0.001, 0.006], [0.0008, 0.024 + i * 0.006]], stuff("plain", [0xe8541c, 0xf59a2c, 0xffd860][i], { glow: 1 }), { x: (i - 1) * 0.004, y: 0.004, z: (i % 2) * 0.004, count: 7 })),
    ],
    { x, z, size },
  );

/** The large round tent of a commander, in stripes. */
const pavilion = (x: number, z: number, color: number) => {
  const [stripes, r] = [14, 0.062];
  const [bright, dark] = [stuff("cloth", 0xe9dcbc), stuff("cloth", color)];
  return put(
    [
      ...Array.from({ length: stripes }, (_, i) => {
        const [of, other] = i % 2 ? [bright, dark] : [dark, bright];
        const arc = { count: 3, from: (i / stripes) * TURN, angle: TURN / stripes };
        return [
          turned([[r * 1.04, -0.03], [r, 0.02], [r * 0.98, 0.052]], of, arc),
          turned([[r * 1.1, 0.05], [r * 0.72, 0.071], [r * 0.4, 0.097], [r * 0.16, 0.129], [0.0015, 0.16]], of, arc),
          ...near(() => [turned([[r * 1.105, 0.0415], [r * 1.105, 0.0505]], other, arc)]),
        ];
      }).flat(),
      ball(0.0052, GOLD, { y: 0.163 }, 2),
      ...flag(0, 0.155, 0, RED, 1.9),
      slab([[-0.015, 0], [0.015, 0], [0.011, 0.04], [-0.011, 0.04]], 0.003, DARK, { z: r * 0.985 }),
      ...near(() => [
        ...[-1, 1].flatMap((s) => [
          bar([s * 0.021, -0.01, r * 1.35], [s * 0.021, 0.047, r * 1.35], 0.0026, WOOD),
          ball(0.0026, GOLD, { x: s * 0.021, y: 0.049, z: r * 1.35 }, 1),
        ]),
        ...around(stripes, r * 1.07, (a, b) => [bar([a, 0.05, b], [a * 1.42, 0, b * 1.42], 0.0009, LINEN)], TURN / stripes / 2),
      ]),
      // The roof over the way in.
      part(new THREE.PlaneGeometry(0.046, r * 0.42, 1, 1).rotateX(-Math.PI / 2 + 0.06).translate(0, 0.0485, r * 1.16), dark),
    ],
    { x, z },
  );
};

/** A long flag that hangs from a pole. */
const standard = (x: number, z: number, color: number, tall = 0.11) => [
  bar([x, -0.03, z], [x, tall, z], 0.0032, WOOD),
  bar([x - 0.014, tall * 0.94, z + 0.002], [x + 0.014, tall * 0.94, z + 0.002], 0.0022, WOOD),
  slab([[-0.0115, 0], [0.0115, 0], [0.0115, -0.05], [0, -0.041], [-0.0115, -0.05]], 0.0012, stuff("cloth", color), { x, y: tall * 0.94, z: z + 0.0035 }),
  ...near(() => [slab([[0, -0.012], [0.0055, -0.02], [0, -0.028], [-0.0055, -0.02]], 0.0022, GOLD, { x, y: tall * 0.94, z: z + 0.0035 }), ball(0.0032, GOLD, { x, y: tall + 0.002, z }, 1)]),
];

/** Pointed stakes that keep horses away. */
const spikes = (how: { x: number; z: number; turn: number }) =>
  put(
    [
      bar([-0.031, 0.013, 0], [0.031, 0.013, 0], 0.0052, WOOD),
      ...[-0.024, -0.012, 0, 0.012, 0.024].flatMap((x, i) => {
        const side = i % 2 ? -1 : 1;
        return [bar([x, -0.006, -side * 0.017], [x, 0.031, side * 0.017], 0.0036, dyed(WOOD, 0x8d6840))];
      }),
    ],
    how,
  );

/** Spears and shields that lean on a rack. */
const weapons = (how: { x: number; z: number; turn: number }) =>
  put(
    [
      ...[-0.024, 0.024].map((x) => bar([x, -0.01, 0], [x, 0.031, 0], 0.0032, WOOD)),
      bar([-0.027, 0.029, 0], [0.027, 0.029, 0], 0.0028, WOOD),
      ...near(() => [
        ...[-0.018, -0.009, 0, 0.009, 0.018].flatMap((x) => [bar([x, 0, 0.013], [x, 0.054, -0.008], 0.0015, BEAM), bar([x, 0.054, -0.008], [x, 0.063, -0.0115], 0.0028, IRON, 0.001)]),
        ...[-0.016, 0.0, 0.016].flatMap((x, i) => [
          part(new THREE.CylinderGeometry(0.0085, 0.0085, 0.0018, 14).rotateX(Math.PI / 2 - 0.35), stuff("cloth", i % 2 ? 0xe0cfa2 : 0xa53a30), { x, y: 0.0085, z: 0.0165 }),
          ball(0.0024, GOLD, { x, y: 0.0092, z: 0.0178 }, 1),
        ]),
      ]),
    ],
    how,
  );

const catapult = (how: { x: number; z: number; turn: number }) =>
  put(
    [
      ...[-0.015, 0.015].flatMap((x) => [bar([x, 0.011, -0.037], [x, 0.011, 0.037], 0.0052, WOOD), bar([x, 0.011, 0.012], [x, 0.043, 0.002], 0.0045, WOOD), bar([x, 0.011, -0.014], [x, 0.043, 0.002], 0.0045, WOOD)]),
      ...[-0.03, 0.0, 0.03].map((z) => bar([-0.017, 0.011, z], [0.017, 0.011, z], 0.0042, WOOD)),
      bar([-0.018, 0.043, 0.002], [0.018, 0.043, 0.002], 0.0045, BEAM),
      bar([0, 0.012, 0.004], [0, 0.05, -0.043], 0.0045, dyed(WOOD, 0x8d6840)),
      cupola(0.0078, -0.006, IRON, { y: 0.053, z: -0.045 }, 10),
      rock(0, -0.045, 0.0062, ROCK, 0.0535),
      ...[-1, 1].flatMap((s) => [-0.025, 0.025].map((z) => part(new THREE.CylinderGeometry(0.0112, 0.0112, 0.0042, 14).rotateZ(Math.PI / 2), PLANKS, { x: s * 0.0215, y: 0.0102, z, smooth: 0.6 }))),
    ],
    how,
  );

const palisade = (count: number, radius: number, gap: number) =>
  around(count, radius, (x, z, angle, i) => {
    if (Math.abs(((angle - Math.PI / 2 + 3 * Math.PI) % TURN) - Math.PI) < gap) return [];
    const tall = 0.062 + 0.008 * Math.sin(i * 2.7);
    return [turned([[0.0098, -0.05], [0.0092, tall], [0.0008, tall + 0.016]], dyed(WOOD, i % 3 ? 0x7c5936 : 0x8d6840), { x, z, count: 7, sharp: true })];
  });

const lookout = (x: number, z: number, turn: number) =>
  put(
    [
      ...[-1, 1].flatMap((a) => [-1, 1].map((b) => bar([a * 0.026, -0.03, b * 0.026], [a * 0.019, 0.15, b * 0.019], 0.0052, WOOD))),
      ...near(() => [0, 1, 2, 3].flatMap((i) => put([bar([-0.024, 0.01, 0.024], [0.021, 0.085, 0.021], 0.0026, WOOD), bar([0.024, 0.01, 0.024], [-0.021, 0.085, 0.021], 0.0026, WOOD), bar([-0.026, 0.117, 0.026], [0.026, 0.117, 0.026], 0.003, WOOD)], { turn: (i * Math.PI) / 2 }))),
      box(0.056, 0.004, 0.056, PLANKS, { y: 0.1 }),
      ...[0, 1, 2, 3].map((i) => box(0.056, 0.013, 0.002, PLANKS, { x: Math.sin((i * Math.PI) / 2) * 0.027, z: Math.cos((i * Math.PI) / 2) * 0.027, y: 0.108, turn: (i * Math.PI) / 2 })),
      part(new THREE.ConeGeometry(0.052, 0.034, 4, 1, true).rotateY(Math.PI / 4), THATCH, { y: 0.166 }),
    ],
    { x, z, turn },
  );

export const PLACES: Partial<Record<Building, () => Part[]>> = {
  village: () => [
    ...house({ x: -0.062, z: 0.012, turn: 0.5, long: 0.058, wide: 0.042, tall: 0.03, roof: THATCH }),
    ...house({ x: 0.056, z: 0.03, turn: -0.35, long: 0.052, wide: 0.038, tall: 0.028, roof: dyed(THATCH, 0xa88a50) }),
    ...house({ x: 0.012, z: -0.068, turn: 0.05, long: 0.062, wide: 0.042, tall: 0.026, floors: 2 }),
    ...house({ x: -0.088, z: -0.062, turn: 1.3, long: 0.044, wide: 0.034, tall: 0.026, roof: THATCH, chimney: false }),
    ...house({ x: 0.1, z: -0.05, turn: 1.9, long: 0.046, wide: 0.036, tall: 0.026, roof: dyed(TILES, 0x8d4b38) }),
    ...well(0.0, 0.03),
    ...broad(-0.018, 0.09, 0.075, 0x5f8a38, 5),
    ...broad(-0.126, 0.0, 0.085, 0x54803a, 8),
    ...broad(0.115, 0.03, 0.07, 0x6c9440, 11),
    ...fence([[-0.115, 0.05], [-0.075, 0.085], [-0.035, 0.07]]),
    ...barrel(-0.03, 0.028, 0.005),
    ...crate(0.03, 0.06, 0.009),
  ],
  town: () => [
    ...ringed(8, 0.188, 0.045, 0.0165, SLATE),
    ...streets([{ count: 17, radius: 0.142 }, { count: 11, radius: 0.092, from: 0.2 }], 5, (x, z) => lane(x, z) || Math.hypot(x + 0.012, z + 0.075) < 0.05 || Math.hypot(x - 0.075, z - 0.015) < 0.035),
    ...keep({ x: -0.005, z: -0.068 }, 0.052, 0.125, STONE, BLUE),
    ...chapel({ x: 0.075, z: 0.012, turn: -0.8 }),
    ...well(0.0, 0.03),
    ...broad(-0.045, 0.035, 0.05, 0x5f8a38, 3),
    ...broad(0.035, 0.052, 0.045, 0x6c9440, 4),
  ],
  city: () => [
    ...ringed(12, 0.272, 0.052, 0.0185, SLATE),
    ...streets([{ count: 31, radius: 0.228 }, { count: 24, radius: 0.182, from: 0.1 }, { count: 17, radius: 0.136, from: 0.25 }], 9, (x, z) => lane(x, z) || Math.hypot(x + 0.15, z - 0.02) < 0.04 || Math.hypot(x - 0.14, z + 0.06) < 0.042),
    // The castle on its hill in the middle.
    turned([[0.13, -0.03], [0.108, 0.016], [0.1, 0.022], [0, 0.022]], stuff("cobble", 0x9c9484), { count: 28, y: 0, z: -0.012 }),
    ...put(
      [
        ...around(6, 0.086, (x, z, angle) => [
          ...tower({ x, z, r: 0.0145, tall: 0.085, roof: BLUE, count: 14, windows: 1 }),
          ...wall([x, z], [Math.cos(angle + TURN / 6) * 0.086, Math.sin(angle + TURN / 6) * 0.086], 0.045, STONE, 0.012, 0.02),
        ], Math.PI / 6),
        ...keep({}, 0.066, 0.15, STONE, BLUE),
        ...tower({ x: 0.045, z: 0.02, r: 0.0165, tall: 0.185, roof: BLUE, banner: true, windows: 4 }),
        ...tower({ x: -0.043, z: -0.028, r: 0.015, tall: 0.15, roof: BLUE }),
      ],
      { y: 0.02, z: -0.012 },
    ),
    ...chapel({ x: -0.15, z: 0.02, turn: 0.9, size: 1.15 }),
    ...put([block(0.05, 0.026, 0.05, MARBLE, {}, 0.02), turned([[0.019, 0.026], [0.019, 0.036]], MARBLE), cupola(0.0195, 0.02, BRONZE, { y: 0.036 }), ...[-0.018, -0.006, 0.006, 0.018].flatMap((x) => column(x, 0.028, 0, 0.026, 0.0022))], { x: 0.14, z: -0.06, turn: -1.1 }),
    ...around(7, 0.205, (x, z, _, i) => (lane(x, z) ? [] : broad(x, z, 0.036 + 0.006 * (i % 3), 0x5f8a38, i + 20, 9)), 0.4),
  ],
  castle: () => [
    turned([[0.205, -0.05], [0.185, 0.004], [0.172, 0.014], [0, 0.016]], stuff("grass", 0x7d8a4e), { count: 24 }),
    ...put(
      [
        ...[0, 1, 2, 3].flatMap((i) => {
          const at = (k: number): [number, number] => [Math.cos((k * Math.PI) / 2 + Math.PI / 4) * 0.165, Math.sin((k * Math.PI) / 2 + Math.PI / 4) * 0.165];
          const [a, b] = [at(i), at(i + 1)];
          const t = tower({ x: a[0], z: a[1], r: 0.028, tall: 0.125, walls: GREY, roof: SLATE, turn: i * 1.5 });
          if (i !== 0) return [...t, ...wall(a, b, 0.068, GREY, 0.02), ...tower({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, r: 0.0165, tall: 0.085, walls: GREY, roof: null, count: 14, windows: 1 })];
          return [...t, ...wall(a, [0.045, a[1]], 0.068, GREY, 0.02), ...wall([-0.045, b[1]], b, 0.068, GREY, 0.02), ...gatehouse({ z: a[1], size: 1.15 }, GREY)];
        }),
        ...keep({ z: -0.03 }, 0.088, 0.17, GREY, SLATE),
        ...tower({ x: 0.012, z: -0.032, r: 0.024, tall: 0.24, walls: GREY, roof: TILES, banner: true, windows: 4 }),
        ...house({ x: -0.075, z: 0.035, turn: Math.PI / 2, long: 0.075, wide: 0.036, tall: 0.03, walls: FIELD, roof: SLATE }),
        ...house({ x: 0.08, z: 0.03, turn: -Math.PI / 2, long: 0.06, wide: 0.034, tall: 0.026, roof: TILES }),
        ...well(0.022, 0.06),
        ...barrel(-0.045, 0.06),
        ...crate(-0.04, 0.078),
      ],
      { y: 0.012 },
    ),
  ],
  tower: () => [
    rock(-0.05, 0.035, 0.032, ROCK),
    rock(0.056, 0.02, 0.026, ROCK2),
    ...tower({ r: 0.052, tall: 0.24, roof: null, count: 28, windows: 5, walls: STONE }),
    turned([[0.034, 0.222], [0.034, 0.262]], STONE, { count: 18 }),
    turned([[0.05, 0.262], [0.03, 0.288], [0.012, 0.32], [0.0008, 0.35]], SLATE, { count: 20 }),
    ...doorway(0.02, 0.036, { z: 0.056 }),
    ...near(() => [0, 1, 2].map((i) => block(0.032 - i * 0.004, 0.004 + i * 0.004, 0.01, PALE, { z: 0.074 - i * 0.007 }, 0.02))),
    ...flag(0, 0.345, 0),
  ],
  harbour: () => [
    block(0.4, 0.024, 0.13, stuff("cobble", 0xa39a88), { z: -0.075 }, 0.07),
    box(0.402, 0.006, 0.008, PALE, { y: 0.024, z: -0.012 }),
    ...put(
      [
        ...house({ x: -0.15, z: -0.1, turn: 0.03, long: 0.056, wide: 0.044, tall: 0.026, floors: 2 }),
        ...house({ x: -0.075, z: -0.105, turn: -0.02, long: 0.05, wide: 0.042, tall: 0.026, floors: 2, roof: dyed(TILES, 0x8d4b38), walls: dyed(PLASTER, 0xc9d3cf) }),
        ...house({ x: 0.0, z: -0.1, long: 0.062, wide: 0.046, tall: 0.026, floors: 3, walls: stuff("brick", 0xa8654a), frame: false }),
        ...house({ x: 0.08, z: -0.105, turn: 0.02, long: 0.052, wide: 0.042, tall: 0.026, floors: 2, roof: SLATE }),
        ...tower({ x: 0.162, z: -0.09, r: 0.022, tall: 0.12, roof: TILES }),
        ...crate(-0.12, -0.045, 0.014),
        ...crate(-0.105, -0.04, 0.011),
        ...crate(-0.116, -0.045, 0.009, 0.0135),
        ...[0.03, 0.045, 0.037].flatMap((x, i) => barrel(x, -0.04 + (i === 2 ? 0.013 : 0), 0.0065)),
        // A crane.
        bar([0.105, -0.01, -0.03], [0.105, 0.07, -0.03], 0.0065, WOOD),
        bar([0.105, 0.06, -0.03], [0.105, 0.088, 0.028], 0.0045, WOOD),
        ...near(() => [bar([0.105, 0.03, -0.03], [0.105, 0.074, 0.0], 0.003, WOOD), bar([0.105, 0.087, 0.026], [0.105, 0.045, 0.026], 0.001, LINEN), ...crate(0.105, 0.026, 0.011, 0.034)]),
      ],
      { y: 0.024 },
    ),
    ...[-0.12, 0.06].flatMap((x) => [
      box(0.032, 0.004, 0.17, PLANKS, { x, y: 0.021, z: 0.075 }),
      ...near(() => Array.from({ length: 17 }, (_, i) => box(0.034, 0.0018, 0.0084, dyed(PLANKS, i % 3 ? 0x8d6a45 : 0x79583a), { x, y: 0.0236, z: -0.005 + i * 0.01 }))),
      ...[0.01, 0.06, 0.11, 0.155].flatMap((z) => [-1, 1].map((s) => post(0.0042, 0.036, WOOD, { x: x + s * 0.0165, z }, 7))),
    ]),
    ...boat({ x: -0.03, z: 0.095, size: 0.62, turn: 0.08 }),
    ...boat({ x: 0.13, z: 0.07, size: 0.42, turn: -0.2 }, false),
    ...boat({ x: -0.172, z: 0.09, size: 0.36, turn: 0.12 }, false),
  ],
  lighthouse: () => [
    rock(-0.05, 0.03, 0.075, ROCK),
    rock(0.055, -0.03, 0.07, ROCK2),
    rock(0.03, 0.055, 0.045, ROCK),
    rock(-0.03, -0.05, 0.055, ROCK2),
    ...house({ x: -0.062, z: 0.03, turn: 0.4, long: 0.044, wide: 0.032, tall: 0.024, walls: dyed(PLASTER, 0xe8e2d4), frame: false }).map((p) => p.translate(0, 0.045, 0)),
    turned([[0.05, 0], [0.047, 0.05], [0.0415, 0.105]], stuff("plaster", 0xece6d8), { count: 28 }),
    turned([[0.0415, 0.105], [0.0365, 0.16]], stuff("plaster", 0xb6392c), { count: 28 }),
    turned([[0.0365, 0.16], [0.032, 0.21]], stuff("plaster", 0xece6d8), { count: 28 }),
    turned([[0.032, 0.21], [0.029, 0.245]], stuff("plaster", 0xb6392c), { count: 28 }),
    turned([[0.03, 0.243], [0.042, 0.25], [0.042, 0.254], [0, 0.254]], GREY, { count: 28 }),
    ...near(() => [
      ...around(16, 0.0395, (x, z) => [bar([x, 0.254, z], [x, 0.268, z], 0.0013, IRON)]),
      ...[0.261, 0.268].map((y) => part(new THREE.TorusGeometry(0.0395, 0.0008, 4, 32).rotateX(Math.PI / 2), IRON, { y })),
      ...around(8, 0.0212, (x, z) => [bar([x, 0.254, z], [x, 0.284, z], 0.0018, IRON)]),
      ...[0.08, 0.14, 0.2].map((y, i) => arch(0.009, 0.015, DARK, { y, z: 0.0445 - i * 0.0055 }, 0.004)),
      ...doorway(0.014, 0.024, { y: 0.03, z: 0.0465 }),
    ]),
    turned([[0.0195, 0.254], [0.0195, 0.284]], stuff("plain", 0xbfdbe4, { glow: 0.25 }), { count: 16 }),
    ball(0.011, stuff("plain", 0xffd97a, { glow: 1 }), { y: 0.27 }),
    turned([[0.0265, 0.283], [0.0245, 0.287], [0.013, 0.303], [0.0008, 0.313]], stuff("metal", 0xa8372b, { metal: 0.3 }), { count: 20 }),
    ball(0.0035, GOLD, { y: 0.316 }, 2),
  ],
  farm: () => [
    ...[0, 1, 2, 3].map((i) => block(0.044, 0.007, 0.15, stuff("crops", [0xd0ab48, 0x7f9a3e, 0xc59838, 0x93803f][i]), { x: 0.012 + i * 0.048, z: 0.062 }, 0.04)),
    ...fence([[-0.014, 0.142], [0.182, 0.142], [0.182, -0.018], [-0.014, -0.018]]),
    ...house({ x: 0.07, z: -0.075, turn: 0.1, long: 0.072, wide: 0.046, tall: 0.032, roof: THATCH }),
    ...house({ x: 0.155, z: -0.09, turn: 1.45, long: 0.062, wide: 0.044, tall: 0.036, walls: stuff("planks", 0x9a4a35), roof: SLATE, frame: false, chimney: false }),
    ...mill({ x: -0.1, z: -0.02, turn: 0.5 }),
    ...[[0.0, -0.06], [-0.01, -0.085]].map(([x, z]) => turned([[0.0155, -0.01], [0.0165, 0.012], [0.01, 0.024], [0.0008, 0.031]], HAY, { x, z, count: 14 })),
    ...broad(-0.03, 0.09, 0.08, 0x5f8a38, 2),
    ...broad(0.02, -0.13, 0.085, 0x6c9440, 6),
  ],
  camp: () => [
    ...tent(-0.085, -0.03, 0.07, 0.35),
    ...tent(0.082, -0.045, 0.06, 2.6, dyed(LINEN, 0xc9a86e)),
    ...tent(0.055, 0.09, 0.052, 1.9, stuff("cloth", 0xb25a40)),
    ...fire(-0.022, 0.055),
    ...near(() => [bar([-0.058, 0.006, 0.05], [-0.043, 0.006, 0.087], 0.0085, WOOD), bar([-0.003, 0.006, 0.09], [0.016, 0.006, 0.062], 0.0085, WOOD)]),
    ...flag(0.0, 0, -0.085, RED, 3.6),
    ...crate(0.018, -0.03, 0.013),
    ...barrel(0.034, -0.012, 0.007),
  ],
  army: () => [
    ...pavilion(0, -0.045, 0xa3352b),
    // Rows of tents on both sides of the way to the commander.
    ...[-1, 1].flatMap((side) =>
      [0, 1, 2, 3].flatMap((i) => [
        ...tent(side * 0.14, -0.13 + i * 0.073, 0.043, side > 0 ? 0 : Math.PI, [LINEN, dyed(LINEN, 0xc9b07c)][i % 2]),
        ...(i ? tent(side * 0.224, -0.108 + i * 0.066, 0.038, side > 0 ? 0 : Math.PI, dyed(LINEN, i % 2 ? 0xb9a377 : 0xd3c095)) : []),
      ]),
    ),
    ...[-0.062, 0, 0.062].flatMap((x) => tent(x, -0.195, 0.04, Math.PI / 2, dyed(LINEN, x ? 0xc9b07c : 0xd8c79c))),
    ...fire(-0.062, 0.072, 0.85),
    ...fire(0.07, 0.06, 0.85),
    ...weapons({ x: -0.075, z: 0.012, turn: 0.5 }),
    ...weapons({ x: 0.078, z: 0.008, turn: -0.5 }),
    ...catapult({ x: 0.075, z: 0.142, turn: 0.2 }),
    ...catapult({ x: 0.15, z: 0.155, turn: 0.35 }),
    ...[[-0.092, 0.145], [-0.108, 0.137], [-0.099, 0.16]].flatMap(([x, z]) => crate(x, z, 0.0145)),
    ...crate(-0.1, 0.146, 0.012, 0.0145),
    ...[[-0.072, 0.15], [-0.076, 0.168], [-0.125, 0.155]].flatMap(([x, z]) => barrel(x, z, 0.0078)),
    // Stakes all around, with a way in at the front.
    ...around(26, 0.285, (x, z, angle) => (Math.abs(x) < 0.05 && z > 0 ? [] : spikes({ x, z: z * 0.86, turn: Math.PI / 2 - angle }))),
    ...[-1, 1].flatMap((side) => [...standard(side * 0.043, 0.243, 0xa3352b, 0.125), ...standard(side * 0.036, 0.17, 0x35507f), ...standard(side * 0.036, 0.105, 0xa3352b)]),
  ],
  mine: () => [
    ...hollow(),
    ...[-0.042, 0.042].map((x) => bar([x, -0.02, 0.118], [x * 0.92, 0.088, 0.118], 0.0115, WOOD)),
    bar([-0.056, 0.092, 0.118], [0.056, 0.092, 0.118], 0.0135, WOOD),
    ...near(() => [bar([-0.036, 0.066, 0.118], [-0.018, 0.088, 0.118], 0.006, WOOD), bar([0.036, 0.066, 0.118], [0.018, 0.088, 0.118], 0.006, WOOD), ball(0.0052, stuff("plain", 0xffd27a, { glow: 1 }), { x: 0.052, y: 0.072, z: 0.128 }, 2), bar([0.052, 0.09, 0.118], [0.052, 0.076, 0.128], 0.0015, IRON)]),
    ...[-0.0145, 0.0145].map((x) => box(0.0026, 0.0035, 0.17, IRON, { x, y: 0.007, z: 0.17 })),
    ...Array.from({ length: 9 }, (_, i) => box(0.046, 0.004, 0.0085, WOOD, { x: 0, y: 0.003, z: 0.095 + i * 0.019 })),
    // A wagon with ore.
    ...put(
      [
        part(new THREE.CylinderGeometry(0.033, 0.024, 0.028, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 1.25), PLANKS, { y: 0.03 }),
        ...near(() => [box(0.049, 0.003, 0.061, IRON, { y: 0.0435 }), box(0.0425, 0.003, 0.053, IRON, { y: 0.028 })]),
        ...[-1, 1].flatMap((a) => [-1, 1].map((b) => part(new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, 12).rotateZ(Math.PI / 2), IRON, { x: a * 0.0155, y: 0.0165, z: b * 0.016, smooth: 0.6 }))),
        ...[[-0.01, -0.012], [0.009, 0.01], [0.0, 0.0], [-0.009, 0.014], [0.011, -0.011]].map(([x, z], i) => rock(x, z, 0.0105, i % 2 ? GOLD : ROCK, 0.045)),
      ],
      { z: 0.195 },
    ),
    ...[[0.075, 0.17], [0.09, 0.155], [0.078, 0.187]].map(([x, z], i) => rock(x, z, 0.015 - i * 0.002, i === 1 ? GOLD : ROCK2)),
    ...barrel(-0.07, 0.165),
    ...crate(-0.075, 0.19, 0.015),
  ],
  palace: () => [
    block(0.4, 0.018, 0.27, PALE, {}, 0.06),
    ...near(() => [0, 1, 2].map((i) => block(0.11 - i * 0.012, 0.006 + i * 0.006, 0.012, MARBLE, { z: 0.157 - i * 0.011 }, 0.03))),
    ...put(
      [
        ...wing(0.17, 0.11, 0.115, 6),
        ...[-1, 1].flatMap((side) => put(wing(0.095, 0.17, 0.082, 3), { x: side * 0.135, z: 0.01 })),
        ...[-1, 1].flatMap((side) => [
          ...tower({ x: side * 0.182, z: 0.094, r: 0.017, tall: 0.145, walls: MARBLE, roof: BLUE, windows: 4 }),
          ...tower({ x: side * 0.182, z: -0.074, r: 0.017, tall: 0.145, walls: MARBLE, roof: BLUE, windows: 2 }),
          part(new THREE.ConeGeometry(0.075, 0.034, 4, 1, true).rotateY(Math.PI / 4).scale(0.86, 1, 1.52), BLUE, { x: side * 0.135, y: 0.101, z: 0.01 }),
        ]),
        ...[-0.06, -0.036, -0.012, 0.012, 0.036, 0.06].flatMap((x) => column(x, 0.077, 0, 0.082, 0.0055)),
        box(0.142, 0.007, 0.036, MARBLE, { y: 0.0865, z: 0.066 }),
        slab([[-0.071, 0], [0.071, 0], [0, 0.026]], 0.034, MARBLE, { y: 0.09, z: 0.066 }),
        turned([[0.05, 0.113], [0.05, 0.119], [0.044, 0.121], [0.044, 0.142], [0.048, 0.144], [0.048, 0.147]], MARBLE, { count: 28 }),
        ...near(() => around(12, 0.0445, (x, z, angle) => [arch(0.008, 0.015, LIT, { x, y: 0.123, z, turn: Math.PI / 2 - angle }, 0.003)])),
        cupola(0.0455, 0.047, GOLD, { y: 0.147 }, 32),
        turned([[0.0085, 0.19], [0.0085, 0.202], [0.01, 0.203], [0.0008, 0.226]], GOLD, { count: 12 }),
        ...doorway(0.022, 0.042, { z: 0.056 }, MARBLE),
      ],
      { y: 0.018 },
    ),
  ],
  fort: () => [
    ...palisade(58, 0.178, 0.17),
    ...[-1, 1].map((s) => post(0.0115, 0.1, WOOD, { x: s * 0.033, z: 0.178 }, 9)),
    bar([-0.045, 0.094, 0.178], [0.045, 0.094, 0.178], 0.011, WOOD),
    ...[-1, 1].map((s) => box(0.027, 0.06, 0.004, PLANKS, { x: s * 0.043, y: 0.031, z: 0.196, turn: s * -1.1 })),
    ...lookout(-0.118, 0.085, 0.4),
    ...lookout(0.122, -0.08, 0.1),
    ...house({ x: 0.0, z: -0.075, long: 0.115, wide: 0.056, tall: 0.036, walls: stuff("bark", 0x7d5b3a), roof: THATCH, frame: false }),
    ...house({ x: 0.09, z: 0.045, turn: -1.2, long: 0.068, wide: 0.044, tall: 0.03, walls: stuff("bark", 0x7d5b3a), roof: THATCH, frame: false }),
    ...house({ x: -0.092, z: -0.01, turn: 1.4, long: 0.062, wide: 0.042, tall: 0.028, walls: stuff("bark", 0x87633f), roof: THATCH, frame: false, chimney: false }),
    ...flag(0.0, 0.0, 0.02, RED, 3.0),
    ...crate(-0.03, 0.05, 0.014),
    ...barrel(0.03, 0.09, 0.008),
  ],
  cabin: () => [
    ...log({ turn: 0.3 }),
    ...fir(0.142, 0.0, 0.2, 0x3d6a3e, 3, 8, 9),
    ...fir(-0.14, -0.05, 0.165, 0x47743f, 8, 7, 9),
    ...fir(-0.09, -0.12, 0.185, 0x386338, 12, 8, 9),
    ...near(() => Array.from({ length: 10 }, (_, i) => bar([-0.1 + (i % 4) * 0.009 + (i > 3 ? 0.0045 : 0) + (i > 6 ? 0.0045 : 0), 0.004 + (i > 6 ? 0.015 : i > 3 ? 0.0075 : 0), 0.06], [-0.1 + (i % 4) * 0.009 + (i > 3 ? 0.0045 : 0) + (i > 6 ? 0.0045 : 0), 0.004 + (i > 6 ? 0.015 : i > 3 ? 0.0075 : 0), 0.095], 0.0075, WOOD))),
    post(0.0085, 0.014, WOOD, { x: 0.085, z: 0.09 }, 9),
    bar([0.085, 0.014, 0.09], [0.1, 0.034, 0.093], 0.002, WOOD),
  ],
  inn: () => [
    block(0.18, 0.052, 0.12, FIELD, {}, 0.05),
    box(0.196, 0.05, 0.136, PLASTER, { y: 0.079 }),
    ...near(() => [
      ...[-1, 1].flatMap((side) => [
        ...Array.from({ length: 8 }, (_, i) => bar([-0.098 + i * 0.028, 0.054, side * 0.0685], [-0.098 + i * 0.028, 0.104, side * 0.0685], 0.005, BEAM)),
        ...[0, 2, 4, 6].map((i) => bar([-0.098 + i * 0.028, 0.056, side * 0.0685], [-0.07 + i * 0.028, 0.076, side * 0.0685], 0.0036, BEAM)),
        ...[0.055, 0.078, 0.104].map((y) => bar([-0.1, y, side * 0.0685], [0.1, y, side * 0.0685], 0.005, BEAM)),
        ...[-0.068, -0.034, 0, 0.034, 0.068].map((z) => bar([side * 0.0985, 0.054, z], [side * 0.0985, 0.104, z], 0.005, BEAM)),
        ...[0.055, 0.104].map((y) => bar([side * 0.0985, y, -0.068], [side * 0.0985, y, 0.068], 0.005, BEAM)),
        bar([side * 0.0985, 0.104, 0], [side * 0.0985, 0.175, 0], 0.005, BEAM),
        bar([side * 0.0985, 0.106, 0.05], [side * 0.0985, 0.145, 0.01], 0.004, BEAM),
        bar([side * 0.0985, 0.106, -0.05], [side * 0.0985, 0.145, -0.01], 0.004, BEAM),
        ...[-0.056, 0, 0.056].flatMap((x) => pane(x, 0.091, side * 0.0685, 0.017, 0.017)),
        ...[-0.06, 0.055].flatMap((x) => pane(x, 0.029, side * 0.061, 0.02, 0.021)),
        ...put([...pane(0, 0.124, 0, 0.016, 0.018), ...pane(-0.034, 0.091, 0, 0.014, 0.016), ...pane(0.034, 0.091, 0, 0.014, 0.016)], { x: side * 0.0985, turn: Math.PI / 2 }),
      ]),
    ]),
    slab([[-0.068, 0], [0.068, 0], [0, 0.075]], 0.192, PLASTER, { y: 0.104, turn: Math.PI / 2 }),
    ...gable(0.222, 0.172, 0.094, TILES, { y: 0.09 }, 0.008),
    // Windows in the roof.
    ...[-0.05, 0.05].flatMap((x) => [box(0.026, 0.026, 0.05, PLASTER, { x, y: 0.133, z: 0.04 }), ...gable(0.056, 0.036, 0.016, TILES, { x, y: 0.144, z: 0.042, turn: Math.PI / 2 }, 0.004), ...pane(x, 0.133, 0.0655, 0.012, 0.014)]),
    block(0.026, 0.215, 0.022, FIELD, { x: -0.072, z: -0.03 }),
    ...near(() => [box(0.031, 0.006, 0.027, GREY, { x: -0.072, y: 0.212, z: -0.03 }), ...cloud([[-0.07, 0.232, -0.03, 0.009], [-0.064, 0.248, -0.03, 0.012]], 0xdedbd6)]),
    ...doorway(0.021, 0.036, { x: 0, z: 0.0605 }),
    ...near(() => [block(0.036, 0.005, 0.016, PALE, { z: 0.071 }, 0.02)]),
    bar([0.122, -0.02, 0.085], [0.122, 0.095, 0.085], 0.0065, WOOD),
    bar([0.12, 0.088, 0.085], [0.166, 0.088, 0.085], 0.0045, WOOD),
    slab([[-0.016, 0], [0.016, 0], [0.016, 0.02], [0, 0.026], [-0.016, 0.02]], 0.004, stuff("planks", 0xd1a34a), { x: 0.148, y: 0.055, z: 0.085 }),
    ...near(() => [turned([[0.005, 0], [0.0055, 0.011], [0.0045, 0.012]], RED, { x: 0.148, y: 0.06, z: 0.0875, count: 10 })]),
    ...barrel(-0.075, 0.078, 0.009),
    ...barrel(-0.054, 0.08, 0.009),
  ],
  market: () => [
    ...stall({ x: -0.095, z: -0.055, turn: 0.25 }, 0xb5432f),
    ...stall({ x: 0.092, z: -0.065, turn: -0.3 }, 0x35618e),
    ...stall({ x: 0.0, z: 0.085, turn: 0.05 }, 0xcf9a34),
    turned([[0.028, -0.03], [0.028, 0.008], [0.024, 0.008], [0.024, 0.004], [0, 0.004]], PALE, { z: -0.01, count: 24 }),
    turned([[0.0235, 0.006], [0, 0.006]], stuff("ripples", 0x5fb0c4), { z: -0.01, count: 24 }),
    turned([[0.0055, 0], [0.0045, 0.026], [0.014, 0.032], [0.013, 0.035], [0, 0.034]], PALE, { z: -0.01, count: 16 }),
    ...[[-0.1, 0.045], [-0.115, 0.055], [0.12, 0.03]].flatMap(([x, z]) => barrel(x, z, 0.0085)),
    ...crate(0.1, 0.045, 0.016),
    ...crate(0.112, 0.062, 0.012),
    ...crate(-0.085, 0.062, 0.013),
    ...near(() => [[0.075, 0.095], [0.085, 0.085]].map(([x, z]) => turned([[0.009, 0], [0.0105, 0.006], [0.006, 0.013], [0.0035, 0.015], [0.005, 0.018]], stuff("cloth", 0xc0a676), { x, z, count: 10 }))),
  ],
  mage: () => [
    rock(0.045, 0.025, 0.082, ROCK),
    rock(-0.05, -0.01, 0.075, ROCK2),
    rock(-0.005, 0.055, 0.055, ROCK),
    rock(0.0, -0.05, 0.065, ROCK2),
    turned([[0.054, 0.02], [0.044, 0.07], [0.038, 0.16], [0.036, 0.235], [0.056, 0.258], [0.057, 0.264], [0.05, 0.268], [0.05, 0.312], [0.056, 0.316]], stuff("masonry", 0x8c809f), { count: 28 }),
    ...near(() => around(8, 0.0505, (x, z, angle) => [arch(0.013, 0.029, LIT, { x, y: 0.274, z, turn: Math.PI / 2 - angle }, 0.003, true)])),
    turned([[0.071, 0.312], [0.068, 0.318], [0.044, 0.352], [0.022, 0.41], [0.009, 0.455], [0.0008, 0.475]], stuff("slate", 0x54497f), { count: 28 }),
    turned([[0, 0.3135], [0.071, 0.312]], BEAM, { count: 28 }),
    ...tower({ x: 0.052, z: 0.008, y: 0.15, r: 0.018, tall: 0.09, below: 0.04, walls: stuff("masonry", 0x8c809f), roof: stuff("slate", 0x54497f), steep: 3 }),
    turned([[0.0008, 0.09], [0.018, 0.118]], stuff("masonry", 0x8c809f), { x: 0.052, z: 0.008, count: 14 }),
    part(new THREE.OctahedronGeometry(0.0145).scale(1, 1.5, 1), stuff("plain", 0x7fe6ff, { glow: 0.9 }), { y: 0.507 }),
    ...near(() => [
      part(new THREE.TorusGeometry(0.025, 0.0013, 6, 36).rotateX(1.25), GOLD, { y: 0.507 }),
      part(new THREE.TorusGeometry(0.029, 0.0013, 6, 36).rotateX(1.8).rotateY(0.8), GOLD, { y: 0.507 }),
      ...[0.1, 0.15, 0.2].map((y, i) => arch(0.01, 0.022, stuff("plain", 0x8fdcff, { glow: 0.7 }), { x: Math.sin(i - 0.6) * 0.041, y, z: Math.cos(i - 0.6) * 0.041, turn: i - 0.6 }, 0.004, true)),
      ...doorway(0.016, 0.03, { y: 0.048, z: 0.0475 }),
    ]),
  ],
  library: () => [
    ...[0, 1, 2].map((i) => block(0.29 - i * 0.018, 0.007 + i * 0.007, 0.22 - i * 0.018, PALE, {}, 0.05 - i * 0.01)),
    ...put(
      [
        box(0.205, 0.095, 0.125, MARBLE, { y: 0.0475, z: -0.012 }),
        ...[-0.105, -0.063, -0.021, 0.021, 0.063, 0.105].flatMap((x) => column(x, 0.082, 0, 0.095, 0.0066)),
        ...[-1, 1].flatMap((s) => [0.04, 0, -0.04, -0.08].flatMap((z) => column(s * 0.115, z, 0, 0.095, 0.0066))),
        box(0.252, 0.009, 0.2, MARBLE, { y: 0.0995, z: 0.001 }),
        box(0.262, 0.005, 0.21, PALE, { y: 0.1065, z: 0.001 }),
        slab([[-0.128, 0], [0.128, 0], [0, 0.036]], 0.19, MARBLE, { y: 0.109, z: 0.0 }),
        ...gable(0.202, 0.272, 0.039, stuff("slate", 0x7e8d92), { y: 0.108, turn: Math.PI / 2 }),
        turned([[0.058, 0.1], [0.058, 0.158], [0.062, 0.16], [0.062, 0.164]], MARBLE, { count: 32, z: -0.01 }),
        ...near(() => around(14, 0.0585, (x, z, angle) => [arch(0.009, 0.02, LIT, { x, y: 0.134, z: z - 0.01, turn: Math.PI / 2 - angle }, 0.003)])),
        cupola(0.0585, 0.054, BRONZE, { y: 0.164, z: -0.01 }, 32),
        turned([[0.01, 0.216], [0.01, 0.228], [0.012, 0.229], [0.0008, 0.243]], GOLD, { count: 12, z: -0.01 }),
        ...doorway(0.026, 0.055, { z: 0.052 }, PALE),
        ...near(() => [-0.066, 0.066].map((x) => arch(0.016, 0.05, LIT, { x, y: 0.02, z: 0.0515 }, 0.003))),
        ...near(() => [-1, 1].flatMap((s) => [-0.05, -0.01, 0.03].map((z) => arch(0.014, 0.05, LIT, { x: s * 0.103, y: 0.02, z, turn: Math.PI / 2 }, 0.003)))),
      ],
      { y: 0.021 },
    ),
  ],
  arena: () => arena(),
  smithy: () => [
    ...house({ x: -0.055, long: 0.105, wide: 0.1, tall: 0.062, walls: FIELD, roof: SLATE, frame: false, chimney: false, turn: Math.PI / 2 }),
    turned([[0.03, -0.03], [0.026, 0.06], [0.017, 0.1], [0.0155, 0.19], [0.0185, 0.192], [0.0185, 0.198], [0.011, 0.198]], stuff("brick", 0x8a5644), { x: -0.105, z: -0.035, count: 16 }),
    ball(0.008, stuff("plain", 0xff8a30, { glow: 1 }), { x: -0.105, y: 0.195, z: -0.035 }, 2),
    ...cloud([[-0.103, 0.215, -0.035, 0.011], [-0.094, 0.236, -0.033, 0.0145]], 0xa8a4a0),
    ...[-0.055, 0.055].flatMap((z) => [bar([0.128, -0.02, z], [0.128, 0.066, z], 0.0075, WOOD), bar([0.002, 0.082, z], [0.142, 0.063, z], 0.006, WOOD)]),
    ...near(() => [bar([0.128, 0.066, -0.06], [0.128, 0.066, 0.06], 0.006, WOOD)]),
    box(0.145, 0.005, 0.135, stuff("planks", 0x6d4c2e), { x: 0, y: 0 }).rotateZ(-0.135).translate(0.074, 0.078, 0),
    // The forge, the anvil and a trough.
    block(0.034, 0.026, 0.045, FIELD, { x: 0.024, z: -0.028 }, 0.02),
    box(0.024, 0.004, 0.034, stuff("plain", 0xff7422, { glow: 1 }), { x: 0.024, y: 0.027, z: -0.028 }),
    post(0.0095, 0.016, WOOD, { x: 0.082, z: 0.012 }, 10),
    slab([[-0.02, 0.011], [-0.009, 0.006], [-0.005, 0.004], [-0.009, 0], [0.009, 0], [0.005, 0.004], [0.009, 0.007], [0.013, 0.012], [-0.012, 0.0125]], 0.011, IRON, { x: 0.082, y: 0.016, z: 0.012 }),
    ...near(() => [bar([0.076, 0.03, 0.012], [0.094, 0.031, 0.02], 0.0018, WOOD), box(0.009, 0.005, 0.005, IRON, { x: 0.076, y: 0.031, z: 0.012, turn: 0.4 })]),
    ...barrel(0.108, -0.035, 0.009),
    ...crate(0.105, 0.04, 0.013),
  ],
  gate: () => [
    ...gatehouse({ size: 2 }, STONE, SLATE),
    ...[-1, 1].flatMap((side) => [...wall([side * 0.095, 0], [side * 0.225, 0], 0.075, STONE, 0.026), ...tower({ x: side * 0.232, r: 0.022, tall: 0.105, roof: null, count: 16, windows: 1 })]),
    ...near(() => [block(0.07, 0.003, 0.11, stuff("cobble", 0x9a917f), { z: 0.07 }, 0.03), ...[-1, 1].flatMap((s) => [slab([[-0.008, 0], [0, -0.008], [0.008, 0], [0.008, 0.045], [-0.008, 0.045]], 0.0015, RED, { x: s * 0.062, y: 0.075, z: 0.0345 })])]),
  ],
  church: () => church(),
  pagoda: () => pagoda(),
  shrine: () => [
    ...[-0.07, 0.07].flatMap((x) => [turned([[0.0125, -0.03], [0.0105, 0.19]], stuff("planks", 0xc8412c), { x, count: 14 }), turned([[0.016, -0.03], [0.016, 0.012], [0.012, 0.016]], GREY, { x, count: 14 })]),
    box(0.175, 0.011, 0.013, stuff("planks", 0xc8412c), { y: 0.142 }),
    box(0.012, 0.03, 0.011, stuff("planks", 0xc8412c), { y: 0.163 }),
    bow(0.25, 0.186, 0.02, 0.024, stuff("planks", 0xc8412c)),
    bow(0.268, 0.204, 0.008, 0.034, stuff("slate", 0x34363d)),
    ...near(() => [rope([[-0.066, 0.13, 0.008], [-0.03, 0.118, 0.01], [0, 0.114, 0.01], [0.03, 0.118, 0.01], [0.066, 0.13, 0.008]], 0.0036, HAY, 6), ...[-0.035, 0, 0.035].map((x) => box(0.008, 0.017, 0.001, stuff("cloth", 0xf3efe4), { x, y: 0.106, z: 0.011 }))]),
    ...[0, 1, 2, 3].map((i) => block(0.075, 0.004 + (3 - i) * 0.0045, 0.022, PALE, { z: -0.02 + i * 0.024 }, 0.03)),
    ...put([block(0.11, 0.02, 0.088, FIELD, {}, 0.04), box(0.078, 0.046, 0.056, stuff("planks", 0xd9c49a), { y: 0.043 }), ...near(() => [-1, 1].flatMap((a) => [-1, 1].map((b) => bar([a * 0.045, 0.02, b * 0.034], [a * 0.045, 0.068, b * 0.034], 0.005, stuff("planks", 0xb23a28))))), curved(0.082, 0.062, 0.03, stuff("slate", 0x40615a), { y: 0.066 }), box(0.02, 0.032, 0.002, DARK, { y: 0.037, z: 0.029 })], { z: -0.115 }),
    ...near(() => [-1, 1].flatMap((s) => lantern(s * 0.062, 0.06))),
    ...broad(0.1, -0.11, 0.13, 0xd98aa0, 9, 18),
    ...broad(-0.11, -0.1, 0.11, 0xe2a0b2, 4, 18),
  ],
  skyline: () => skyline(),
  factory: () => [
    block(0.255, 0.075, 0.15, stuff("brick", 0xa15c43), { x: 0.025 }, 0.05),
    box(0.262, 0.005, 0.157, PALE, { x: 0.025, y: 0.076 }),
    // Roofs with windows to one side.
    ...[-0.06, 0.025, 0.11].flatMap((x) => [slab([[-0.0425, 0], [0.0425, 0], [-0.03, 0.048]], 0.15, stuff("brick", 0x8f523d), { x, y: 0.078 }), box(0.002, 0.036, 0.13, stuff("glass", 0x9cc4d4), { x: x - 0.0385, y: 0.102 }).rotateZ(0), bar([x - 0.0315, 0.1275, 0], [x + 0.044, 0.0785, 0], 0.004, stuff("slate", 0x5d6671), 0.158)]),
    ...[-0.055, 0.02].flatMap((z) => [
      turned([[0.023, -0.04], [0.021, 0.03], [0.015, 0.25], [0.018, 0.252], [0.018, 0.262], [0.012, 0.262], [0.012, 0.24]], stuff("brick", 0xb0705a), { x: -0.135, z, count: 20 }),
      ...near(() => [turned([[0.0168, 0.2], [0.0163, 0.22]], stuff("plaster", 0xe6e0d4), { x: -0.135, z, count: 20 })]),
    ]),
    ...cloud([[-0.13, 0.283, -0.055, 0.016], [-0.115, 0.31, -0.05, 0.022], [-0.092, 0.34, -0.048, 0.027], [-0.13, 0.28, 0.02, 0.014], [-0.117, 0.303, 0.024, 0.019]], 0xbdbab6),
    ...near(() => [-1, 1].flatMap((s) => [-0.075, -0.035, 0.005, 0.085, 0.125].flatMap((x) => [arch(0.022, 0.04, PALE, { x, y: 0.02, z: s * 0.0755 }, 0.003), arch(0.017, 0.036, LIT, { x, y: 0.0215, z: s * 0.0755 }, 0.005)]))),
    box(0.03, 0.045, 0.004, stuff("planks", 0x4f6470), { x: 0.045, y: 0.0225, z: 0.0765 }),
    ...crate(0.09, 0.1, 0.016),
    ...crate(0.108, 0.104, 0.013),
    ...barrel(-0.03, 0.1, 0.009),
    ...barrel(-0.05, 0.096, 0.009),
  ],
};

/** A wing of a palace, with two rows of windows. */
function wing(long: number, wide: number, tall: number, windows: number) {
  return [
    box(long, tall, wide, MARBLE, { y: tall / 2 }),
    box(long * 1.03, 0.004, wide * 1.03, PALE, { y: tall * 0.52 }),
    box(long * 1.05, 0.007, wide * 1.05, PALE, { y: tall }),
    ...near(() => [-1, 1].flatMap((s) => Array.from({ length: windows }, (_, i) => [0.1, 0.6].map((y) => arch(0.0115, tall * 0.29, LIT, { x: ((i + 0.5) / windows - 0.5) * long * 0.9, y: y * tall, z: (s * wide) / 2 }, 0.004))).flat())),
  ];
}

function mill(how: { x: number; z: number; turn: number }) {
  const hub: Point = [0, 0.165, 0.052];
  return put(
    [
      turned([[0.05, -0.04], [0.049, 0.02], [0.034, 0.165], [0.036, 0.168]], PLASTER, { count: 20 }),
      turned([[0.053, -0.04], [0.051, 0.022]], FIELD, { count: 20 }),
      cupola(0.04, 0.036, THATCH, { y: 0.166 }),
      bar([0, 0.165, 0.02], [0, 0.165, 0.056], 0.007, WOOD),
      ...[0, 1, 2, 3].flatMap((i) => {
        const angle = (i * Math.PI) / 2 + 0.5;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const at = (r: number, side: number, z = 0): Point => [hub[0] + c * r - s * side, hub[1] + s * r + c * side, hub[2] + z];
        const cloth = new THREE.PlaneGeometry(0.075, 0.019, 1, 1).translate(0.058, 0.0115, 0).rotateZ(angle).translate(...hub);
        return [bar(hub, at(0.098, 0), 0.0032, WOOD), part(cloth, SAIL), ...near(() => [bar(at(0.02, 0.021), at(0.096, 0.021), 0.0016, WOOD), ...[0.02, 0.039, 0.058, 0.077, 0.096].map((r) => bar(at(r, 0, 0.001), at(r, 0.021, 0.001), 0.0016, WOOD))])];
      }),
      ...doorway(0.014, 0.026, { z: 0.0505 }),
      ...near(() => [arch(0.009, 0.013, LIT, { y: 0.08, z: 0.0425 }, 0.004), arch(0.009, 0.013, LIT, { y: 0.115, z: 0.039 }, 0.004)]),
    ],
    how,
  );
}

function log(how: { turn: number }) {
  const LOG = stuff("bark", 0x84603c);
  const [long, wide, row] = [0.15, 0.105, 0.0105];
  const parts: Part[] = [block(long * 0.98, 0.01, wide * 0.98, FIELD, {}, 0.04), box(long * 0.96, 0.07, wide * 0.96, dyed(LOG, 0x3d2c1c), { y: 0.04 })];
  for (let i = 0; i < 7; i++) {
    const y = 0.0135 + i * row;
    const round = (from: Point, to: Point) => {
      const p = bar(from, to, 0.012, LOG);
      return p;
    };
    parts.push(...[-1, 1].flatMap((s) => [round([-long * 0.54, y, (s * wide) / 2], [long * 0.54, y, (s * wide) / 2]), round([(s * long) / 2, y + row / 2, -wide * 0.55], [(s * long) / 2, y + row / 2, wide * 0.55])]));
  }
  parts.push(
    slab([[-wide / 2, 0], [wide / 2, 0], [0, 0.056]], long * 0.97, PLANKS, { y: 0.08, turn: Math.PI / 2 }),
    ...gable(long * 1.17, wide * 1.32, 0.072, stuff("slate", 0x5d6b45), { y: 0.069 }, 0.008),
    block(0.026, 0.165, 0.024, FIELD, { x: 0.045, z: -0.03 }),
    box(0.031, 0.005, 0.029, GREY, { x: 0.045, y: 0.163, z: -0.03 }),
    box(0.027, 0.047, 0.006, BEAM, { x: 0.012, y: 0.031, z: 0.058 }),
    box(0.022, 0.043, 0.008, PLANKS, { x: 0.012, y: 0.029, z: 0.058 }),
    ...pane(-0.038, 0.045, 0.0595, 0.022, 0.019),
    ...pane(0.052, 0.045, 0.0595, 0.016, 0.019),
    ...near(() => [...cloud([[0.047, 0.185, -0.03, 0.01], [0.055, 0.205, -0.03, 0.0135]], 0xe2dfda), block(0.045, 0.006, 0.022, PLANKS, { x: 0.012, z: 0.072 }, 0.02)]),
  );
  return put(parts, how);
}

/** A roof with a sagging slope and raised corners, over four sides. */
export function curved(wide: number, deep: number, tall: number, of: Stuff, how: { y: number }, top = 0.12) {
  const shape = new THREE.PlaneGeometry(1, 1, 8, 6);
  const sides = [0, 1, 2, 3].map((i) => {
    const s = shape.clone();
    const at = s.getAttribute("position");
    const [across, out] = i % 2 ? [deep, wide] : [wide, deep];
    for (let n = 0; n < at.count; n++) {
      const [u, v] = [at.getX(n) * 2, 0.5 - at.getY(n)];
      const spread = top + (1 - top) * v;
      const y = tall * (1 - v) ** 1.7 + 0.16 * tall * v ** 6 * Math.abs(u) ** 5 * 3;
      at.setXYZ(n, u * across * 0.5 * spread * 1.4, y, out * 0.5 * spread * 1.4);
    }
    return put([part(s, of, { smooth: 0.9 })], { turn: (i * Math.PI) / 2 })[0];
  });
  return mergeAll(sides, how);
}
/** Keeps parts apart in a list, but moves them together. */
function mergeAll(parts: Part[], how: { y: number }): Part {
  put(parts, how);
  const [first, ...rest] = parts;
  for (const name of Object.keys(first.attributes)) {
    const size = first.getAttribute(name).itemSize;
    const all = new Float32Array(parts.reduce((n, p) => n + p.getAttribute(name).array.length, 0));
    let at = 0;
    for (const p of [first, ...rest]) {
      all.set(p.getAttribute(name).array, at);
      at += p.getAttribute(name).array.length;
    }
    first.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  return first;
}
/** A beam whose ends rise. */
function bow(long: number, y: number, thick: number, wide: number, of: Stuff) {
  const shape = new THREE.BoxGeometry(long, thick, wide, 14, 1, 1);
  const at = shape.getAttribute("position");
  for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) + 0.016 * (Math.abs(at.getX(i)) / (long / 2)) ** 2.4);
  return part(shape, of, { y, smooth: 0.5 });
}
const lantern = (x: number, z: number) => [
  turned([[0.009, -0.02], [0.009, 0.004], [0.004, 0.007], [0.004, 0.024], [0.0085, 0.028], [0.0085, 0.031]], GREY, { x, z, count: 8 }),
  box(0.01, 0.01, 0.01, stuff("plain", 0xffcf7a, { glow: 0.9 }), { x, y: 0.036, z }),
  turned([[0.0135, 0.041], [0.006, 0.047], [0.0015, 0.054]], GREY, { x, z, count: 8 }),
];

function pagoda() {
  const parts: Part[] = [block(0.23, 0.014, 0.23, FIELD, {}, 0.05), block(0.19, 0.026, 0.19, PALE, {})];
  const [RED2, ROOF] = [stuff("planks", 0xb93c2a), stuff("tiles", 0x45645c)];
  let y = 0.026;
  for (let i = 0; i < 5; i++) {
    const wide = 0.112 - i * 0.015;
    const tall = 0.04 - i * 0.002;
    parts.push(
      box(wide, tall, wide, dyed(PLASTER, 0xeadfc4), { y: y + tall / 2 }),
      ...[0, 1, 2, 3].flatMap((k) =>
        put(
          [
            ...near(() => [
              ...[-0.5, -0.17, 0.17, 0.5].map((x) => bar([x * wide, y, wide / 2], [x * wide, y + tall, wide / 2], 0.0052, RED2)),
              bar([-wide / 2, y + tall * 0.92, wide / 2], [wide / 2, y + tall * 0.92, wide / 2], 0.0055, RED2),
              box(wide * 0.24, tall * 0.68, 0.002, i ? LIT : DARK, { y: y + tall * 0.42, z: wide / 2 }),
              // A railing.
              ...(i ? [bar([-wide * 0.64, y + 0.011, wide * 0.64], [wide * 0.64, y + 0.011, wide * 0.64], 0.0024, RED2), ...[-0.6, -0.3, 0, 0.3, 0.6].map((x) => bar([x * wide, y, wide * 0.64], [x * wide, y + 0.011, wide * 0.64], 0.0018, RED2))] : []),
            ]),
          ],
          { turn: (k * Math.PI) / 2 },
        ),
      ),
      curved(wide * 1.32, wide * 1.32, 0.03, ROOF, { y: y + tall - 0.002 }, 0.4),
    );
    y += tall + 0.021;
  }
  parts.push(curved(0.05, 0.05, 0.032, ROOF, { y: y - 0.02 }, 0.02), turned([[0.006, y + 0.004], [0.0035, y + 0.014], [0.0065, y + 0.02], [0.003, y + 0.026], [0.005, y + 0.033], [0.002, y + 0.04], [0.0005, y + 0.066]], GOLD, { count: 10 }));
  return parts;
}

function church() {
  const walls = STONE;
  const window = (x: number, y: number, z: number, wide: number, tall: number, turn = 0) =>
    near(() => put([arch(wide * 1.35, tall * 1.1, PALE, { y: -tall * 0.04 }, 0.003, true), arch(wide, tall, stuff("glass", 0x5b8fd6, { glow: 0.35 }), {}, 0.005, true)], { x, y, z, turn }));
  return [
    block(0.092, 0.115, 0.23, walls, { z: -0.02 }, 0.06),
    block(0.142, 0.055, 0.225, walls, { z: -0.02 }, 0.06),
    slab([[-0.046, 0], [0.046, 0], [0, 0.075]], 0.226, walls, { y: 0.115, z: -0.02 }),
    ...gable(0.24, 0.11, 0.09, SLATE, { y: 0.104, z: -0.02, turn: Math.PI / 2 }, 0.006),
    ...[-1, 1].map((s) => bar([s * 0.044, 0.084, -0.02], [s * 0.078, 0.053, -0.02], 0.005, SLATE, 0.232)),
    block(0.2, 0.11, 0.07, walls, { z: -0.05 }, 0.06),
    slab([[-0.035, 0], [0.035, 0], [0, 0.066]], 0.196, walls, { y: 0.11, z: -0.05, turn: Math.PI / 2 }),
    ...gable(0.212, 0.088, 0.08, SLATE, { y: 0.099, z: -0.05 }, 0.006),
    turned([[0.046, -0.05], [0.046, 0.1], [0.05, 0.102]], walls, { z: -0.135, count: 20 }),
    turned([[0.052, 0.1], [0.026, 0.145], [0.0008, 0.18]], SLATE, { z: -0.135, count: 20 }),
    // A tower over the crossing.
    block(0.03, 0.225, 0.03, walls, { z: -0.05 }),
    part(new THREE.ConeGeometry(0.025, 0.105, 8, 1, true).rotateY(Math.PI / 8), SLATE, { y: 0.277, z: -0.05 }),
    ...[-0.058, 0.058].flatMap((x) => [
      block(0.05, 0.2, 0.05, walls, { x, z: 0.112 }, 0.06),
      box(0.056, 0.005, 0.056, PALE, { x, y: 0.105, z: 0.112 }),
      box(0.057, 0.006, 0.057, PALE, { x, y: 0.198, z: 0.112 }),
      part(new THREE.ConeGeometry(0.036, 0.11, 8, 1, true).rotateY(Math.PI / 8), SLATE, { x, y: 0.255, z: 0.112 }),
      ...[-1, 1].flatMap((a) => [-1, 1].map((b) => part(new THREE.ConeGeometry(0.0065, 0.034, 4), PALE, { x: x + a * 0.024, y: 0.217, z: 0.112 + b * 0.024 }))),
      ...window(x, 0.125, 0.1375, 0.014, 0.05),
      ...window(x, 0.035, 0.1375, 0.012, 0.045),
      ...near(() => [-1, 1].map((s) => arch(0.014, 0.05, DARK, { x: x + s * 0.0255, y: 0.125, z: 0.112, turn: Math.PI / 2 }, 0.004, true))),
      bar([x, 0.305, 0.112], [x, 0.326, 0.112], 0.0022, GOLD),
      bar([x - 0.006, 0.319, 0.112], [x + 0.006, 0.319, 0.112], 0.0022, GOLD),
    ]),
    box(0.068, 0.12, 0.035, walls, { y: 0.06, z: 0.106 }),
    slab([[-0.034, 0], [0.034, 0], [0, 0.034]], 0.035, walls, { y: 0.12, z: 0.106 }),
    // The rose window.
    turned([[0.021, -0.002], [0.021, 0.003], [0.0165, 0.004]], PALE, { count: 28 }).rotateX(Math.PI / 2).translate(0, 0.094, 0.124),
    turned([[0.0165, 0.003], [0, 0.003]], stuff("glass", 0x7a9cf0, { glow: 0.45 }), { count: 28 }).rotateX(Math.PI / 2).translate(0, 0.094, 0.1235),
    ...near(() => around(8, 0.0165, (x, y) => [bar([0, 0.094, 0.1272], [x, 0.094 + y, 0.1272], 0.0016, PALE)])),
    ...doorway(0.026, 0.05, { z: 0.125 }, PALE, PLANKS, true),
    // Buttresses.
    ...[-0.11, -0.005, 0.045, 0.082].flatMap((z) => [-1, 1].flatMap((s) => [block(0.013, 0.062, 0.009, PALE, { x: s * 0.076, z }, 0.05), ...near(() => [part(new THREE.ConeGeometry(0.0062, 0.021, 4), PALE, { x: s * 0.076, y: 0.072, z }), bar([s * 0.074, 0.062, z], [s * 0.047, 0.1, z], 0.005, PALE)])])),
    ...[-0.13, 0.02, 0.063].flatMap((z) => [-1, 1].flatMap((s) => [...window(s * 0.0715, 0.012, z, 0.013, 0.034, Math.PI / 2), ...window(s * 0.0465, 0.086, z, 0.012, 0.026, Math.PI / 2)])),
    ...[-1, 1].flatMap((s) => window(s * 0.1005, 0.03, -0.05, 0.026, 0.075, Math.PI / 2)),
  ];
}

function arena() {
  const SANDY = stuff("masonry", 0xd6c094);
  const [count, R] = [30, 0.182];
  const parts = [
    turned([[0.186, -0.05], [0.182, 0.006], [0.178, 0.006]], SANDY, { count: 60 }),
    // Rows of seats that go down to the sand.
    turned([[0.106, 0.012], ...Array.from({ length: 9 }, (_, i) => [[0.11 + i * 0.0068, 0.03 + i * 0.0105], [0.1168 + i * 0.0068, 0.03 + i * 0.0105]] as [number, number][]).flat(), [0.174, 0.128]], stuff("masonry", 0xc9b387), { count: 60, smooth: 0.3 }),
    turned([[0.1062, 0.012], [0, 0.012]], stuff("sand", 0xe2c88e), { count: 40 }),
    turned([[0.174, 0.132], [0.185, 0.132]], SANDY, { count: 60 }),
    turned([[0.174, 0.006], [0.174, 0.132]], stuff("masonry", 0x7d6c50), { count: 60 }),
  ];
  for (let floor = 0; floor < 3; floor++) {
    const y = floor * 0.043;
    parts.push(turned([[R - 0.001, y + 0.036], [R + 0.004, y + 0.038], [R + 0.004, y + 0.043], [R - 0.001, y + 0.044]], PALE, { count: 60 }));
    parts.push(
      ...around(count, R, (x, z, angle, i) => {
        // Part of the upper wall is gone.
        if (floor === 2 && i > 4 && i < 12) return [];
        const wide = (2 * Math.PI * R) / count;
        const turn = Math.PI / 2 - angle;
        // A wall with an arch cut out of it.
        const r = wide * 0.29;
        const hole = new THREE.Shape([[-wide / 2, 0], [wide / 2, 0], [wide / 2, 0.038], [-wide / 2, 0.038]].map(([a, b]) => new THREE.Vector2(a * 1.02, b)));
        hole.holes.push(new THREE.Path().moveTo(-r, 0.002).lineTo(r, 0.002).lineTo(r, 0.02).absarc(0, 0.02, r, 0, Math.PI, false).lineTo(-r, 0.002));
        return [
          part(new THREE.ExtrudeGeometry(hole, { depth: 0.007, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -0.007), SANDY, { x, y, z, turn }),
          ...near(() => [turned([[0.0028, 0], [0.0025, 0.034], [0.0036, 0.037]], PALE, { x: Math.cos(angle + Math.PI / count) * (R + 0.001), y, z: Math.sin(angle + Math.PI / count) * (R + 0.001), count: 7 })]),
        ];
      }),
    );
  }
  return parts;
}

function skyline() {
  const parts = [block(0.39, 0.008, 0.33, stuff("plain", 0x5c626b), {}, 0.05)];
  const glass = [0x86aecb, 0x6f97b8, 0xa8c4d4, 0x5f86a6, 0x93b3a8];
  const next = dice(4);
  const towers = [[-0.12, -0.075, 0.062, 0.3], [-0.02, -0.095, 0.07, 0.42], [0.085, -0.08, 0.06, 0.26], [0.15, -0.055, 0.045, 0.17], [-0.145, 0.03, 0.05, 0.17], [-0.06, 0.02, 0.055, 0.24], [0.035, 0.0, 0.06, 0.33], [0.12, 0.04, 0.055, 0.21], [-0.1, 0.105, 0.05, 0.11], [-0.02, 0.1, 0.055, 0.15], [0.07, 0.105, 0.05, 0.1], [0.145, 0.115, 0.042, 0.085]];
  towers.forEach(([x, z, wide, tall], i) => {
    const of = stuff("glass", glass[i % 5], { metal: 0.25 });
    const PLAIN = stuff("plain", 0xc3ccd4);
    if (i % 4 === 1) {
      // One gets narrower toward its top.
      [[1, 0, 0.55], [0.78, 0.55, 0.82], [0.56, 0.82, 1]].forEach(([w, a, b]) => parts.push(block(wide * w, tall * (b - a), wide * w, of, { x, y: tall * a, z }), box(wide * w * 1.04, 0.004, wide * w * 1.04, PLAIN, { x, y: tall * b, z })));
    } else if (i % 4 === 2) {
      parts.push(turned([[wide / 2, 0], [wide / 2, tall], [wide * 0.42, tall + 0.004], [0, tall + 0.004]], of, { x, z, count: 28 }));
    } else {
      parts.push(block(wide, tall, wide * 0.86, of, { x, z }), box(wide * 1.04, 0.005, wide * 0.9, PLAIN, { x, y: tall, z }));
      parts.push(...near(() => [-1, 1].flatMap((s) => [box(0.003, tall, 0.003, PLAIN, { x: x + (s * wide) / 2, y: tall / 2, z: z + wide * 0.43 }), box(0.003, tall, 0.003, PLAIN, { x: x + (s * wide) / 2, y: tall / 2, z: z - wide * 0.43 })])));
    }
    parts.push(...near(() => [box(wide * 0.3, 0.01, wide * 0.25, PLAIN, { x: x + wide * 0.12, y: tall + 0.007, z: z - wide * 0.1 }), box(wide * 0.18, 0.007, wide * 0.18, stuff("metal", 0x8b949c, { metal: 0.6 }), { x: x - wide * 0.2, y: tall + 0.006, z: z + wide * 0.12 }), box(wide * 1.12, 0.012, wide * 1.0, stuff("plain", 0xd9dde0), { x, y: 0.013, z })]));
    void next();
  });
  parts.push(bar([-0.02, 0.42, -0.095], [-0.02, 0.5, -0.095], 0.003, stuff("metal", 0xd5dde6, { metal: 0.7 })), ball(0.004, stuff("plain", 0xff5a3c, { glow: 1 }), { x: -0.02, y: 0.5, z: -0.095 }, 1));
  parts.push(...[[-0.055, 0.075], [0.02, 0.065], [0.105, 0.08], [-0.1, -0.02], [0.095, -0.02]].flatMap(([x, z], i) => broad(x, z, 0.03, 0x5f8a38, i + 2, 8)));
  return parts;
}

/** A small hill with an opening. */
export function hollow(): Part[] {
  return [
    rock(0, -0.045, 0.14, ROCK),
    rock(-0.105, -0.005, 0.092, ROCK2),
    rock(0.105, -0.015, 0.098, ROCK),
    rock(0.045, -0.1, 0.095, ROCK2),
    rock(0, 0.045, 0.092, ROCK, 0.056, 0.7),
    rock(-0.068, 0.095, 0.038, ROCK2, 0.018, 1.5),
    rock(0.068, 0.095, 0.036, ROCK, 0.018, 1.5),
    arch(0.09, 0.092, stuff("plain", 0x0d0a08), { y: -0.012, z: 0.112 }, 0.03),
    ...near(() => [[-0.1, 0.12, 0.014], [0.106, 0.11, 0.017], [0.088, 0.135, 0.01], [-0.12, 0.1, 0.01]].map(([x, z, size]) => rock(x, z, size, ROCK2))),
  ];
}

export type Boat = { x?: number; y?: number; z?: number; turn?: number; size?: number };
/** A wooden ship. Its bow looks along z. */
export function boat(how: Boat, sail = true, hullColor = 0x7d5533): Part[] {
  const HULL = stuff("planks", hullColor);
  // Its ribs: where along it, how wide, and how high the side is there.
  const ribs = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    return { z: -0.115 + 0.25 * t, wide: 0.05 * Math.max(0.03, Math.min(1, (0.62 + t * 1.3) * (1 - Math.max(0, (t - 0.42) / 0.58) ** 2.1))), side: 0.05 + 0.03 * (2 * t - 0.85) ** 2, keel: 0.03 * Math.max(0, t - 0.72) ** 1.4 * 4 };
  });
  const around = 9;
  const [at, uv]: number[][] = [[], []];
  const point = (rib: (typeof ribs)[number], k: number, inner = 1): number[] => {
    const a = (k / (around - 1) - 0.5) * Math.PI;
    const down = Math.cos(a) ** 0.7;
    return [Math.sin(a) * rib.wide * inner, rib.keel + (rib.side - rib.keel) * (1 - down) + (inner < 1 ? 0.004 : 0), rib.z];
  };
  for (let i = 1; i < ribs.length; i++) {
    for (let k = 1; k < around; k++) {
      for (const inner of [1, 0.88]) {
        const quad = [point(ribs[i - 1], k - 1, inner), point(ribs[i], k - 1, inner), point(ribs[i], k, inner), point(ribs[i - 1], k, inner)];
        const places = [[i - 1, k - 1], [i, k - 1], [i, k], [i - 1, k]].map(([a, b]) => [a * 0.36, b * 0.2]);
        for (const n of inner === 1 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
          at.push(...quad[n]);
          uv.push(...places[n]);
        }
      }
    }
  }
  const hull = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(at), 3)).setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2));
  const deckShape = new THREE.Shape([...ribs.map((r) => new THREE.Vector2(r.wide * 0.86, -r.z)), ...ribs.toReversed().map((r) => new THREE.Vector2(-r.wide * 0.86, -r.z))]);
  const stern = ribs[0];
  const parts = [
    part(hull, HULL, { own: true, smooth: 0.7 }),
    part(new THREE.ShapeGeometry(deckShape).rotateX(-Math.PI / 2), PLANKS, { y: 0.034 }),
    slab(Array.from({ length: around }, (_, k): [number, number] => [point(stern, k)[0], point(stern, k)[1]]), 0.003, HULL, { z: stern.z }),
    ...[-1, 1].flatMap((s) => ribs.slice(1).map((r, i) => bar([s * ribs[i].wide, ribs[i].side, ribs[i].z], [s * r.wide, r.side, r.z], 0.0042, BEAM))),
    bar([-stern.wide, stern.side, stern.z], [stern.wide, stern.side, stern.z], 0.0042, BEAM),
  ];
  if (sail) {
    const cloth = (wide: number, tall: number, y: number, z: number, of = SAIL) => {
      const shape = new THREE.PlaneGeometry(1, 1, 10, 8);
      const p = shape.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        const [u, v] = [p.getX(i) * 2, p.getY(i) + 0.5];
        const belly = (1 - u * u) * Math.sin(Math.PI * (0.12 + v * 0.82));
        p.setXYZ(i, u * wide * 0.5 * (1.08 - 0.16 * v), y + v * tall + 0.01 * (1 - v) * (u * u - 1) * -1, z + belly * wide * 0.32);
      }
      return part(shape, of, { smooth: 1, light: () => 0.95 });
    };
    parts.push(
      box(0.072, 0.024, 0.045, HULL, { y: 0.046, z: -0.092 }),
      box(0.076, 0.003, 0.05, PLANKS, { y: 0.059, z: -0.092 }),
      bar([0, 0.02, 0.006], [0, 0.245, 0.002], 0.0056, WOOD),
      bar([0, 0.02, -0.078], [0, 0.175, -0.082], 0.0045, WOOD),
      bar([0, 0.06, 0.12], [0, 0.092, 0.182], 0.0045, WOOD),
      cloth(0.124, 0.075, 0.066, 0.01),
      cloth(0.095, 0.05, 0.152, 0.008),
      cloth(0.082, 0.07, 0.072, -0.074),
      bar([-0.066, 0.142, 0.006], [0.066, 0.142, 0.006], 0.0038, WOOD),
      bar([-0.047, 0.203, 0.004], [0.047, 0.203, 0.004], 0.0034, WOOD),
      bar([-0.042, 0.143, -0.08], [0.042, 0.143, -0.08], 0.0034, WOOD),
      ...near(() => [
        part(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0.085, 0.172, 0, 0.21, 0.008, 0.012, 0.075, 0.05]), 3)), SAIL, { light: () => 0.95 }),
        ...[-1, 1].flatMap((s) => [-0.03, 0.03].map((z) => bar([s * 0.048, 0.05, z], [0, 0.2, 0.003], 0.0009, BEAM))),
        bar([0, 0.24, 0.002], [0, 0.09, 0.18], 0.0009, BEAM),
        ...[-0.022, 0, 0.022].map((x) => box(0.009, 0.01, 0.002, LIT, { x, y: 0.046, z: -0.116 })),
      ]),
      ...flag(0, 0.24, 0.002, RED, 0.8),
    );
  } else {
    parts.push(...[-0.05, 0.0, 0.05].map((z) => box(0.084, 0.0035, 0.013, PLANKS, { y: 0.041, z })), ...near(() => [-1, 1].map((s) => bar([s * 0.02, 0.05, -0.02], [s * 0.115, 0.018, 0.03], 0.0032, WOOD))));
  }
  return put(parts, how);
}
