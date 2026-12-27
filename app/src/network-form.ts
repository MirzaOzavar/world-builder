// Finds the form of the network in space: what is linked pulls, everything else pushes.

/** `size` is the radius of its cell. */
export type Body = { id: string; size: number; x: number; y: number; z: number };
export type Bond = { from: number; to: number };

/** How long a link wants to be, beside the two cells. */
const LENGTH = 120;
const PUSH = 1500;
/** From here on two push each other no more. */
const REACH = 1300;
/** So much room is left between two cells. */
const ROOM = 34;
/** Groups without a link between them do not drift away. */
const GATHER = 0.055;
const DRAG = 0.6;
const DONE = 0.004;

export class Form {
  private readonly speed: Float32Array;
  private readonly at: Float32Array;
  private readonly bonds: { from: number; to: number; long: number; pull: number; share: number }[];
  private readonly cooling: number;

  /** `heat` tells how much may still change: 1 for a new one. */
  constructor(
    readonly bodies: Body[],
    bonds: Bond[],
    private heat: number,
  ) {
    this.speed = new Float32Array(bodies.length * 3);
    this.at = new Float32Array(bodies.length * 3);
    const links = new Uint32Array(bodies.length);
    for (const { from, to } of bonds) {
      links[from]++;
      links[to]++;
    }
    this.bonds = bonds.map(({ from, to }) => ({
      from,
      to,
      long: LENGTH + bodies[from].size + bodies[to].size,
      // One with many links is not torn apart by them.
      pull: 1 / Math.min(links[from], links[to]),
      share: links[from] / (links[from] + links[to]),
    }));
    // Of a large world each step costs more, so there are fewer.
    this.cooling = bodies.length > 1500 ? 0.955 : 0.975;
  }

  get moves() {
    return this.heat > DONE;
  }

  /** The end of the work, wherever it is. */
  rest() {
    this.heat = 0;
  }

  /** Works for this long, and at least one step. */
  work(ms: number) {
    const end = performance.now() + ms;
    do this.step();
    while (this.moves && performance.now() < end);
  }

  private step() {
    const { bodies, bonds, speed, at, heat } = this;
    const count = bodies.length;
    bodies.forEach(({ x, y, z }, i) => at.set([x, y, z], i * 3));
    for (const { from, to, long, pull, share } of bonds) {
      const [a, b] = [from * 3, to * 3];
      const [x, y, z] = [at[b] - at[a], at[b + 1] - at[a + 1], at[b + 2] - at[a + 2]];
      const far = Math.hypot(x, y, z) || 1;
      const by = ((far - long) / far) * pull * heat;
      const [mine, other] = [by * (1 - share), by * share];
      speed[a] += x * mine;
      speed[a + 1] += y * mine;
      speed[a + 2] += z * mine;
      speed[b] -= x * other;
      speed[b + 1] -= y * other;
      speed[b + 2] -= z * other;
    }
    for (let i = 0; i < count; i++) {
      const a = i * 3;
      const { size } = bodies[i];
      const [ax, ay, az] = [at[a], at[a + 1], at[a + 2]];
      let [sx, sy, sz] = [0, 0, 0];
      for (let j = i + 1; j < count; j++) {
        const b = j * 3;
        const x = at[b] - ax;
        const y = at[b + 1] - ay;
        const z = at[b + 2] - az;
        const square = x * x + y * y + z * z + 1;
        if (square > REACH * REACH) continue;
        let by = (-PUSH * heat) / square;
        const least = size + bodies[j].size + ROOM;
        if (square < least * least) by -= (0.25 * (least - Math.sqrt(square))) / least;
        sx += x * by;
        sy += y * by;
        sz += z * by;
        speed[b] -= x * by;
        speed[b + 1] -= y * by;
        speed[b + 2] -= z * by;
      }
      speed[a] += sx - ax * GATHER * heat;
      speed[a + 1] += sy - ay * GATHER * heat;
      speed[a + 2] += sz - az * GATHER * heat;
    }
    bodies.forEach((body, i) => {
      for (let n = i * 3; n < i * 3 + 3; n++) speed[n] *= DRAG;
      body.x += speed[i * 3];
      body.y += speed[i * 3 + 1];
      body.z += speed[i * 3 + 2];
    });
    this.heat *= this.cooling;
  }
}

/** Always the same numbers between 0 and 1 for the same words, so that nothing looks
 * different the next time. */
export function chance(words: string) {
  let state = 2166136261;
  for (let i = 0; i < words.length; i++) state = Math.imul(state ^ words.charCodeAt(i), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A direction in space, each as likely as any other. */
export function direction(next: () => number): [number, number, number] {
  const y = next() * 2 - 1;
  const angle = next() * 2 * Math.PI;
  const flat = Math.sqrt(1 - y * y);
  return [Math.cos(angle) * flat, y, Math.sin(angle) * flat];
}
