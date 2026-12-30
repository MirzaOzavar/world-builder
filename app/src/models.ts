// The small models that stand on a map in 3D. Each is one shape, however many
// parts it has, so all copies of it are drawn at once.
import type * as THREE from "three";
import type { Building } from "./buildings";
import { PLACES } from "./models-places";
import { THINGS } from "./models-things";
import { coarsely, finish, type Part } from "./shapes";
import { grove, GROVES, type ForestStyle } from "./trees";

const SHAPES = { ...PLACES, ...THINGS } as Record<Building, () => Part[]>;
export const ALL_BUILDINGS = Object.keys(SHAPES) as Building[];

const made = new Map<string, THREE.BufferGeometry>();
/** Each shape is made once for the whole window. `far` is one with fewer parts. */
export function building(kind: Building, far = false) {
  const name = `${kind} ${far}`;
  if (!made.has(name)) made.set(name, finish(far ? coarsely(SHAPES[kind]) : SHAPES[kind]()));
  return made.get(name)!;
}

/** Makes the shapes of a map before it is shown, a little at a time, so that the window
 * never stands still. */
export async function prepare(kinds: Building[], forests: ForestStyle[], stop: () => boolean) {
  const steps = [...new Set(kinds)].flatMap((kind) => [() => building(kind), () => building(kind, true)]);
  for (const step of [...steps, ...forests.flatMap((forest) => Array.from({ length: GROVES }, (_, kind) => () => grove(kind, forest)))]) {
    if (stop()) return;
    step();
    await new Promise((next) => setTimeout(next));
  }
}

const heights = new Map<Building, number>();
/** How high each model is. */
export function tallOf(kind: Building): number {
  if (!heights.has(kind)) {
    const shape = building(kind, true);
    shape.computeBoundingBox();
    heights.set(kind, shape.boundingBox!.max.y);
  }
  return heights.get(kind)!;
}

/** The usual size of a building on a map, as a part of its model. */
const USUAL = 0.3;
/** How large each is beside a city, which is 1. The models were made to fill about the
 * same space, so a hut would be as wide as a town. A town is about 70% as wide as a city,
 * a castle 57%, a village 43%, and a single building or thing 20 to 30%: truly it would
 * be less, but then nobody could see it. */
const PROPORTIONS: Record<Building, number> = {
  city: 1, skyline: 1, town: 1, volcano: 0.9, palace: 0.85, castle: 0.8, village: 0.8, banner: 0.8, fort: 0.75, harbour: 0.65,
  market: 0.6, ruin: 0.6, tower: 0.55, library: 0.55, lair: 0.55,
  army: 0.5, gate: 0.5, farm: 0.5, camp: 0.5, temple: 0.5, church: 0.5, pagoda: 0.5, mage: 0.5, arena: 0.5, lighthouse: 0.5, crystal: 0.5, antenna: 0.5,
  portal: 0.5, grave: 0.5, treasure: 0.5, mushroom: 0.5, wreck: 0.5, rocket: 0.5, factory: 0.5, oasis: 0.5,
  inn: 0.45, smithy: 0.45, shrine: 0.45, obelisk: 0.45, statue: 0.45, pyramid: 0.45, stones: 0.45, spring: 0.45, tree: 0.45, cave: 0.45,
  mine: 0.4, ship: 0.4, airship: 0.4, dome: 0.4, bridge: 0.4, wagon: 0.35, bones: 0.3, cabin: 0.25,
};
/** How large a building stands on the map, as a part of its model. `percent` is the size
 * of its pin. */
export const sizeOf = (kind: Building, percent: number) => (PROPORTIONS[kind] * USUAL * percent) / 100;

/** The ground under a building: what it is made of, and how far it goes. Nothing lies
 * under what floats or is a hill itself. */
export type Yard = { surface: "cobble" | "dirt" | "grass" | "sand"; color: number; radius: number };
const [PAVED, EARTH, GREEN] = [0x958b7b, 0x8d7651, 0x73803f];
const yard = (surface: Yard["surface"], color: number, radius: number): Yard => ({ surface, color, radius });
export const YARDS: Partial<Record<Building, Yard>> = {
  village: yard("dirt", EARTH, 0.19), town: yard("cobble", PAVED, 0.25), city: yard("cobble", PAVED, 0.35), castle: yard("dirt", EARTH, 0.27),
  tower: yard("dirt", EARTH, 0.13), farm: yard("dirt", EARTH, 0.24), camp: yard("dirt", EARTH, 0.19), army: yard("dirt", EARTH, 0.31), mine: yard("dirt", EARTH, 0.25),
  temple: yard("cobble", 0xb3a88f, 0.24), ruin: yard("dirt", EARTH, 0.21), stones: yard("grass", GREEN, 0.25), grave: yard("grass", GREEN, 0.22),
  palace: yard("cobble", 0xb3a88f, 0.32), fort: yard("dirt", EARTH, 0.26), cabin: yard("dirt", EARTH, 0.18), inn: yard("dirt", EARTH, 0.19),
  market: yard("cobble", PAVED, 0.2), mage: yard("dirt", EARTH, 0.17), library: yard("cobble", 0xb3a88f, 0.23), arena: yard("dirt", 0xb8a072, 0.26),
  smithy: yard("dirt", EARTH, 0.18), gate: yard("dirt", EARTH, 0.27), church: yard("cobble", PAVED, 0.22), pagoda: yard("cobble", 0xa09a8a, 0.19),
  shrine: yard("grass", GREEN, 0.2), pyramid: yard("sand", 0xd9c08a, 0.32), obelisk: yard("cobble", 0xb3a88f, 0.14), statue: yard("cobble", PAVED, 0.14),
  crystal: yard("dirt", 0x77707a, 0.16), volcano: yard("dirt", 0x5f5450, 0.32), oasis: yard("sand", 0xdcc48c, 0.29), mushroom: yard("grass", GREEN, 0.19),
  bones: yard("sand", 0xb9a47c, 0.27), wagon: yard("dirt", EARTH, 0.22), lair: yard("dirt", 0x6b5f55, 0.21), treasure: yard("dirt", EARTH, 0.17),
  skyline: yard("cobble", 0x85888c, 0.28), factory: yard("dirt", 0x7d7468, 0.23), rocket: yard("dirt", EARTH, 0.23), dome: yard("dirt", EARTH, 0.28),
  antenna: yard("dirt", EARTH, 0.17), portal: yard("dirt", 0x7d7468, 0.23), tree: yard("grass", GREEN, 0.13), spring: yard("grass", GREEN, 0.2),
};
