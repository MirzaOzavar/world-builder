// How far it is between two places of a map, and how long the journey takes.
import type { Relief } from "./heights";
import type { Place } from "./lines";
import { setting } from "./settings";
import Finding from "./travel-find?worker";

/** The size of a map is kept in thousandths of a mile, so that a small one can be exact. */
export const PER_MILE = 1000;
export const LARGEST = 1_000_000;
const KM = 1.609344;

export const GROUNDS = ["road", "open", "forest", "mountain", "water"] as const;
/** What a way leads over. Mountains are all high ground, and water is a river or lake. */
export type Ground = (typeof GROUNDS)[number];
/** Straight through the air, only on roads, on roads and beside them, only beside them, by sea. */
export type Way = "air" | "roads" | "both" | "land" | "sea";

/** Its line on the map, and the miles over each kind of ground. */
export type Found = { line: Place[]; miles: Record<Ground, number>; legs: Leg[] };
/** A straight part of a way over one kind of ground. It begins where the one before ended. */
export type Leg = { to: Place; ground: Ground; miles: number };
export type Measured = Record<Way, Found | undefined>;

/** What the search is told. `size` is that of the map in miles. */
export type Asked = { relief: Relief; from: Place; to: Place; roads: Place[][]; size: Place };

export function measure(asked: Asked): Promise<Measured> {
  const worker = new Finding();
  return new Promise<Measured>((done, failed) => {
    worker.onmessage = ({ data }) => done(data);
    worker.onerror = (e) => failed(new Error(e.message || "the distance could not be measured"));
    worker.postMessage(asked);
  }).finally(() => worker.terminate());
}

export const milesOf = ({ miles }: Pick<Found, "miles">) => GROUNDS.reduce((sum, ground) => sum + miles[ground], 0);

// ---- how long it takes ------------------------------------------------------------------

/** Miles in a day of travel over each kind of ground, and the hours of such a day. */
type Pace = { hours: number; day: Record<Ground, number> };
const pace = (hours: number, road: number, open = road, forest = open, mountain = forest, water = mountain): Pace => ({
  hours,
  day: { road, open, forest, mountain, water },
});

/** On foot a road allows the normal pace of the fifth edition's travel rules, 24 miles a
 * day, and a forest the slow one, 18. Ships and airships have the speed of those rules,
 * day and night, and who flies on a mount covers 8 miles an hour. The others are averages
 * of what is known from history. Away from roads everybody is slower, in line with the
 * effort by which `travel-find` chooses a way. */
const PACES = {
  foot: pace(8, 24, 20, 18, 12),
  horse: pace(8, 32, 27, 22, 15),
  caravan: pace(8, 18, 12, 8, 6),
  army: pace(8, 15, 12, 9, 6),
  courier: pace(10, 60, 40, 30, 20),
  mount: pace(8, 64),
  airship: pace(24, 192),
  sailing: pace(24, 48),
  galley: pace(24, 96),
} satisfies Record<string, Pace>;
export type Traveller = keyof typeof PACES;

const OVERLAND: Traveller[] = ["foot", "horse", "caravan", "army", "courier"];
export const TRAVELLERS: Record<Way, Traveller[]> = {
  air: ["mount", "airship"],
  roads: OVERLAND,
  both: OVERLAND,
  land: OVERLAND,
  sea: ["sailing", "galley"],
};

export const paceOf = (who: Traveller): Pace => PACES[who];

/** In days of travel, which have fewer hours than a day has. */
export const daysOf = ({ miles }: Pick<Found, "miles">, who: Traveller) =>
  GROUNDS.reduce((sum, ground) => sum + miles[ground] / PACES[who].day[ground], 0);

/** Where somebody is on the way after so many days of travel. */
export function placeAfter({ line, legs }: Found, who: Traveller, days: number): Place {
  let from = line[0];
  for (const { to, ground, miles } of legs) {
    const takes = miles / PACES[who].day[ground];
    if (takes > days) return [from[0] + ((to[0] - from[0]) * days) / takes, from[1] + ((to[1] - from[1]) * days) / takes];
    days -= takes;
    from = to;
  }
  return from;
}

// ---- in words -----------------------------------------------------------------------------

/** Exact for a short way, and round for a long one. */
const round = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n < 1 ? 2 : n < 100 ? 1 : 0 });
/** The unit that the user thinks in, how many of them a mile has, and its name. */
export const unit = () => (setting("distances") === "km" ? { perMile: KM, name: "km" } : { perMile: 1, name: "miles" });
/** `write` puts the number of miles, or of kilometers, into words. */
function inUnits(write: (perMile: number) => string, one = false) {
  const [miles, km] = [`${write(1)} ${one ? "mile" : "miles"}`, `${write(KM)} km`];
  return { both: `${miles} (${km})`, miles, km }[setting("distances")];
}
export const distanceInWords = (miles: number) => inUnits((per) => round(miles * per), round(miles) === "1");
export const sizeInWords = ([x, y]: Place) => inUnits((per) => `${round(x * per)} × ${round(y * per)}`);

const count = (n: number, one: string) => {
  const whole = Math.floor(n);
  const text = n % 1 ? `${whole || ""}½` : String(whole);
  return `${text} ${one}${n > 1 ? "s" : ""}`;
};
const half = (n: number) => Math.round(n * 2) / 2;

export function timeInWords(days: number, { hours }: Pace): string {
  const all = days * hours;
  if (all * 60 < 57.5) return count(Math.max(5, Math.round((all * 60) / 5) * 5), "minute");
  if (half(all) < hours) return count(all < 10 ? half(all) : Math.round(all), "hour");
  if (days < 9.75) return count(half(days), "day");
  // Hundreds of days say little by themselves.
  const longer = days < 60 ? "" : days < 700 ? ` (${count(half(days / 30), "month")})` : ` (${count(half(days / 365), "year")})`;
  return `${round(Math.round(days))} days${longer}`;
}
