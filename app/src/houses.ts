// Houses, towers and walls, of which the towns and castles on a map in 3D are built.
import { bar, block, box, coarsely, cupola, dice, dyed, near, part, post, put, slab, stuff, turned, type Part, type Place, type Point, type Stuff } from "./shapes";
import * as THREE from "three";

export const PLASTER = stuff("plaster", 0xd9c8a4);
export const STONE = stuff("masonry", 0xb5a88f);
export const GREY = stuff("masonry", 0x938e86);
export const PALE = stuff("masonry", 0xd9d0bc);
export const MARBLE = stuff("plaster", 0xe4dccb);
export const FIELD = stuff("rubble", 0x9a9286);
export const TILES = stuff("tiles", 0x9e5640);
export const SLATE = stuff("slate", 0x565c66);
export const BLUE = stuff("slate", 0x46587f);
export const PLANKS = stuff("planks", 0x85603c);
export const BEAM = stuff("bark", 0x4c3522);
export const WOOD = stuff("bark", 0x7a5838);
export const THATCH = stuff("thatch", 0xb89658);
export const GOLD = stuff("metal", 0xe2ab3c, { metal: 0.9 });
export const IRON = stuff("metal", 0x4b4f57, { metal: 0.7 });
export const RED = stuff("cloth", 0xa53a30);
export const LINEN = stuff("cloth", 0xdccba4);
export const DARK = stuff("plain", 0x1c1713);
export const LIT = stuff("plain", 0xf0b45c, { glow: 0.5 });
export const PANE = stuff("plain", 0x33404f);
export const ROCK = stuff("rock", 0x837b71);
export const ROCK2 = stuff("rock", 0x968c7e);
const ROOFS = [0x9e5640, 0x8d4b38, 0xa8654a, 0x84503f, 0x996048];

/** A roof with two slopes, on the height `y`. Its ridge goes along x. */
export function gable(long: number, wide: number, tall: number, of: Stuff, how: Place = {}, thick = 0.006): Part[] {
  const half = wide / 2;
  const slope = Math.hypot(half, tall);
  const sides = [-1, 1].map((side) => {
    const shape = new THREE.BoxGeometry(long, thick, slope).translate(0, -thick / 2, 0);
    shape.rotateX(side * Math.atan2(tall, half)).translate(0, tall / 2 + thick, (side * half) / 2);
    return part(shape, of);
  });
  return put([...sides, ...near(() => [bar([-long / 2, tall + thick * 0.75, 0], [long / 2, tall + thick * 0.75, 0], thick * 0.9, dyed(BEAM, of.surface === "thatch" ? 0x8a6c3c : of.color), thick * 1.4)])], how);
}
/** The wall under such a roof, at both ends. */
const ends = (long: number, wide: number, tall: number, of: Stuff, y: number) => [slab([[-wide / 2, 0], [wide / 2, 0], [0, tall]], long, of, { y, turn: Math.PI / 2 })];

/** A window in a wall that looks along z. */
export const pane = (x: number, y: number, z: number, wide = 0.0075, tall = 0.011, of = LIT, frame = BEAM) =>
  near(() => [
    box(wide + 0.004, tall + 0.004, 0.002, frame, { x, y, z }),
    box(wide, tall, 0.003, of, { x, y, z }),
    box(0.0012, tall, 0.0038, frame, { x, y, z }),
    box(wide, 0.0012, 0.0038, frame, { x, y, z }),
    box(wide + 0.007, 0.002, 0.005, frame, { x, y: y - tall / 2 - 0.0025, z }),
  ]);
/** A pointed or round opening. */
export function arch(wide: number, tall: number, of: Stuff, how: Place, thick = 0.004, pointed = false) {
  const r = wide / 2;
  const top: [number, number][] = pointed
    ? [[r * 0.8, tall - r * 1.0], [0, tall], [-r * 0.8, tall - r * 1.0]]
    : Array.from({ length: 7 }, (_, i): [number, number] => [r * Math.cos((i * Math.PI) / 6), tall - r + r * Math.sin((i * Math.PI) / 6)]);
  return slab([[-r, 0], [r, 0], ...(pointed ? [[r, tall - r * 1.7] as [number, number]] : []), ...top, ...(pointed ? [[-r, tall - r * 1.7] as [number, number]] : [])], thick, of, how);
}
/** An arch with stones around it. */
export const doorway = (wide: number, tall: number, how: Place, frame = PALE, door = PLANKS, pointed = false) =>
  put([arch(wide * 1.4, tall + wide * 0.2, frame, {}, 0.005, pointed), arch(wide, tall, door, {}, 0.008, pointed)], how);

export type House = Place & { long?: number; wide?: number; tall?: number; roof?: Stuff; walls?: Stuff; frame?: boolean; floors?: number; chimney?: boolean; steep?: number };
/** A house whose ridge goes along x, and whose door looks along z. */
export function house(how: House): Part[] {
  const { long = 0.05, wide = 0.036, tall = 0.03, roof = TILES, walls = PLASTER, frame = walls.surface === "plaster", floors = 1, chimney = true, steep = 0.85 } = how;
  const high = tall * floors;
  const rise = (wide / 2) * 1.15 * steep * 1.35;
  const [x1, z1] = [long / 2, wide / 2];
  const parts = [
    block(long + 0.004, 0.008, wide + 0.004, FIELD, {}, 0.03),
    box(long, high - 0.006, wide, walls, { y: (high + 0.006) / 2 }),
    ...ends(long * 0.995, wide, rise * (wide / (wide * 1.22)), walls, high),
    ...gable(long * 1.16, wide * 1.28, rise * 1.05, roof, { y: high - rise * 0.05 - 0.002 }),
  ];
  const t = 0.0034;
  if (frame) {
    parts.push(
      ...near(() => [
        ...[-1, 1].flatMap((a) => [-1, 1].map((b) => bar([a * x1, 0.006, b * z1], [a * x1, high, b * z1], t * 1.3, BEAM))),
        ...[-1, 1].flatMap((side) =>
          Array.from({ length: floors + 1 }, (_, f) => [
            bar([-x1, Math.max(0.008, f * tall), side * z1], [x1, Math.max(0.008, f * tall), side * z1], t, BEAM, t * 1.6),
            bar([side * x1, Math.max(0.008, f * tall), -z1], [side * x1, Math.max(0.008, f * tall), z1], t, BEAM, t * 1.6),
          ]).flat(),
        ),
        ...[-1, 1].flatMap((side) => [
          bar([side * x1 * 0.95, high - tall + 0.004, z1], [side * x1 * 0.62, high - 0.002, z1], t * 0.8, BEAM, t * 1.2),
          bar([side * x1 * 0.95, high - tall + 0.004, -z1], [side * x1 * 0.62, high - 0.002, -z1], t * 0.8, BEAM, t * 1.2),
          bar([side * (x1 + 0.0006), high, 0], [side * (x1 + 0.0006), high + rise * 0.72, 0], t, BEAM),
          bar([side * x1, high - tall + 0.004, z1 * 0.9], [side * x1, high, z1 * 0.1], t * 0.8, BEAM),
          bar([side * x1, high - tall + 0.004, -z1 * 0.9], [side * x1, high, -z1 * 0.1], t * 0.8, BEAM),
        ]),
      ]),
    );
  }
  for (let f = 0; f < floors; f++) {
    const y = f * tall + tall * 0.56;
    const count = Math.max(1, Math.floor(long / 0.022));
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) / count - 0.5) * long * 0.86;
      if (f > 0 || i !== count >> 1) parts.push(...pane(x, y, z1 + 0.001));
      parts.push(...pane(x, y, -z1 - 0.001));
    }
    parts.push(...near(() => put(pane(0, y, 0), { x: x1 + 0.001, z: 0.004, turn: Math.PI / 2 })));
  }
  const door = ((Math.max(1, Math.floor(long / 0.022)) >> 1) + 0.5) / Math.max(1, Math.floor(long / 0.022)) - 0.5;
  parts.push(...near(() => [box(0.012, 0.0205, 0.003, BEAM, { x: door * long * 0.86, y: 0.0135, z: z1 + 0.001 }), box(0.009, 0.018, 0.0045, PLANKS, { x: door * long * 0.86, y: 0.013, z: z1 + 0.001 })]));
  if (chimney) {
    const top = high + rise * 1.25;
    parts.push(block(0.0085, top, 0.0085, FIELD, { x: -x1 * 0.55, z: -z1 * 0.35 }), ...near(() => [box(0.0115, 0.003, 0.0115, GREY, { x: -x1 * 0.55, z: -z1 * 0.35, y: top }), box(0.005, 0.004, 0.005, DARK, { x: -x1 * 0.55, z: -z1 * 0.35, y: top + 0.002 })]));
  }
  return put(parts, how);
}

/** A house among many: less of it is seen. The number gives each its own look. */
export function home(x: number, z: number, turn: number, seed: number, size = 1): Part[] {
  const next = dice(seed + 3);
  const how = {
    long: 0.034 + next() * 0.014,
    wide: 0.025 + next() * 0.006,
    tall: 0.019,
    floors: next() > 0.45 ? 2 : 1,
    roof: dyed(TILES, ROOFS[Math.floor(next() * ROOFS.length)]),
    walls: dyed(PLASTER, [0xdccba8, 0xd2bd95, 0xe3d8c0, 0xcdb48c][Math.floor(next() * 4)]),
    chimney: next() > 0.4,
  };
  // Seen between others, the timber and the windows are enough on the larger ones.
  return put(next() > 0.5 ? house(how) : small(how), { x, z, turn, size });
}
function small(how: House) {
  const parts = coarsely(() => house(how));
  const { long = 0.04, wide = 0.03, tall = 0.02, floors = 1 } = how;
  for (let f = 0; f < floors; f++) {
    for (const side of [-1, 1]) {
      parts.push(...near(() => [-0.25, 0.25].map((a) => box(0.006, 0.008, 0.002, LIT, { x: a * long, y: (f + 0.55) * tall, z: (side * wide) / 2 }))));
    }
  }
  return parts;
}

export const flag = (x: number, y: number, z: number, of = RED, size = 1): Part[] => {
  const shape = new THREE.PlaneGeometry(0.034 * size, 0.017 * size, 6, 1).translate(0.017 * size, 0, 0);
  const at = shape.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const t = at.getX(i) / (0.034 * size);
    at.setY(i, at.getY(i) * (1 - 0.45 * t));
    at.setZ(i, 0.004 * size * Math.sin(t * 7));
  }
  return [bar([x, y, z], [x, y + 0.042 * size, z], 0.0018, BEAM), ...near(() => [part(shape, of, { x, y: y + 0.033 * size, z, smooth: 1, light: () => 1, bend: (px) => px * 9 })])];
};

export type Tower = Place & { r: number; tall: number; walls?: Stuff; roof?: Stuff | null; count?: number; steep?: number; windows?: number; banner?: boolean; below?: number };
/** A round tower, with a pointed roof or with battlements. */
export function tower({ x = 0, y = 0, z = 0, turn = 0, r, tall, walls = STONE, roof = SLATE, count = 20, steep = 2.5, windows = 3, banner = false, below = 0.06 }: Tower): Part[] {
  const out = r * 1.2;
  const parts = [
    turned([[r * 1.16, -below], [r * 1.12, 0], [r, tall * 0.16], [r * 0.97, tall * 0.78], [out, tall * 0.86], [out, tall]], walls, { count }),
    ...near(() => [turned([[out * 1.02, tall * 0.84], [out * 1.07, tall * 0.85], [out * 1.07, tall * 0.87], [out * 1.02, tall * 0.88]], dyed(PALE, walls.color), { count })]),
  ];
  if (roof) {
    const [wide, high] = [out * 1.22, r * steep];
    parts.push(
      turned([[wide, 0], [wide * 0.99, 0.002], [wide * 0.6, high * 0.32], [wide * 0.28, high * 0.68], [0.0008, high]], roof, { count, y: tall - 0.001 }),
      turned([[0, 0.001], [wide, 0]], BEAM, { count, y: tall - 0.001 }),
      ...near(() => [bar([0, tall + high * 0.96, 0], [0, tall + high + r * 0.35, 0], 0.0022, GOLD)]),
    );
    if (banner) parts.push(...flag(0, tall + high * 0.95, 0));
  } else {
    parts.push(turned([[0, tall * 0.93], [out * 0.8, tall * 0.93], [out * 0.8, tall]], walls, { count }), turned([[out * 0.8, tall], [out, tall]], walls, { count }));
    const teeth = Math.max(6, Math.round((2 * Math.PI * out) / 0.017));
    for (let i = 0; i < teeth; i++) {
      const angle = (i / teeth) * 2 * Math.PI;
      parts.push(box(out * 0.24, 0.011, ((2 * Math.PI * out) / teeth) * 0.58, walls, { x: Math.cos(angle) * out * 0.9, z: Math.sin(angle) * out * 0.9, y: tall + 0.005, turn: -angle }));
    }
    if (banner) parts.push(...flag(0, tall * 0.93, 0));
  }
  for (let i = 0; i < windows; i++) {
    const angle = turn + 0.9 + i * 2.2;
    const y = tall * (0.36 + 0.17 * (i % 3));
    parts.push(...near(() => put([arch(r * 0.3 + 0.002, r * 0.62 + 0.004, dyed(PALE, walls.color), {}, 0.003, true), arch(r * 0.2 + 0.001, r * 0.5 + 0.002, i % 2 ? DARK : LIT, { y: 0.001 }, 0.005, true)], { x: Math.sin(angle) * r * 1.005, z: Math.cos(angle) * r * 1.005, y, turn: angle })));
  }
  return put(parts, { x, y, z });
}

/** A wall with battlements between two places on the ground. */
export function wall([ax, az]: [number, number], [bx, bz]: [number, number], tall: number, of = STONE, thick = 0.016, below = 0.06): Part[] {
  const long = Math.hypot(bx - ax, bz - az);
  const parts = [
    block(long, tall, thick, of, {}, below),
    box(long, 0.003, thick * 1.25, dyed(PALE, of.color), { y: tall * 0.93 }),
    ...near(() => [box(long, 0.0015, thick * 0.6, PLANKS, { y: tall + 0.0008 })]),
  ];
  const teeth = Math.max(2, Math.round(long / 0.016));
  for (let i = 0; i < teeth; i++) {
    const x = ((i + 0.5) / teeth - 0.5) * long;
    parts.push(...[-1, 1].map((side) => box((long / teeth) * 0.58, 0.01, thick * 0.24, of, { x, y: tall + 0.005, z: side * thick * 0.4 })));
  }
  return put(parts, { x: (ax + bx) / 2, z: (az + bz) / 2, turn: -Math.atan2(bz - az, bx - ax) });
}

/** A gate between two towers. It looks along z. */
export const gatehouse = (how: Place & { size?: number }, walls = STONE, roof: Stuff | null = SLATE): Part[] =>
  put(
    [
      ...[-1, 1].flatMap((side) => tower({ x: side * 0.031, r: 0.0155, tall: 0.092, walls, roof, count: 14, windows: 1 })),
      block(0.05, 0.07, 0.024, walls, {}, 0.05),
      ...near(() => [-0.018, -0.006, 0.006, 0.018].map((x) => box(0.0075, 0.009, 0.026, walls, { x, y: 0.0745 }))),
      ...doorway(0.021, 0.036, { z: 0.0125 }),
      ...near(() => [-0.006, 0, 0.006].map((x) => bar([x, 0, 0.0175], [x, 0.03, 0.0175], 0.0014, IRON))),
    ],
    how,
  );

/** A keep: a square tower with smaller ones at its corners. */
export function keep(how: Place, wide: number, tall: number, walls: Stuff, roof: Stuff): Part[] {
  const h = wide / 2;
  return put(
    [
      block(wide, tall, wide, walls, {}, 0.05),
      box(wide * 1.08, 0.005, wide * 1.08, dyed(PALE, walls.color), { y: tall * 0.96 }),
      ...[0, 1, 2, 3].flatMap((i) => put([-0.3, -0.1, 0.1, 0.3].map((x) => box(wide * 0.11, 0.011, 0.006, walls, { x: x * wide * 1.1, y: tall + 0.004, z: h * 1.02 })), { turn: (i * Math.PI) / 2 })),
      ...[-1, 1].flatMap((a) => [-1, 1].flatMap((b) => tower({ x: a * h, z: b * h, r: wide * 0.15, tall: tall * 1.16, walls, roof, count: 14, windows: 1 }))),
      part(new THREE.ConeGeometry(wide * 0.56, wide * 0.55, 4, 1, true).rotateY(Math.PI / 4), roof, { y: tall + wide * 0.27 }),
      ...[0, 1, 2, 3].flatMap((i) => near(() => put([-0.22, 0.22].flatMap((x) => [0.35, 0.66].map((y) => arch(0.009, 0.017, y > 0.5 ? LIT : DARK, { x: x * wide, y: y * tall, z: h }, 0.004, true))), { turn: (i * Math.PI) / 2 }))),
      ...doorway(wide * 0.17, wide * 0.26, { z: h }),
    ],
    how,
  );
}

/** Columns in a row, from one place to another. */
export const column = (x: number, z: number, y: number, tall: number, r: number, of = MARBLE): Part[] => [
  turned([[r * 1.35, 0], [r * 1.35, tall * 0.05], [r, tall * 0.09], [r * 0.84, tall * 0.88], [r * 1.25, tall * 0.94], [r * 1.35, tall]], of, { x, y, z, count: 12 }),
  ...near(() => [box(r * 3, tall * 0.045, r * 3, of, { x, y: y + tall * 0.99, z })]),
];

export { block, box, cupola, post };
export type { Point };
