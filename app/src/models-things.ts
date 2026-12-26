// Models of ruins, wonders, nature and vehicles, for a map in 3D.
import * as THREE from "three";
import type { Building } from "./buildings";
import { arch, BEAM, column, DARK, doorway, GOLD, GREY, IRON, LINEN, LIT, MARBLE, PALE, PLANKS, RED, ROCK, ROCK2, SLATE, STONE, WOOD, gable } from "./houses";
import { around, barrel, boat, BRONZE, cloud, hollow } from "./models-places";
import { ball, BARK, bar, block, box, crown, dice, dyed, near, palm, part, post, put, rock, rope, slab, stuff, turned, type Part, type Point, type Stuff } from "./shapes";

const [BONE, SANDY, MOSS] = [stuff("plaster", 0xe2d6b8), stuff("masonry", 0xdabd7e), stuff("grass", 0x6f8a42)];
const WATER = stuff("ripples", 0x3f9fb8);

/** A wall of which the upper part fell down. */
function broken(long: number, tall: number, thick: number, of: Stuff, how: { x?: number; z?: number; turn?: number }, seed: number, windows: number[] = []): Part[] {
  const next = dice(seed);
  const steps = 13;
  const top = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const t = i / steps;
    return [(0.5 - t) * long, tall * (0.98 - 0.62 * t + (next() - 0.5) * 0.24)];
  });
  const outline: [number, number][] = [[-long / 2, -0.05], [long / 2, -0.05]];
  // Stones break off in steps.
  top.forEach(([x, y], i) => outline.push([x, y], ...(i < steps ? [[x - long / steps / 2, y] as [number, number]] : [])));
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const x of windows) shape.holes.push(new THREE.Path().moveTo(x - 0.008, 0.026).lineTo(x + 0.008, 0.026).lineTo(x + 0.008, 0.046).lineTo(x, 0.058).lineTo(x - 0.008, 0.046));
  return [part(new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2), of, how)];
}
const rubbleOf = (count: number, radius: number, seed: number, of = GREY) => {
  const next = dice(seed);
  return Array.from({ length: count }, () => {
    const [a, r, s] = [next() * 6.28, radius * Math.sqrt(next()), 0.006 + next() * 0.009];
    return box(s * 1.5, s, s, dyed(of, next() > 0.5 ? 0x948e84 : 0x7f7a72), { x: Math.cos(a) * r, y: s * 0.3, z: Math.sin(a) * r, turn: next() * 3 });
  });
};
const grave = (x: number, z: number, i: number) =>
  put(
    [
      i % 3 === 2
        ? slab([[-0.004, -0.02], [0.004, -0.02], [0.004, 0.022], [0.013, 0.022], [0.013, 0.03], [0.004, 0.03], [0.004, 0.042], [-0.004, 0.042], [-0.004, 0.03], [-0.013, 0.03], [-0.013, 0.022], [-0.004, 0.022]], 0.006, GREY)
        : arch(0.024, 0.036 + 0.004 * (i % 2), GREY, {}, 0.006),
      ...near(() => [block(0.026, 0.004, 0.044, stuff("dirt", 0x6b5a3f), { z: 0.024 }, 0.01), ...(i % 3 === 2 ? [] : [box(0.013, 0.0014, 0.007, DARK, { y: 0.024 }), box(0.009, 0.0014, 0.007, DARK, { y: 0.02 })])]),
    ],
    { x, z, turn: 0.12 * Math.sin(i * 5) },
  );

/** One tall pointed stone that shines. */
const crystal = (x: number, z: number, radius: number, height: number, leanX: number, leanZ: number, color: number) => {
  const of = stuff("plain", color, { glow: 0.28, metal: 0.05 });
  const p = turned([[radius * 0.62, -0.02], [radius, height * 0.2], [radius * 0.92, height * 0.74], [radius * 0.3, height * 0.95], [0.0005, height]], of, { count: 6, sharp: true, light: (_, y) => 0.55 + (0.45 * y) / height });
  p.rotateX(leanZ).rotateZ(-leanX);
  return p.translate(x, 0, z);
};

export const THINGS: Partial<Record<Building, () => Part[]>> = {
  temple: () => [
    ...[0, 1, 2, 3].map((i) => block(0.32 - i * 0.017, 0.007 + i * 0.007, 0.23 - i * 0.017, PALE, {}, i ? 0 : 0.06)),
    ...put(
      [
        box(0.18, 0.105, 0.1, MARBLE, { y: 0.0525 }),
        ...[-0.118, -0.0787, -0.0393, 0, 0.0393, 0.0787, 0.118].flatMap((x) => [-0.076, 0.076].flatMap((z) => column(x, z, 0, 0.108, 0.0072))),
        ...[-0.038, 0, 0.038].flatMap((z) => [-0.118, 0.118].flatMap((x) => column(x, z, 0, 0.108, 0.0072))),
        box(0.262, 0.011, 0.176, MARBLE, { y: 0.1155 }),
        ...near(() => [...Array.from({ length: 21 }, (_, i) => [-1, 1].map((s) => box(0.0055, 0.0085, 0.002, PALE, { x: -0.125 + i * 0.0125, y: 0.1155, z: s * 0.0888 }))).flat()]),
        box(0.274, 0.005, 0.188, PALE, { y: 0.1235 }),
        slab([[-0.09, 0], [0.09, 0], [0, 0.046]], 0.248, MARBLE, { y: 0.126, turn: Math.PI / 2 }),
        ...gable(0.276, 0.194, 0.052, stuff("tiles", 0xc79a72), { y: 0.124 }, 0.006),
        ...near(() => [-1, 1].flatMap((s) => [ball(0.006, GOLD, { x: s * 0.134, y: 0.187 }, 2), ...[-1, 1].map((b) => ball(0.005, GOLD, { x: s * 0.134, y: 0.133, z: b * 0.094 }, 2))])),
        ...put(doorway(0.028, 0.07, {}, PALE, GOLD), { x: 0.0905, turn: Math.PI / 2 }),
      ],
      { y: 0.028 },
    ),
  ],
  ruin: () => [
    // Half a tower, open to one side.
    ...Array.from({ length: 14 }, (_, i) => {
      const angle = 0.4 + (i / 13) * 4.6;
      const tall = 0.05 + 0.13 * Math.sin((i / 13) * Math.PI) ** 0.8 + 0.014 * Math.sin(i * 7.3);
      return block(0.017, tall, 0.022, GREY, { x: -0.075 + Math.cos(angle) * 0.05, z: -0.045 + Math.sin(angle) * 0.05, turn: -angle }, 0.05);
    }),
    ...broken(0.16, 0.115, 0.018, GREY, { x: 0.055, z: 0.075, turn: 0.12 }, 3, [0.042, 0.004]),
    ...broken(0.125, 0.09, 0.018, GREY, { x: 0.128, z: 0.008, turn: 1.7 }, 8, [0.03]),
    ...broken(0.09, 0.05, 0.018, GREY, { x: -0.04, z: 0.085, turn: 0.1 }, 12),
    ...column(0.03, -0.055, 0, 0.09, 0.0095),
    turned([[0.0125, 0], [0.0125, 0.005], [0.0095, 0.009], [0.009, 0.038], [0, 0.04]], MARBLE, { x: 0.075, z: -0.07, count: 12 }),
    bar([0.05, 0.008, -0.015], [0.092, 0.009, -0.032], 0.0165, MARBLE),
    ...rubbleOf(30, 0.13, 5),
    ...near(() => [[-0.11, 0.03, 0.02], [0.02, 0.03, 0.026], [0.1, 0.095, 0.018], [-0.03, -0.09, 0.022]].map(([x, z, size], i) => crown(x, size * 0.4, z, size, size * 0.7, 0x5e8038, i + 2, 9))),
    crown(-0.115, 0.075, -0.07, 0.024, 0.05, 0x4f7a34, 6, 12),
  ],
  obelisk: () => [
    ...[0, 1, 2].map((i) => block(0.15 - i * 0.03, 0.01 + i * 0.012, 0.15 - i * 0.03, PALE, {}, i ? 0 : 0.05)),
    block(0.058, 0.062, 0.058, MARBLE, {}),
    box(0.064, 0.005, 0.064, PALE, { y: 0.063 }),
    part(new THREE.CylinderGeometry(0.0265, 0.0375, 0.27, 4, 1).rotateY(Math.PI / 4), stuff("masonry", 0xd9c4a0), { y: 0.2 }),
    part(new THREE.ConeGeometry(0.0265, 0.04, 4).rotateY(Math.PI / 4), GOLD, { y: 0.355 }),
    ...near(() => [0, 1, 2, 3].flatMap((k) => put(Array.from({ length: 9 }, (_, i) => box(0.0045 + 0.004 * ((i * 7) % 3), 0.008, 0.001, dyed(GOLD, 0xb58a3a), { x: 0.004 * Math.sin(i * 2.3), y: 0.09 + i * 0.023, z: 0.0268 - i * 0.00066 })), { turn: (k * Math.PI) / 2 }))),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => post(0.005, 0.03, GREY, { x: a * 0.064, z: b * 0.064 }, 8))),
  ],
  statue: () => statue(),
  pyramid: () => [
    ...Array.from({ length: 11 }, (_, i) => block(0.36 - i * 0.0305, 0.021, 0.36 - i * 0.0305, dyed(SANDY, i % 2 ? 0xd3b475 : 0xdfc489), { y: i * 0.021 }, i ? 0 : 0.06)),
    part(new THREE.ConeGeometry(0.031, 0.036, 4).rotateY(Math.PI / 4), GOLD, { y: 0.247 }),
    // Stairs up to a door.
    ...near(() => Array.from({ length: 18 }, (_, i) => block(0.046, 0.0118 * (i + 1), 0.0088, SANDY, { z: 0.2 - i * 0.0085 - 0.0 }))),
    ...[-1, 1].map((s) => bar([s * 0.027, 0.004, 0.202], [s * 0.027, 0.222, 0.044], 0.009, dyed(SANDY, 0xe8d4a4))),
    ...[-1, 1].flatMap((s) => [block(0.02, 0.03, 0.02, SANDY, { x: s * 0.05, z: 0.2 }, 0.05), part(new THREE.ConeGeometry(0.013, 0.02, 4).rotateY(Math.PI / 4), GOLD, { x: s * 0.05, y: 0.04, z: 0.2 })]),
    box(0.024, 0.026, 0.02, DARK, { y: 0.034, z: 0.168 }),
  ],
  crystal: () => [
    rock(0.035, 0.03, 0.058, ROCK),
    rock(-0.055, -0.025, 0.052, ROCK2),
    rock(0.0, -0.055, 0.045, ROCK),
    rock(-0.03, 0.065, 0.034, ROCK2),
    crystal(0, 0, 0.034, 0.25, 0.03, 0.02, 0x6fc4ff),
    crystal(0.045, -0.015, 0.022, 0.17, 0.3, -0.12, 0x9c8cff),
    crystal(0.065, 0.035, 0.018, 0.12, 0.62, 0.2, 0xb58cff),
    crystal(-0.045, 0.01, 0.023, 0.18, -0.32, 0.08, 0x6fe0ee),
    crystal(-0.075, 0.03, 0.016, 0.11, -0.72, 0.2, 0x7fd4ff),
    crystal(0.005, -0.055, 0.021, 0.15, 0.05, -0.42, 0x8fa4ff),
    crystal(-0.012, 0.06, 0.017, 0.105, -0.12, 0.55, 0xc79cff),
    crystal(0.035, 0.062, 0.012, 0.075, 0.35, 0.62, 0x8fdcff),
    ...near(() => [[0.105, 0.0, 0.3], [-0.1, -0.05, -0.2], [0.05, 0.1, 0.1], [-0.07, 0.095, -0.4]].flatMap(([x, z, lean]) => [crystal(x, z, 0.008, 0.045, lean, 0.1, 0x9fd8ff), crystal(x + 0.012, z + 0.006, 0.0055, 0.028, lean + 0.4, -0.2, 0xb8a4ff)])),
  ],
  volcano: () => volcano(),
  oasis: () => [
    turned([[0.205, -0.03], [0.17, 0.008], [0.125, 0.015], [0.11, 0.012], [0.094, 0.004], [0, 0.002]], stuff("sand", 0xe0c68a), { count: 40 }),
    turned([[0.103, 0.0078], [0, 0.0078]], WATER, { x: 0.005, z: 0.005, count: 40 }),
    ...palm(-0.105, -0.045, 0.21, 0.28, 0.4),
    ...palm(-0.075, -0.09, 0.16, -0.22, 1.2),
    ...palm(0.095, -0.075, 0.185, -0.25, -0.5),
    ...palm(0.125, 0.03, 0.14, 0.3, 0.3),
    ...palm(-0.12, 0.065, 0.13, 0.3, 2),
    ...near(() => [
      ...[[-0.085, 0.09], [0.06, 0.115], [0.125, -0.035], [-0.02, -0.12], [-0.13, 0.01]].map(([x, z], i) => crown(x, 0.016, z, 0.022, 0.02, 0x6f9a3e, i + 3, 9)),
      ...[[0.09, 0.09, 0.018], [0.105, 0.075, 0.011], [-0.06, 0.11, 0.013]].map(([x, z, size]) => rock(x, z, size, stuff("rock", 0xc4a878))),
      ...Array.from({ length: 26 }, (_, i) => bar([Math.cos(i * 0.21 + 2.4) * 0.1, 0, Math.sin(i * 0.21 + 2.4) * 0.1], [Math.cos(i * 0.21 + 2.4) * 0.103, 0.026 + 0.01 * Math.sin(i * 5), Math.sin(i * 0.21 + 2.4) * 0.103], 0.0016, stuff("plain", 0x6f9a3e))),
    ]),
  ],
  mushroom: () =>
    ([[0, -0.02, 1, 0xb8362a], [0.105, 0.05, 0.62, 0xcf7a2f], [-0.095, 0.06, 0.5, 0x8c4aa2], [0.055, 0.105, 0.3, 0xb8362a], [-0.04, 0.1, 0.24, 0xcf7a2f]] as const).flatMap(([x, z, size, color], n) =>
      put(
        [
          turned([[0.036, -0.02], [0.031, 0.01], [0.021, 0.06], [0.0195, 0.12], [0.025, 0.16]], stuff("cloth", 0xe9dec6), { count: 20 }),
          turned([[0.0225, 0.118], [0.037, 0.106], [0.0385, 0.104], [0.0225, 0.124]], stuff("cloth", 0xf0e8d4), { count: 24 }),
          turned([[0.02, 0.158], [0.095, 0.15], [0.104, 0.147]], stuff("crops", 0xd9c7a4), { count: 30 }),
          turned(Array.from({ length: 10 }, (_, i): [number, number] => [0.106 * Math.cos((i / 9) * 1.57) ** 0.85, 0.146 + 0.086 * Math.sin((i / 9) * 1.57)]), stuff("plain", color, { metal: 0.02 }), { count: 32 }),
          ...near(() =>
            Array.from({ length: 17 }, (_, i) => {
              const [a, up] = [i * 2.4 + n, 0.14 + 0.8 * (((i * 5) % 17) / 17)];
              const r = 0.104 * Math.cos(up * 1.57) ** 0.85;
              return part(new THREE.IcosahedronGeometry(0.007 + 0.005 * ((i * 3) % 4) * 0.33, 1).scale(1, 0.45, 1), stuff("plaster", 0xf6eedc), { x: Math.cos(a) * r, y: 0.147 + 0.086 * Math.sin(up * 1.57), z: Math.sin(a) * r, smooth: 1.2 });
            }),
          ),
        ],
        { x, z, size, turn: n },
      ),
    ),
  bones: () => bones(),
  spring: () => [
    ...around(13, 0.118, (x, z, angle, i) => [rock(x * (1 + 0.08 * Math.sin(i * 4)), z * (1 + 0.08 * Math.sin(i * 4)), 0.029 + 0.011 * Math.sin(angle * 3 + i), i % 2 ? ROCK : ROCK2, 0.004)]),
    ...near(() => around(17, 0.155, (x, z, _, i) => [rock(x * (1 + 0.1 * Math.sin(i * 9)), z * (1 + 0.1 * Math.sin(i * 9)), 0.009 + 0.005 * Math.sin(i * 3), ROCK2)])),
    turned([[0.12, 0.013], [0, 0.013]], stuff("ripples", 0x46bcc8, { glow: 0.12 }), { count: 36 }),
    rock(-0.03, -0.12, 0.062, ROCK, 0.035),
    rock(0.04, -0.13, 0.052, ROCK2, 0.024),
    ...cloud([[0.02, 0.055, 0.01, 0.015], [-0.025, 0.09, -0.02, 0.02], [0.012, 0.13, -0.012, 0.025], [0.03, 0.172, 0.0, 0.017]]),
    ...near(() => [[-0.115, 0.055], [0.12, -0.045], [0.085, 0.105]].map(([x, z], i) => crown(x, 0.02, z, 0.024, 0.022, 0x5f8a3c, i + 5, 10))),
  ],
  wreck: () => [
    ...boat({ size: 1.25 }, false, 0x66482f).map((p) => p.rotateX(0.16).rotateZ(0.5).translate(0, -0.012, 0)),
    bar([0.012, 0.02, 0.01], [-0.105, 0.17, 0.03], 0.0085, stuff("bark", 0x5a4028)),
    bar([-0.1, 0.165, 0.028], [-0.165, 0.122, 0.075], 0.0068, stuff("bark", 0x5a4028)),
    bar([-0.105, 0.098, -0.035], [-0.04, 0.14, 0.09], 0.005, stuff("bark", 0x5a4028)),
    ...near(() => [
      part(torn(0.085, 0.062), dyed(LINEN, 0xb8ab8c), { x: -0.075, y: 0.09, z: 0.025, turn: -1.05, smooth: 1 }),
      ...[-0.04, 0.005, 0.05].map((z) => rope([[0.035, -0.01, z], [0.072, 0.04, z], [0.068, 0.105, z]], 0.0042, stuff("bark", 0x66482f), 5, 0.002)),
      ...[[0.13, 0.05, 0.5], [0.11, -0.07, 1.8], [-0.12, -0.06, 0.2]].map(([x, z, turn]) => box(0.062, 0.004, 0.012, PLANKS, { x, y: 0.007, z, turn })),
    ]),
    rock(0.1, 0.115, 0.045, ROCK),
    rock(0.125, 0.085, 0.028, ROCK2),
    rock(-0.09, -0.105, 0.055, ROCK2),
    rock(-0.055, -0.13, 0.034, ROCK),
    ...barrel(0.125, 0.0, 0.0095),
  ],
  airship: () => airship(),
  wagon: () => [...wagon({ x: 0.012, z: -0.035 }, 0xe6dabd), ...wagon({ x: 0.04, z: -0.215, turn: 0.12 }, 0xc9a877), ...ox({ x: -0.012, z: 0.098 }), ...ox({ x: 0.034, z: 0.1 }), ...near(() => [bar([0.012, 0.03, 0.04], [0.012, 0.036, 0.125], 0.0035, WOOD), bar([-0.018, 0.047, 0.118], [0.04, 0.047, 0.12], 0.0035, WOOD)])],
  lair: () => [
    ...around(9, 0.135, (x, z, angle, i) => {
      if (angle > 1.1 && angle < 2.1) return [];
      const tall = 0.13 + 0.055 * Math.sin(i * 2.3);
      return [spire(x, z, 0.036, tall, i)];
    }),
    ...around(26, 0.07, (x, z, angle, i) => {
      const [r, y] = [1 + 0.12 * Math.sin(i * 5), 0.007 + 0.012 * (i % 3)];
      const long = 0.036 + 0.012 * Math.sin(i * 3);
      return [bar([x * r - Math.sin(angle + 0.25) * long, y, z * r + Math.cos(angle + 0.25) * long], [x * r + Math.sin(angle - 0.2) * long, y + 0.014 * Math.sin(i * 7), z * r - Math.cos(angle - 0.2) * long], 0.0062, dyed(WOOD, i % 2 ? 0x6b4e30 : 0x856340))];
    }),
    turned([[0.066, 0.012], [0.04, 0.004], [0, 0.003]], stuff("thatch", 0x9a7d48), { count: 20 }),
    ...[[0.004, 0.022, 0x6fa352], [-0.032, -0.016, 0x8d56a8], [0.034, -0.014, 0xd6a138], [0.002, -0.045, 0x4c8fb0]].map(([x, z, color], i) =>
      part(egg(0.0215), stuff("rubble", color, { metal: 0.15 }), { x, y: 0.031, z, turn: i, smooth: 1 }),
    ),
    ...near(() => [bar([0.1, 0.006, 0.1], [0.13, 0.008, 0.075], 0.0055, BONE), ball(0.0085, BONE, { x: 0.095, y: 0.008, z: 0.105 }, 2), ...skull({ x: -0.105, z: 0.115, size: 0.3, turn: 0.5 })]),
  ],
  treasure: () => treasure(),
  banner: () => [
    rock(0.012, 0, 0.042, ROCK),
    rock(-0.032, 0.02, 0.028, ROCK2),
    rock(0.03, 0.03, 0.022, ROCK2),
    post(0.0062, 0.35, WOOD, {}, 12),
    turned([[0.004, 0], [0.0085, 0.006], [0.0045, 0.012], [0.0065, 0.016], [0.0006, 0.042]], GOLD, { y: 0.348, count: 14 }),
    bar([-0.018, 0.325, 0.004], [0.138, 0.325, 0.004], 0.0062, WOOD),
    ...[-0.02, 0.14].map((x) => ball(0.0058, GOLD, { x, y: 0.325, z: 0.004 }, 2)),
    part(hanging(0.122, 0.175, 0.007), RED, { x: 0.07, y: 0.322, z: 0.004, smooth: 1, light: () => 1 }),
    part(hanging(0.104, 0.155, 0.0085), dyed(RED, 0xd0483a), { x: 0.07, y: 0.32, z: 0.0055, smooth: 1, light: () => 1 }),
    ...near(() => [bar([0.066, 0.325, 0.004], [0.002, 0.348, 0.002], 0.0012, GOLD), bar([0.072, 0.325, 0.004], [0.136, 0.33, 0.004], 0.0012, GOLD)]),
    // A sun.
    turned([[0.019, 0], [0.017, 0.003], [0, 0.0045]], GOLD, { count: 24 }).rotateX(Math.PI / 2).translate(0.07, 0.25, 0.0125),
    ...around(12, 0.0255, (x, y, angle) => [slab([[-0.0028, 0], [0.0028, 0], [0, 0.0105]], 0.002, GOLD).rotateZ(angle - Math.PI / 2).translate(0.07 + x * 0.86, 0.25 + y * 0.86, 0.0135)]),
  ],
  rocket: () => rocket(),
  dome: () => [
    ...([[0, 0, 0.12], [0.18, 0.055, 0.068], [-0.15, 0.105, 0.058]] as const).flatMap(([x, z, size]) => [
      turned([[size * 1.12, -0.04], [size * 1.12, 0.012], [size * 1.06, 0.02], [size, 0.02]], WHITE, { x, z, count: 40 }),
      ...near(() => around(Math.round(size * 150), size * 1.085, (a, b, angle) => [box(0.01, 0.006, 0.003, LIT, { x: x + a, y: 0.012, z: z + b, turn: Math.PI / 2 - angle })])),
      part(new THREE.IcosahedronGeometry(size * 0.985, 3), stuff("plain", 0x9fd9ee, { metal: 0.3, glow: 0.12 }), { x, y: 0.016, z, light: () => 1 }),
      ...near(() => frame(size, x, 0.016, z)),
    ]),
    ...[[0.1, 0.03, 0.135, 0.042], [-0.085, 0.06, -0.115, 0.08]].map(([a, b, c, d]) => part(new THREE.CapsuleGeometry(0.0185, Math.hypot(c - a, d - b), 4, 16).rotateX(Math.PI / 2).rotateY(Math.atan2(c - a, d - b)), WHITE, { x: (a + c) / 2, y: 0.018, z: (b + d) / 2, smooth: 1 })),
    ...near(() => [bar([0, 0.13, 0], [0, 0.205, 0], 0.0025, STEEL), ball(0.0042, stuff("plain", 0xff5a3c, { glow: 1 }), { y: 0.206 }, 2)]),
    ...[0, 1, 2].flatMap((i) => put([bar([0, -0.01, 0], [0, 0.034, 0], 0.003, STEEL), box(0.05, 0.002, 0.03, stuff("glass", 0x3d5fa0, { metal: 0.4 })).rotateX(0.5).translate(0, 0.036, 0)], { x: 0.065 + i * 0.056, z: 0.15 - i * 0.004 })),
  ],
  antenna: () => mast(),
  cave: () => hollow(),
  bridge: () => bridge(),
  stones: () => [
    ...around(9, 0.138, (x, z, angle, i) => {
      if (i === 7) return [part(menhir(0.11, 5).rotateZ(1.45), GREY2, { x: x * 1.1, y: 0.015, z: z * 1.1, turn: 0.6, smooth: 0.6 })];
      return [part(menhir(0.115 + 0.006 * Math.sin(i * 3), i), GREY2, { x, z, turn: Math.PI / 2 - angle, smooth: 0.6 })];
    }),
    // Stones that lie across.
    ...[0, 1, 2, 4].map((i) => {
      const [a, b] = [(i / 9) * 6.283, ((i + 1) / 9) * 6.283];
      const mid = (a + b) / 2;
      return part(menhir(0.1, i + 20).rotateZ(Math.PI / 2).translate(0.05, 0, 0), GREY2, { x: Math.cos(mid) * 0.13, y: 0.12, z: Math.sin(mid) * 0.13, turn: Math.PI / 2 - mid, smooth: 0.6 });
    }),
    ...around(3, 0.062, (x, z, angle, i) => [part(menhir(0.15, i + 9), GREY2, { x, z, turn: Math.PI / 2 - angle, smooth: 0.6 })], 3.6),
    rock(0, 0.012, 0.032, GREY2, 0.006, 0.45),
    turned([[0.19, -0.02], [0.165, 0.003], [0, 0.004]], MOSS, { count: 28 }),
  ],
  tree: () => [
    turned([[0.062, -0.03], [0.036, 0.014], [0.026, 0.05], [0.0235, 0.1], [0.028, 0.135]], BARK, { count: 12 }),
    ...around(6, 0.052, (x, z, _, i) => [rope([[x * 1.35, -0.012, z * 1.35], [x * 0.75, 0.01, z * 0.75], [x * 0.3, 0.05, z * 0.3]], 0.006, BARK, 6, 0.0135 - (i % 2) * 0.003)]),
    ...around(6, 0.092, (x, z, _, i) => [rope([[x * 0.1, 0.11, z * 0.1], [x * 0.5, 0.155, z * 0.5], [x, 0.185 + 0.03 * (i % 3), z]], 0.0125, BARK, 6, 0.004)], 0.4),
    ...around(6, 0.088, (x, z, _, i) => [crown(x, 0.2 + 0.024 * (i % 3), z, 0.066, 0.05, [0x4f7a33, 0x5c8a3a, 0x68953f][i % 3], i + 3, 24, 0.85)], 0.4),
    crown(0.01, 0.268, 0, 0.082, 0.056, 0x6c9a42, 12, 30, 0.8),
    crown(-0.008, 0.215, 0.0, 0.08, 0.05, 0x466f30, 14, 24, 0.9),
    ...near(() => [[0.07, 0.06], [-0.075, 0.03], [0.02, -0.08]].map(([x, z], i) => crown(x, 0.01, z, 0.014, 0.012, 0x6c9440, i, 7))),
  ],
  ship: () => boat({ size: 1.4 }),
  portal: () => [
    ...[0, 1, 2].map((i) => turned([[0.172 - i * 0.024, i ? 0 : -0.05], [0.17 - i * 0.024, 0.012 + i * 0.011], [0, 0.012 + i * 0.011]], GREY, { count: 32 })),
    // Stones in a ring, with a light in each.
    ...around(18, 0.105, (x, y, angle, i) => {
      const p = part(new THREE.BoxGeometry(0.031, 0.036 + 0.003 * (i % 2), 0.036 + 0.004 * (i % 2)), dyed(GREY, i % 2 ? 0xa09a92 : 0x8b857d));
      return [p.rotateZ(angle).translate(x, 0.145 + y, 0), ...near(() => [box(0.008, 0.012, 0.043, stuff("plain", 0x7fe0ff, { glow: 0.8 })).rotateZ(angle).translate(x, 0.145 + y, 0)])];
    }),
    part(swirl(0.0905), stuff("ripples", 0x5fc4ff, { glow: 0.6 }), { y: 0.145, own: false, smooth: 1, light: () => 1 }),
    part(swirl(0.052), stuff("ripples", 0xd6f4ff, { glow: 0.75 }), { y: 0.145, z: 0.0015, smooth: 1, light: () => 1 }),
    ...[-1, 1].flatMap((s) => [part(menhir(0.1, s + 4), GREY2, { x: s * 0.15, z: 0.045, smooth: 0.6 }), rock(s * 0.128, -0.05, 0.028, ROCK)]),
    ...near(() => [0, 1, 2].map((i) => block(0.075 - i * 0.008, 0.008 + i * 0.009, 0.014, PALE, { z: 0.176 - i * 0.012 }, 0.03))),
  ],
  grave: () => [
    ...put(
      [
        block(0.125, 0.01, 0.145, GREY, {}, 0.05),
        block(0.102, 0.088, 0.118, STONE, {}),
        slab([[-0.056, 0], [0.056, 0], [0, 0.04]], 0.118, STONE, { y: 0.088 }),
        ...gable(0.142, 0.13, 0.048, SLATE, { y: 0.085, turn: Math.PI / 2 }),
        ...[-0.044, 0.044].flatMap((x) => column(x, 0.066, 0.008, 0.08, 0.0052, PALE)),
        ...doorway(0.03, 0.058, { y: 0.008, z: 0.059 }, PALE, IRON),
        ...near(() => [box(0.004, 0.024, 0.003, GOLD, { y: 0.142, z: 0.068 }), box(0.014, 0.004, 0.003, GOLD, { y: 0.146, z: 0.068 })]),
      ],
      { x: -0.045, z: -0.06 },
    ),
    ...([[-0.12, 0.075], [-0.07, 0.08], [-0.018, 0.076], [0.036, 0.08], [0.055, 0.015], [0.062, -0.05], [0.11, 0.065], [0.112, 0.0], [0.115, -0.065]] as const).flatMap(([x, z], i) => grave(x, z, i)),
    ...near(() => [
      ...[-0.15, -0.1, -0.05, 0.05, 0.1, 0.15].flatMap((x) => [post(0.0042, 0.034, IRON, { x, z: 0.142 }, 6)]),
      ...[0.012, 0.028].flatMap((y) => [bar([-0.15, y, 0.142], [-0.05, y, 0.142], 0.002, IRON), bar([0.05, y, 0.142], [0.15, y, 0.142], 0.002, IRON)]),
      ...Array.from({ length: 18 }, (_, i) => bar([(i < 9 ? -0.145 : 0.055) + (i % 9) * 0.0112, 0, 0.142], [(i < 9 ? -0.145 : 0.055) + (i % 9) * 0.0112, 0.034, 0.142], 0.0014, IRON)),
    ]),
    ...bare(0.115, -0.125),
  ],
};
const GREY2 = stuff("rock", 0x9b968c);
const WHITE = stuff("plain", 0xe3e7ea);
const STEEL = stuff("metal", 0xb9c0c8, { metal: 0.75 });

/** A tree without leaves. */
const bare = (x: number, z: number) => {
  const OLD = stuff("bark", 0x5f5146);
  return put(
    [
      rope([[0, -0.02, 0], [0.004, 0.05, 0.002], [-0.004, 0.09, 0]], 0.0092, OLD, 7, 0.005),
      ...[[0.05, 0.055, 0.035], [-0.045, 0.06, 0.02], [0.02, 0.07, -0.045], [-0.02, 0.09, -0.02], [0.018, 0.088, 0.02]].flatMap(([a, y, b]) => [
        rope([[0, y - 0.002, 0], [a * 0.5, y + 0.03, b * 0.5], [a, y + 0.05, b]], 0.0042, OLD, 5, 0.0014),
        ...near(() => [rope([[a * 0.5, y + 0.03, b * 0.5], [a * 0.6 - b * 0.4, y + 0.055, b * 0.6 + a * 0.4]], 0.0022, OLD, 4, 0.0007), rope([[a * 0.75, y + 0.042, b * 0.75], [a * 1.1 + b * 0.3, y + 0.048, b * 0.9 - a * 0.3]], 0.0018, OLD, 4, 0.0006)]),
      ]),
    ],
    { x, z },
  );
};

/** A standing stone, `tall` high. */
function menhir(tall: number, seed: number) {
  const next = dice(seed + 40);
  const shape = new THREE.BoxGeometry(0.036, tall, 0.022, 5, 12, 4).translate(0, tall / 2 - 0.012, 0);
  const at = shape.getAttribute("position");
  const [a, b, c] = [next() * 6, next() * 6, next() * 0.25];
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const t = y / tall;
    // Round corners, and uneven sides.
    const corner = Math.max(0, Math.abs(x) / 0.018 + Math.abs(z) / 0.011 - 1.35) * 0.28 + Math.max(0, t - 0.86) * (Math.abs(x) / 0.018) ** 2 * 1.4;
    const swell = 1.05 - 0.22 * t - corner + 0.07 * Math.sin(y * 70 + a + x * 60) + 0.05 * Math.sin(y * 150 + b - z * 90);
    at.setXYZ(i, x * swell, y - Math.max(0, t - 0.8) * (x + 0.018) * c * 8, z * swell);
  }
  return shape;
}
/** A pointed rock that bends inward. */
function spire(x: number, z: number, radius: number, tall: number, seed: number) {
  const shape = new THREE.CylinderGeometry(radius * 0.05, radius, tall, 14, 14, true).translate(0, tall / 2 - 0.02, 0);
  const at = shape.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const [px, y, pz] = [at.getX(i), at.getY(i), at.getZ(i)];
    const t = Math.max(0, y / tall);
    const angle = Math.atan2(pz, px);
    const swell = 1 + 0.16 * Math.sin(angle * 3 + seed) + 0.1 * Math.sin(angle * 5 + y * 60) + 0.07 * Math.sin(y * 110 + seed);
    at.setXYZ(i, px * swell - x * 0.42 * t * t, y, pz * swell - z * 0.42 * t * t);
  }
  return part(shape, stuff("rock", 0x5f5650), { x, z, smooth: 0.55 });
}
const egg = (size: number) => {
  const shape = new THREE.IcosahedronGeometry(size, 5);
  const at = shape.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    const thin = 1 - 0.2 * Math.max(0, y / size);
    at.setXYZ(i, at.getX(i) * thin, y * 1.36, at.getZ(i) * thin);
  }
  return shape;
};
/** Cloth that hangs from a bar and ends in points. */
function hanging(wide: number, long: number, deep: number) {
  const shape = new THREE.PlaneGeometry(1, 1, 18, 14);
  const at = shape.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const [u, v] = [at.getX(i), 0.5 - at.getY(i)];
    const cut = 1 - 0.2 * Math.abs(((u + 0.5) * 3) % 1 - 0.5) * 2 * 0.9;
    at.setXYZ(i, u * wide, -v * long * cut, deep * Math.sin(u * 9 + v * 2) * v);
  }
  return shape;
}
function torn(wide: number, long: number) {
  const shape = new THREE.PlaneGeometry(1, 1, 14, 10);
  const at = shape.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const [u, v] = [at.getX(i), 0.5 - at.getY(i)];
    at.setXYZ(i, u * wide, -v * long * (0.75 + 0.3 * Math.sin(u * 17) * Math.sin(u * 7 + 1)), 0.012 * Math.sin(u * 6 + v * 3) * v);
  }
  return shape;
}
/** A round surface that turns inward. */
function swirl(radius: number) {
  const shape = new THREE.CircleGeometry(radius, 40);
  const at = shape.getAttribute("position");
  for (let i = 0; i < at.count; i++) at.setZ(i, i ? 0 : -0.012);
  return shape;
}
/** The bars between the panes of a dome. */
function frame(size: number, x: number, y: number, z: number): Part[] {
  const shape = new THREE.IcosahedronGeometry(size, 1);
  const at = shape.getAttribute("position");
  const seen = new Set<string>();
  const parts: Part[] = [];
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < at.count; i += 3) {
    for (const [p, q] of [[0, 1], [1, 2], [2, 0]]) {
      a.fromBufferAttribute(at, i + p);
      b.fromBufferAttribute(at, i + q);
      const key = [a, b].map((v) => v.toArray().map((n) => Math.round(n * 2000)).join()).sort().join("|");
      if (seen.has(key) || (a.y < -0.01 && b.y < -0.01)) continue;
      seen.add(key);
      const middle = a.clone().add(b).setLength(size);
      const points: Point[] = [a, middle, b].map((v) => [v.x + x, v.y + y, v.z + z]);
      parts.push(rope(points, 0.0017, WHITE, 4));
    }
  }
  return parts;
}

function volcano() {
  const [count, rings, tall] = [72, 26, 0.215];
  const at = new Float32Array((count + 1) * (rings + 1) * 3);
  const height = (r: number, angle: number) => {
    const rim = 0.052;
    if (r < rim) return tall - 0.05 + 0.05 * (r / rim) ** 3 + 0.006 * Math.sin(angle * 5);
    const t = (r - rim) / (0.225 - rim);
    const gully = 0.02 * Math.sin(Math.min(1, t * 2.2) * 1.57) * (1 - t * 0.7) * (Math.abs(Math.sin(angle * 7 + 1.5 * Math.sin(angle * 3) + t * 1.6)) - 0.5 + 0.5 * Math.abs(Math.sin(angle * 13 + t * 3)) - 0.25);
    return tall * (1 - t) ** 1.55 - 0.02 * t + gully + 0.006 * Math.sin(angle * 4) * (1 - t);
  };
  for (let i = 0; i <= rings; i++) {
    for (let k = 0; k <= count; k++) {
      const angle = ((k % count) / count) * 2 * Math.PI;
      const r = 0.225 * (i / rings) ** 1.1;
      at.set([Math.cos(angle) * r, height(r, angle), Math.sin(angle) * r], (i * (count + 1) + k) * 3);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < rings; i++) for (let k = 0; k < count; k++) {
    const [a, b, c, d] = [i * (count + 1) + k, i * (count + 1) + k + 1, (i + 1) * (count + 1) + k, (i + 1) * (count + 1) + k + 1];
    index.push(a, b, c, b, d, c);
  }
  const shape = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(at, 3));
  shape.setIndex(index);
  const LAVA = stuff("rock", 0xff6a1e, { glow: 1 });
  const flow = (from: number, to: number, wide: number) =>
    rope(
      Array.from({ length: 7 }, (_, i): Point => {
        const r = 0.05 + (i / 6) * to;
        const angle = from + 0.16 * Math.sin(i * 1.4);
        return [Math.cos(angle) * r, height(r, angle) - 0.0005, Math.sin(angle) * r];
      }),
      wide, LAVA, 7, wide * 0.55,
    );
  return [
    part(shape, stuff("rock", 0x5a4e49), { smooth: 0.7 }),
    turned([[0.046, tall - 0.026], [0, tall - 0.024]], LAVA, { count: 24 }),
    flow(1.1, 0.13, 0.0085),
    flow(2.5, 0.08, 0.006),
    flow(0.15, 0.095, 0.0065),
    flow(4.3, 0.1, 0.007),
    ...cloud([[0.005, 0.245, 0, 0.026], [0.022, 0.285, 0.008, 0.034], [0.05, 0.33, 0.004, 0.042], [0.0, 0.3, -0.012, 0.024], [0.088, 0.368, 0.0, 0.034]], 0x8d8681),
  ];
}

const skull = (how: { x?: number; y?: number; z?: number; turn?: number; size?: number }) =>
  put(
    [
      part(new THREE.IcosahedronGeometry(0.04, 4).scale(0.85, 0.72, 1), BONE, { y: 0.06, smooth: 1 }),
      part(new THREE.IcosahedronGeometry(0.03, 4).scale(0.72, 0.5, 1.75), BONE, { y: 0.05, z: 0.05, smooth: 1 }),
      part(new THREE.IcosahedronGeometry(0.026, 3).scale(0.75, 0.26, 2.0), BONE, { y: 0.024, z: 0.043, smooth: 1 }),
      ...[-1, 1].flatMap((s) => [
        ball(0.0115, DARK, { x: s * 0.0225, y: 0.066, z: 0.029 }, 2),
        ball(0.004, DARK, { x: s * 0.0085, y: 0.061, z: 0.094 }, 1),
        rope([[s * 0.024, 0.08, -0.015], [s * 0.05, 0.105, -0.04], [s * 0.056, 0.14, -0.078], [s * 0.05, 0.168, -0.1]], 0.0088, BONE, 8, 0.0012),
        ...near(() => [0.028, 0.044, 0.06, 0.076, 0.09].map((z, i) => part(new THREE.ConeGeometry(0.0032, 0.014, 5).rotateX(Math.PI), BONE, { x: s * (0.0185 - i * 0.0022), y: 0.036, z }))),
      ]),
    ],
    how,
  );

/** The skeleton of a dragon. */
function bones() {
  const spine: Point[] = [[-0.05, 0.02, -0.29], [-0.015, 0.05, -0.23], [0, 0.105, -0.15], [0, 0.14, -0.05], [0, 0.135, 0.04], [0.004, 0.1, 0.115], [0.0, 0.085, 0.16]];
  const curve = new THREE.CatmullRomCurve3(spine.map((p) => new THREE.Vector3(...p)));
  const p = new THREE.Vector3();
  const parts = [rope(spine, 0.0052, BONE, 8, 0.0062), ...skull({ y: 0.012, z: 0.175, size: 0.92 })];
  for (let i = 0; i < 27; i++) {
    curve.getPointAt(0.03 + (i / 26) * 0.93, p);
    const size = 0.0055 + 0.0055 * Math.sin((i / 26) * Math.PI);
    parts.push(...near(() => [box(size * 1.5, size * 1.3, 0.0062, BONE, { x: p.x, y: p.y, z: p.z }), bar([p.x, p.y, p.z], [p.x, p.y + size * 2.3, p.z - 0.006], 0.0032, BONE)]));
  }
  for (let i = 0; i < 9; i++) {
    curve.getPointAt(0.34 + i * 0.05, p);
    const wide = 0.04 + 0.052 * Math.sin(((i + 1) / 10) * Math.PI);
    for (const s of [-1, 1]) parts.push(rope([[p.x, p.y, p.z], [s * wide * 0.8, p.y - 0.012, p.z], [s * wide * 1.05, p.y * 0.5, p.z + 0.006], [s * wide * 0.72, 0.0, p.z + 0.012]], 0.0052, BONE, 7, 0.0026));
  }
  // The bones of its wings and legs.
  for (const s of [-1, 1]) {
    parts.push(
      rope([[0, 0.135, 0.05], [s * 0.1, 0.17, 0.03], [s * 0.155, 0.085, -0.01]], 0.0055, BONE, 7, 0.004),
      ...near(() => [-0.1, -0.05, 0.01].map((z) => rope([[s * 0.155, 0.085, -0.01], [s * 0.185, 0.05, z * 0.7], [s * 0.2, 0.003, z * 1.6]], 0.0034, BONE, 6, 0.0012))),
      rope([[s * 0.01, 0.1, -0.15], [s * 0.055, 0.055, -0.125], [s * 0.06, 0.004, -0.155]], 0.0058, BONE, 7, 0.0038),
    );
  }
  return [...parts, ...near(() => [[0.09, 0.13, 0.013], [-0.1, 0.12, 0.016], [0.1, -0.16, 0.014]].map(([x, z, size]) => rock(x, z, size, ROCK2)))];
}

function statue() {
  const B = BRONZE;
  return [
    ...[0, 1, 2].map((i) => block(0.16 - i * 0.022, 0.009 + i * 0.009, 0.16 - i * 0.022, GREY, {}, i ? 0 : 0.05)),
    block(0.088, 0.085, 0.088, PALE, {}),
    box(0.1, 0.007, 0.1, MARBLE, { y: 0.086 }),
    box(0.096, 0.008, 0.096, MARBLE, { y: 0.031 }),
    ...near(() => [box(0.05, 0.026, 0.002, GOLD, { y: 0.058, z: 0.0445 })]),
    ...put(
      [
        // Boots, legs, a long coat of mail, chest, arms, head with helmet, sword and shield.
        ...[-1, 1].flatMap((s) => [
          turned([[0.0092, 0], [0.0085, 0.016], [0.0105, 0.034], [0.0095, 0.048], [0.014, 0.075]], B, { x: s * 0.0135, z: s * 0.004, count: 14 }),
          part(new THREE.IcosahedronGeometry(0.0085, 3).scale(1, 0.6, 1.8), B, { x: s * 0.0135, y: 0.003, z: 0.007 + s * 0.004, smooth: 1 }),
        ]),
        part(new THREE.CylinderGeometry(0.019, 0.0275, 0.045, 24, 4, true).scale(1, 1, 0.72), B, { y: 0.072, smooth: 1 }),
        turned([[0.0205, 0.09], [0.0205, 0.096]], GOLD, { count: 20 }).scale(1, 1, 0.76),
        part(new THREE.IcosahedronGeometry(0.0275, 5).scale(0.95, 1.12, 0.66), B, { y: 0.118, smooth: 1 }),
        ...[-1, 1].map((s) => part(new THREE.IcosahedronGeometry(0.0115, 3).scale(1.1, 0.9, 1), B, { x: s * 0.027, y: 0.134, smooth: 1 })),
        turned([[0.0062, 0.14], [0.006, 0.152]], B, { count: 12 }),
        ball(0.0112, B, { y: 0.16 }, 4),
        turned([[0.0128, 0.158], [0.0122, 0.166], [0.008, 0.174], [0.0008, 0.179]], B, { count: 18 }),
        ...near(() => [part(new THREE.TorusGeometry(0.0125, 0.0022, 6, 12, Math.PI).rotateY(Math.PI / 2), RED, { y: 0.167, smooth: 1 })]),
        rope([[0.027, 0.134, 0], [0.043, 0.147, 0.006], [0.046, 0.174, 0.012]], 0.0076, B, 10, 0.0055),
        ball(0.0066, B, { x: 0.046, y: 0.178, z: 0.013 }, 3),
        slab([[-0.0035, 0], [0.0035, 0], [0.0026, 0.098], [0, 0.108], [-0.0026, 0.098]], 0.0022, stuff("metal", 0xdfe5e8, { metal: 0.9 }), { x: 0.046, y: 0.188, z: 0.013 }),
        bar([0.036, 0.187, 0.013], [0.056, 0.187, 0.013], 0.0036, GOLD),
        rope([[-0.027, 0.134, 0], [-0.041, 0.116, 0.004], [-0.034, 0.096, 0.02]], 0.0076, B, 10, 0.0055),
        slab([[-0.017, 0.045], [0, 0.049], [0.017, 0.045], [0.0155, 0.02], [0.009, 0.006], [0, -0.002], [-0.009, 0.006], [-0.0155, 0.02]], 0.0036, B, { x: -0.034, y: 0.072, z: 0.027, turn: -0.25 }),
        ...near(() => [slab([[-0.003, 0.012], [0.003, 0.012], [0.003, 0.04], [-0.003, 0.04]], 0.005, GOLD, { x: -0.034, y: 0.072, z: 0.027, turn: -0.25 })]),
        // A cape.
        part(cape(), B, { y: 0.14, z: -0.013, smooth: 1 }),
      ],
      { y: 0.089, size: 1.12 },
    ),
  ];
}
function cape() {
  const shape = new THREE.PlaneGeometry(1, 1, 16, 10);
  const at = shape.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const [u, v] = [at.getX(i) * 2, 0.5 - at.getY(i)];
    at.setXYZ(i, u * (0.026 + 0.014 * v), -v * 0.125, -0.012 * v - 0.004 * Math.cos(u * 8) * v + 0.006 * u * u);
  }
  return shape;
}

function airship() {
  const HULL = stuff("cloth", 0xcf8f48);
  const profile = Array.from({ length: 22 }, (_, i): [number, number] => {
    const t = (i / 21) * 2 - 1;
    return [0.095 * Math.max(0, 1 - Math.abs(t) ** 2.4) ** 0.62, t * 0.205];
  });
  const lift = 0.3;
  return [
    turned(profile, HULL, { count: 32 }).rotateX(Math.PI / 2).translate(0, lift, 0),
    ...[-0.15, -0.09, -0.03, 0.03, 0.09, 0.15].map((z) => {
      const r = 0.095 * (1 - (Math.abs(z) / 0.205) ** 2.4) ** 0.62;
      return part(new THREE.TorusGeometry(r + 0.0004, 0.0026, 5, 40), stuff("bark", 0x7a4a22), { y: lift, z, smooth: 1 });
    }),
    ...near(() => Array.from({ length: 10 }, (_, i) => rope(profile.filter((_, k) => k % 3 === 0 || k === 21).map(([r, z]): Point => [Math.cos(i * 0.6283) * (r + 0.0006), lift + Math.sin(i * 0.6283) * (r + 0.0006), z]), 0.0013, stuff("bark", 0x7a4a22), 4))),
    ball(0.008, GOLD, { y: lift, z: 0.205 }, 2),
    ...boat({ size: 0.92 }, false).map((p) => p.translate(0, 0.085, 0)),
    box(0.05, 0.026, 0.04, PLANKS, { y: 0.136, z: -0.075 }),
    ...near(() => [-1, 1].flatMap((s) => [-0.075, -0.025, 0.025, 0.075].flatMap((z) => [bar([s * 0.038, 0.13, z], [s * 0.066, 0.236, z * 1.25], 0.0014, BEAM), bar([s * 0.038, 0.13, z], [s * 0.062, 0.232, z * 1.25 + 0.045], 0.0011, BEAM)]))),
    // Fins and a propeller.
    ...[0, 1, 2, 3].map((i) => slab([[0.03, -0.13], [0.105, -0.18], [0.105, -0.232], [0.02, -0.2]], 0.0035, RED).rotateX(Math.PI / 2).translate(0, 0, 0).rotateZ((i * Math.PI) / 2 + Math.PI / 4).rotateY(Math.PI).scale(1, 1, 1).rotateY(Math.PI).scale(1, 1, 1).translate(0, lift, 0)),
    bar([0, 0.115, -0.1], [0, 0.115, -0.135], 0.006, IRON),
    ...[0, 1, 2].map((i) => box(0.0075, 0.052, 0.002, PLANKS).translate(0, 0.026, 0).rotateZ(i * 2.094).translate(0, 0.115, -0.135)),
    ...[-1, 1].flatMap((s) => [bar([s * 0.04, 0.12, 0.01], [s * 0.085, 0.135, 0.01], 0.0034, WOOD), turned([[0.0105, -0.018], [0.0125, 0], [0.0095, 0.018], [0, 0.022]], stuff("metal", 0xb0773a, { metal: 0.8 }), { count: 14 }).rotateX(Math.PI / 2).translate(s * 0.09, 0.136, 0.01), ...near(() => [0, 1, 2].map((i) => box(0.0045, 0.024, 0.0014, PLANKS).translate(0, 0.012, 0).rotateZ(i * 2.094).translate(s * 0.09, 0.136, -0.011)))]),
    ...near(() => [ball(0.0055, stuff("plain", 0xffcf6a, { glow: 1 }), { y: 0.155, z: 0.105 }, 2)]),
  ];
}

const wheel = (x: number, y: number, z: number, r: number) => [
  part(new THREE.TorusGeometry(r, r * 0.13, 6, 22).rotateY(Math.PI / 2), WOOD, { x, y, z, smooth: 1 }),
  part(new THREE.CylinderGeometry(r * 0.2, r * 0.2, r * 0.42, 10).rotateZ(Math.PI / 2), IRON, { x, y, z, smooth: 0.7 }),
  ...near(() => Array.from({ length: 8 }, (_, i) => bar([x, y, z], [x, y + Math.sin(i * 0.785) * r, z + Math.cos(i * 0.785) * r], r * 0.1, WOOD))),
];
function wagon(how: { x: number; z: number; turn?: number }, color: number) {
  const cloth = new THREE.CylinderGeometry(0.042, 0.042, 0.13, 20, 12, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2);
  const at = cloth.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const sag = 1 - 0.06 * Math.abs(Math.sin(((at.getZ(i) + 0.065) / 0.13) * Math.PI * 3)) ** 0.6 * -1 - 0.06;
    at.setXYZ(i, at.getX(i) * sag, at.getY(i) * sag * 1.28, at.getZ(i) * (1 + 0.1 * (at.getY(i) / 0.042)));
  }
  return put(
    [
      box(0.066, 0.004, 0.128, PLANKS, { y: 0.036 }),
      ...[-1, 1].flatMap((s) => [box(0.0035, 0.024, 0.13, PLANKS, { x: s * 0.034, y: 0.049 }), ...near(() => [-0.055, 0, 0.055].map((z) => box(0.0048, 0.027, 0.005, BEAM, { x: s * 0.035, y: 0.049, z })))]),
      ...[-1, 1].map((s) => box(0.068, 0.02, 0.0035, PLANKS, { y: 0.047, z: s * 0.0645 })),
      part(cloth, stuff("cloth", color), { y: 0.058, smooth: 1, light: () => 0.92 }),
      ...near(() => [-1, 1].map((s) => part(new THREE.TorusGeometry(0.0425, 0.0018, 5, 20, Math.PI).scale(1, 1.28, 1), WOOD, { y: 0.058, z: s * 0.066, smooth: 1 }))),
      ...[-1, 1].flatMap((s) => [...wheel(s * 0.043, 0.0245, 0.042, 0.021), ...wheel(s * 0.043, 0.0275, -0.042, 0.0245)]),
      ...[0.042, -0.042].map((z) => bar([-0.043, 0.026, z], [0.043, 0.026, z], 0.0045, WOOD)),
      ...barrel(0, -0.05, 0.0085, 0.038),
    ],
    how,
  );
}
function ox(how: { x: number; z: number }) {
  const HIDE = stuff("cloth", 0x76513a);
  return put(
    [
      part(new THREE.CapsuleGeometry(0.0155, 0.037, 6, 14).rotateX(Math.PI / 2).scale(0.95, 1.12, 1), HIDE, { y: 0.0405, smooth: 1 }),
      ball(0.0135, HIDE, { y: 0.049, z: 0.02 }, 3),
      part(new THREE.CapsuleGeometry(0.0078, 0.014, 5, 10).rotateX(Math.PI / 2 + 0.35), HIDE, { y: 0.0485, z: 0.0445, smooth: 1 }),
      ball(0.0062, stuff("cloth", 0xc9ac8c), { y: 0.0435, z: 0.0545 }, 2),
      ...[-1, 1].flatMap((a) => [rope([[a * 0.005, 0.054, 0.041], [a * 0.0145, 0.057, 0.042], [a * 0.0175, 0.066, 0.045]], 0.0022, BONE, 6, 0.0006), ...[-1, 1].map((b) => rope([[a * 0.0085, 0.036, b * 0.0205], [a * 0.009, 0.018, b * 0.0215], [a * 0.009, -0.004, b * 0.021]], 0.0052, HIDE, 7, 0.0032))]),
      ...near(() => [rope([[0, 0.05, -0.032], [0, 0.04, -0.038], [0, 0.022, -0.037]], 0.0014, HIDE, 4)]),
    ],
    how,
  );
}

function treasure() {
  const next = dice(11);
  const CHEST = stuff("planks", 0x84542b);
  const coin = (x: number, y: number, z: number) => {
    const shape = new THREE.CylinderGeometry(0.0078, 0.0078, 0.0022, 12).rotateX((next() - 0.5) * 1.3).rotateZ((next() - 0.5) * 1.3);
    return part(shape, GOLD, { x, y, z, smooth: 0.6 });
  };
  const pile = (r: number, tall: number, x: number, y: number, z: number, deep = 1) => part(new THREE.SphereGeometry(r, 18, 8, 0, 6.2832, 0, Math.PI / 2).scale(1, tall / r, deep), GOLD, { x, y, z, smooth: 1 });
  const lid = new THREE.CylinderGeometry(0.056, 0.056, 0.178, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
  const band = (x: number) => part(new THREE.CylinderGeometry(0.0575, 0.0575, 0.012, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), GOLD, { x });
  const top = [part(lid, CHEST), band(-0.07), band(0), band(0.07), box(0.168, 0.004, 0.1, DARK, { y: 0.0 })].map((p) => p.rotateX(-1.05).translate(0, 0.128, -0.075));
  return [
    ...top,
    box(0.178, 0.004, 0.108, CHEST, { y: 0.004 }),
    ...[-1, 1].flatMap((s) => [box(0.178, 0.078, 0.007, CHEST, { y: 0.041, z: s * 0.051 }), box(0.007, 0.078, 0.108, CHEST, { x: s * 0.086, y: 0.041 }), box(0.18, 0.006, 0.0105, GOLD, { y: 0.079, z: s * 0.051 }), box(0.0105, 0.006, 0.11, GOLD, { x: s * 0.086, y: 0.079 })]),
    ...[-0.07, 0.07].map((x) => box(0.012, 0.08, 0.1115, GOLD, { x, y: 0.04 })),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(0.012, 0.014, 0.012, GOLD, { x: a * 0.085, y: 0.006, z: b * 0.05 }))),
    slab([[-0.013, 0.013], [0.013, 0.013], [0.013, -0.008], [0, -0.017], [-0.013, -0.008]], 0.006, GOLD, { y: 0.066, z: 0.056 }),
    ...near(() => [ball(0.0035, DARK, { y: 0.066, z: 0.0592 }, 2)]),
    pile(0.079, 0.03, 0, 0.074, 0, 0.6),
    ...near(() => [
      ...Array.from({ length: 46 }, () => {
        const [a, r] = [next() * 6.28, Math.sqrt(next())];
        return coin(Math.cos(a) * r * 0.072, 0.076 + 0.029 * Math.sqrt(1 - r * r * 0.95), Math.sin(a) * r * 0.042);
      }),
      ...Array.from({ length: 26 }, () => coin(-0.12 + next() * 0.26, 0.003 + next() * 0.004, 0.068 + next() * 0.055)),
    ]),
    pile(0.03, 0.013, 0.085, 0, 0.09),
    pile(0.024, 0.01, -0.07, 0, 0.092),
    // A cup, a crown and gems.
    turned([[0.0095, 0], [0.003, 0.003], [0.0025, 0.013], [0.0095, 0.02], [0.0115, 0.034], [0.0105, 0.034], [0.0085, 0.022], [0, 0.018]], GOLD, { x: 0.042, y: 0.098, z: 0.008, count: 18 }),
    turned([[0.0145, 0], [0.0155, 0.012]], GOLD, { x: -0.034, y: 0.101, z: 0.004, count: 20 }),
    ...around(8, 0.0155, (x, z, angle, i) => [part(new THREE.ConeGeometry(0.0055, 0.014, 4), GOLD, { x: x - 0.034, y: 0.119, z: z + 0.004, turn: angle }), ...near(() => [ball(0.0022, stuff("plain", i % 2 ? 0xd2304a : 0x2f6fe0, { glow: 0.2 }), { x: x * 1.04 - 0.034, y: 0.107, z: z * 1.04 + 0.004 }, 1)])]),
    ...[[0.01, 0.106, 0.018, 0xd8304c], [-0.004, 0.107, -0.012, 0x32b06a], [0.066, 0.093, -0.012, 0x3f78e8], [0.09, 0.016, 0.088, 0xd8304c], [-0.066, 0.013, 0.096, 0x3fc4d8]].map(([x, y, z, color]) => part(new THREE.OctahedronGeometry(0.0075), stuff("plain", color, { glow: 0.25, metal: 0.1 }), { x, y, z, turn: x * 90 })),
  ];
}

function rocket() {
  const [WHITE2, CRIMSON] = [stuff("metal", 0xeef1f3, { metal: 0.15 }), stuff("metal", 0xc4372a, { metal: 0.2 })];
  const FRAME = stuff("metal", 0xc97a2a, { metal: 0.4 });
  const at = (y: number): Point[] => [[-0.115, y, -0.022], [-0.071, y, -0.022], [-0.071, y, 0.022], [-0.115, y, 0.022]];
  return [
    turned([[0.165, -0.05], [0.16, 0.008], [0.12, 0.012], [0.05, 0.012]], stuff("plain", 0x7a8087), { count: 32 }),
    turned([[0.05, 0.012], [0.04, -0.004], [0, -0.004]], stuff("plain", 0x35383d), { count: 24 }),
    turned([[0.031, 0.03], [0.036, 0.05], [0.0405, 0.09], [0.0415, 0.2], [0.038, 0.262]], WHITE2, { count: 32 }),
    turned([[0.038, 0.262], [0.032, 0.3], [0.02, 0.335], [0.0075, 0.358], [0.0008, 0.366]], CRIMSON, { count: 32 }),
    ...near(() => [0.09, 0.2, 0.262].map((y) => turned([[0.0405, y - 0.002], [0.0425, y], [0.0405, y + 0.002]], STEEL, { count: 32 }))),
    turned([[0.0418, 0.205], [0.0412, 0.222]], CRIMSON, { count: 32 }),
    ...[-1, 0, 1].map((i) => turned([[0.0145, 0.008], [0.0105, 0.022], [0.0085, 0.036]], stuff("metal", 0x565b62, { metal: 0.85 }), { x: Math.cos(i * 2.094) * 0.0175, z: Math.sin(i * 2.094) * 0.0175, count: 16 })),
    ...[0, 1, 2, 3].map((i) => put([slab([[0.034, 0.105], [0.072, 0.05], [0.076, 0.012], [0.062, 0.014], [0.032, 0.04]], 0.0045, CRIMSON)], { turn: (i * Math.PI) / 2 + Math.PI / 4 })[0]),
    ...[0.245, 0.17].map((y) => turned([[0.0105, 0], [0.0095, 0.003], [0.0075, 0.003]], STEEL, { count: 18 }).rotateX(Math.PI / 2).translate(0, y, 0.039)),
    ...[0.245, 0.17].map((y) => turned([[0.0078, 0.002], [0, 0.003]], stuff("plain", 0x4fa8d8, { glow: 0.3 }), { count: 18 }).rotateX(Math.PI / 2).translate(0, y, 0.039)),
    // The tower beside it.
    ...at(0).map(([x, , z]) => bar([x, -0.01, z], [x, 0.33, z], 0.0045, FRAME)),
    ...Array.from({ length: 9 }, (_, i) => i * 0.0365 + 0.03).flatMap((y, i) => [
      ...at(y).map((p, k) => bar(p, at(y)[(k + 1) % 4], 0.003, FRAME)),
      ...near(() => at(y).map((p, k) => bar(p, at(y + (i < 8 ? 0.0365 : 0))[(k + 1) % 4], 0.0019, FRAME))),
    ]),
    ...[0.13, 0.255].flatMap((y) => [box(0.044, 0.004, 0.018, STEEL, { x: -0.055, y }), ...near(() => [-1, 1].map((s) => bar([-0.077, y + 0.01, s * 0.009], [-0.034, y + 0.01, s * 0.009], 0.0014, FRAME)))]),
    ...near(() => [bar([-0.093, 0.33, 0], [-0.093, 0.39, 0], 0.0025, STEEL), ball(0.0045, stuff("plain", 0xff4a30, { glow: 1 }), { x: -0.093, y: 0.39 }, 2), ...cloud([[0.09, 0.022, 0.05, 0.022], [0.11, 0.016, 0.02, 0.018], [0.07, 0.016, 0.085, 0.017], [0.085, 0.02, -0.065, 0.02]], 0xe6e6e6)]),
    ...[[0.11, -0.09], [0.075, -0.115]].flatMap(([x, z]) => [turned([[0.018, -0.02], [0.018, 0.034], [0.014, 0.044], [0, 0.048]], WHITE2, { x, z, count: 20 })]),
  ];
}

function mast() {
  const [RED2, WHITE2] = [stuff("metal", 0xc4402e, { metal: 0.3 }), stuff("metal", 0xe6eaec, { metal: 0.3 })];
  const parts: Part[] = [block(0.19, 0.008, 0.19, stuff("plain", 0x8a8f94), {}, 0.05)];
  const wide = (y: number) => 0.006 + 0.064 * (1 - y / 0.36) ** 1.25;
  const corners = (y: number): Point[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * wide(y), y + 0.004, b * wide(y)]);
  const floors = [0, 0.065, 0.125, 0.178, 0.225, 0.266, 0.302, 0.334];
  floors.slice(1).forEach((high, i) => {
    const [under, over] = [corners(floors[i]), corners(high)];
    const of = i % 2 ? WHITE2 : RED2;
    under.forEach((from, k) => {
      const next = (k + 1) % 4;
      parts.push(bar(from, over[k], 0.0062 - i * 0.0004, of), bar(over[k], over[next], 0.0036, of), bar(from, over[next], 0.0026, of), bar(under[next], over[k], 0.0026, of));
    });
  });
  const dish = (y: number, turn: number, r: number) => {
    const p = turned(Array.from({ length: 7 }, (_, i): [number, number] => [(i / 6) * r, (i / 6) ** 2 * r * 0.42]), WHITE2, { count: 24, light: () => 0.95 }).rotateX(Math.PI / 2);
    return put([p, bar([0, 0, 0], [0, 0, r * 0.75], 0.0022, STEEL), ball(0.0034, STEEL, { z: r * 0.75 }, 1), bar([0, 0, 0], [0, 0, -wide(y) * 0.8], 0.0045, STEEL)], { x: Math.sin(turn) * (wide(y) + 0.012), y, z: Math.cos(turn) * (wide(y) + 0.012), turn });
  };
  return [
    ...parts,
    box(0.034, 0.004, 0.034, STEEL, { y: 0.302 }),
    bar([0, 0.335, 0], [0, 0.42, 0], 0.0045, WHITE2),
    ...near(() => [0.352, 0.372, 0.392].map((y, i) => bar([-0.018 + i * 0.004, y, 0], [0.018 - i * 0.004, y, 0], 0.0018, STEEL))),
    ball(0.0055, stuff("plain", 0xff4a30, { glow: 1 }), { y: 0.424 }, 2),
    ...dish(0.215, 0.25, 0.033),
    ...dish(0.262, 2.6, 0.024),
    ...dish(0.165, -1.5, 0.027),
    ...put([block(0.05, 0.03, 0.036, stuff("plaster", 0xd4d0c6), {}), box(0.055, 0.004, 0.041, stuff("plain", 0x6b7178), { y: 0.031 }), box(0.012, 0.021, 0.002, DARK, { x: 0.012, y: 0.011, z: 0.0185 })], { x: 0.0, y: 0.008, z: 0.0 }),
    ...near(() => [-1, 1].flatMap((a) => [-1, 1].map((b) => post(0.003, 0.026, STEEL, { x: a * 0.09, z: b * 0.09 }, 6)))),
  ];
}

function bridge() {
  const [long, wide] = [0.46, 0.074];
  const top = (x: number) => 0.088 - 0.36 * x * x * 1.05;
  const outline: [number, number][] = [];
  for (let i = 0; i <= 24; i++) outline.push([(i / 24 - 0.5) * long, top((i / 24 - 0.5) * long)]);
  outline.push([long / 2, -0.05], [-long / 2, -0.05]);
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const holes: [number, number, number][] = [[0, 0.05, 0.012], [-0.117, 0.036, 0.0], [0.117, 0.036, 0.0]];
  for (const [x, r, y] of holes) shape.holes.push(new THREE.Path().moveTo(x - r, -0.045).lineTo(x + r, -0.045).lineTo(x + r, y).absarc(x, y, r, 0, Math.PI, false).lineTo(x - r, -0.045));
  const road = new THREE.PlaneGeometry(long, wide, 24, 1).rotateX(-Math.PI / 2);
  const at = road.getAttribute("position");
  for (let i = 0; i < at.count; i++) at.setY(i, top(at.getX(i)) + 0.0012);
  const rail = (s: number) => {
    const line = [...Array.from({ length: 25 }, (_, i): [number, number] => [(i / 24 - 0.5) * long, top((i / 24 - 0.5) * long) + 0.017]), ...Array.from({ length: 25 }, (_, i): [number, number] => [(0.5 - i / 24) * long, top((0.5 - i / 24) * long) - 0.004])];
    return slab(line, 0.008, STONE, { z: (s * wide) / 2 });
  };
  return [
    part(new THREE.ExtrudeGeometry(shape, { depth: wide, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -wide / 2), STONE),
    part(road, stuff("cobble", 0x9d9484), { smooth: 0.5 }),
    rail(-1),
    rail(1),
    // Stones around the arches.
    ...near(() =>
      holes.flatMap(([x, r, y]) =>
        [-1, 1].flatMap((s) => Array.from({ length: 13 }, (_, i) => {
          const angle = ((i + 0.5) / 13) * Math.PI;
          return box(0.0105, r * 0.2, 0.004, dyed(PALE, i % 2 ? 0xcfc4ac : 0xb9ad95)).rotateZ(angle - Math.PI / 2).translate(x + Math.cos(angle) * r * 1.1, y + Math.sin(angle) * r * 1.1, (s * wide) / 2 + s * 0.0012);
        })),
      ),
    ),
    ...[-0.066, 0.066].flatMap((x) => [-1, 1].map((s) => part(new THREE.CylinderGeometry(0.014, 0.016, 0.075, 3, 1).rotateY(s > 0 ? 0 : Math.PI), STONE, { x, y: 0.0, z: s * (wide / 2 + 0.006) }))),
    ...[-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [block(0.017, 0.05, 0.017, PALE, { x: (a * long) / 2 - a * 0.008, z: (b * wide) / 2 }, 0.05), ball(0.0085, PALE, { x: (a * long) / 2 - a * 0.008, y: 0.056, z: (b * wide) / 2 }, 2)])),
    ...near(() => [[-0.16, 0.06, 0.022], [0.17, -0.062, 0.02], [0.07, 0.066, 0.013]].map(([x, z, size]) => rock(x, z, size, ROCK2))),
  ];
}
