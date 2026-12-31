// The clean map that belongs to a map: finding it, correcting it and keeping it.
import { backend, imageUrl, type MapView } from "./backend";
import { FRESH, fromFile, LAND, LONGER_SIDE, toFile, type Asked, type Kind, type Kinds } from "./coast";
import { draw, drawAll, FINER, type Part } from "./coast-draw";
import Finding from "./coast-find?worker";
import { make } from "./dom";
import type { Place } from "./lines";
import type { MapScreen } from "./map";
import { Painted, type Keeping, type Points, type Spot } from "./painted";
import { riverAlong } from "./river";
import { writingOn } from "./writing-of";

/** Below this part of the map, no water worth the name was found. */
const HARDLY = 0.002;

/** The worker that knows the picture of one map. */
class Search {
  private readonly worker = new Finding();
  private last: Promise<unknown> = Promise.resolve();

  static async of(image: string): Promise<{ search: Search; width: number; height: number }> {
    const picture = new Image();
    // Otherwise its points may not be read.
    picture.crossOrigin = "anonymous";
    await new Promise((resolve, reject) => {
      picture.onload = resolve;
      picture.onerror = () => reject(new Error("the map image could not be shown"));
      picture.src = imageUrl(image);
    });
    const { naturalWidth, naturalHeight } = picture;
    const longer = Math.max(naturalWidth, naturalHeight);
    const [width, height] = [naturalWidth, naturalHeight].map((side) => Math.max(2, Math.round((side / longer) * LONGER_SIDE)));
    const canvas = make("canvas");
    Object.assign(canvas, { width, height });
    const c = canvas.getContext("2d", { willReadFrequently: true })!;
    c.imageSmoothingQuality = "high";
    c.drawImage(picture, 0, 0, width, height);
    const { data } = c.getImageData(0, 0, width, height);
    const writing = await writingOn(image);
    const search = new Search();
    search.worker.postMessage({ picture: data, width, height, writing } satisfies Asked, [data.buffer]);
    return { search, width, height };
  }

  /** One after the other, so that each answer belongs to its question. */
  ask(what: Asked): Promise<Uint8Array<ArrayBuffer>> {
    const answer = this.last.catch(() => {}).then(
      () =>
        new Promise<Uint8Array<ArrayBuffer>>((done, failed) => {
          this.worker.onmessage = ({ data }) => done(data);
          this.worker.onerror = (e) => failed(new Error(e.message || "land and water could not be separated"));
          this.worker.postMessage(what);
        }),
    );
    this.last = answer;
    return answer;
  }

  close() {
    this.worker.terminate();
  }
}

/** What was found on maps without a clean map, because it takes a second or two. */
const found = new Map<string, Kinds>();
/** The clean map that was read last. A file never changes under its name. */
let read: { coast: string; kinds: Promise<Kinds> } | undefined;
/** What is land and water on a map, also if it has no clean map yet. */
export async function kindsOf(view: MapView): Promise<Kinds> {
  if (view.coast) {
    if (read?.coast !== view.coast) read = { coast: view.coast, kinds: backend.mapFile(view.coast).then(fromFile) };
    const mine = read;
    return mine.kinds.catch((error) => {
      if (read === mine) read = undefined;
      throw error;
    });
  }
  const known = found.get(view.image);
  if (known) return known;
  const { search, width, height } = await Search.of(view.image);
  try {
    const kinds = { width, height, kinds: await search.ask({ find: true }) };
    found.set(view.image, kinds);
    return kinds;
  } finally {
    search.close();
  }
}

export class Coast extends Painted {
  /** Whether there is any water on the map worth the name. */
  hasWater = true;
  /** Called with each part that was drawn anew. */
  readonly drawn = new Set<(part: Part) => void>();
  private search: Promise<Search> | undefined;
  /** Where the pointer has drawn a river until now. */
  private course: Spot[] = [];
  private lastCourse: Spot[] = [];

  private constructor(
    private readonly image: string,
    { width, height, kinds }: Kinds,
    saved: string | null,
    options: Keeping,
  ) {
    super(width, height, kinds, saved, options);
    Object.assign(this.canvas, { width: width * FINER, height: height * FINER });
  }

  /** Reads the clean map of a map, or makes one if there is none yet. */
  static async open(view: MapView, options: Keeping): Promise<Coast> {
    let coast: Coast;
    if (view.coast) {
      coast = new Coast(view.image, await fromFile(await backend.mapFile(view.coast)), view.coast, options);
    } else {
      const { search, width, height } = await Search.of(view.image);
      try {
        coast = new Coast(view.image, { width, height, kinds: await search.ask({ find: true }) }, null, options);
      } catch (error) {
        search.close();
        throw error;
      }
      coast.search = Promise.resolve(search);
      coast.changes = 1;
      coast.look();
    }
    await drawAll(coast.c, coast.kinds);
    return coast;
  }

  get kinds(): Kinds {
    return { width: this.width, height: this.height, kinds: this.points };
  }

  private look() {
    let wet = 0;
    for (const k of this.points) if (k !== LAND) wet++;
    this.hasWater = wet > HARDLY * this.points.length;
  }

  protected draw(part: Part) {
    draw(this.c, this.kinds, part);
    for (const tell of this.drawn) tell(part);
  }

  protected async drawLarge(part: Part) {
    await drawAll(this.c, this.kinds, part);
    for (const tell of this.drawn) tell(part);
  }

  protected file() {
    return toFile(this.kinds);
  }

  protected changed() {
    this.look();
    super.changed();
  }

  stroke(from: Spot, to: Spot, radius: number, kind: Kind) {
    this.paint(from, to, radius, kind);
  }

  /** One more piece of a river, as the pointer draws it. */
  flow(from: Spot, to: Spot, radius: number) {
    this.course.push(...(this.course.length ? [] : [from]), to);
    this.paint(from, to, radius, FRESH, (i) => this.points[i] === LAND);
  }

  /** What was drawn becomes a river: smooth, and wider toward its mouth. */
  endFlow(radius: number): Points | undefined {
    const { course, stroking, width, height, points } = this;
    this.course = [];
    this.lastCourse = course;
    if (!stroking) return undefined;
    const { before, part } = stroking;
    points.set(before);
    const isWater = (i: number) => before[i] !== LAND;
    const drawn = course.map(({ u, v }): Place => [u * width, v * height]);
    const river = riverAlong(drawn, radius * Math.max(width, height), isWater, width, height);
    river.forEach(({ at: [x, y], half }, i) => {
      const [a, b] = river[Math.max(0, i - 1)].at;
      this.put({ u: a / width, v: b / height }, { u: x / width, v: y / height }, half / Math.max(width, height), FRESH, (n) => !isWater(n));
    });
    const now = this.stroking!.part;
    this.draw([Math.min(part[0], now[0]), Math.min(part[1], now[1]), Math.max(part[2], now[2]), Math.max(part[3], now[3])]);
    return this.endStroke();
  }

  /** Whether the river that was drawn last can settle on the one in the picture. */
  async settle() {
    const { width, height, lastCourse } = this;
    if (lastCourse.length < 2) return false;
    this.lastCourse = [];
    const now = this.changes;
    const river = await (await this.looking()).ask({ along: lastCourse.map(({ u, v }): Place => [u * width, v * height]) });
    // Without a river there, the drawn one stays. So does what was painted meanwhile.
    if (!river.length || this.closed || this.stroking || now !== this.changes) return false;
    await this.undo();
    if (this.closed || this.stroking || now + 1 !== this.changes) return false;
    await this.replace(this.points.map((k, i) => (river[i] && k === LAND ? FRESH : k)) as Points);
    return true;
  }

  /** Looks for land and water in the picture again. What was corrected goes, and undoing
   * brings it back. */
  async findAgain() {
    const now = this.changes;
    const kinds = await (await this.looking()).ask({ find: true });
    if (this.closed || this.stroking || now !== this.changes) return;
    await this.replace(kinds);
  }

  /** Changes the area around a place, as far as its color reaches in the picture. */
  async fill(spot: Spot, kind: Kind) {
    const at = this.pointAt(spot);
    if (at === undefined || this.points[at] === kind) return;
    const now = this.changes;
    const filled = await (await this.looking()).ask({ at, to: kind, kinds: this.points });
    // What was painted meanwhile would be lost.
    if (this.closed || this.stroking || now !== this.changes) return;
    await this.replace(filled);
  }

  /** Finds the realm around a point in the picture. See `Finder.realm`. */
  async realm(at: number, land: Uint8Array): Promise<Points> {
    return (await this.looking()).ask({ realmAt: at, land });
  }

  private looking(): Promise<Search> {
    this.search ??= Search.of(this.image).then(({ search }) => search);
    return this.search.catch((error) => {
      this.search = undefined;
      throw error;
    });
  }

  /** Whether another computer changed it. */
  isBehind(view: MapView) {
    return !!view.coast && this.isOlderThan(view.coast);
  }

  close() {
    if (this.closed) return;
    super.close();
    void this.search?.then((search) => search.close(), () => {});
  }
}

/** Draws the bridges of the roads, where a map shows them by itself. */
export async function drawBridges(map: Pick<MapScreen, "bridge">, view: MapView) {
  if (map.bridge) map.bridge(await kindsOf(view));
}
