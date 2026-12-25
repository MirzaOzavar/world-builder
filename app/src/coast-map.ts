// The clean map that belongs to a map: finding it, correcting it and keeping it.
import { backend, imageUrl, type MapView } from "./backend";
import { fromFile, LAND, LONGER_SIDE, toFile, type Asked, type Kind, type Kinds } from "./coast";
import { draw, drawAll, FINER, type Part } from "./coast-draw";
import Finding from "./coast-find?worker";
import { make } from "./dom";

/** Below this part of the map, no water worth the name was found. */
const HARDLY = 0.002;
/** After so long without another change, it is saved. */
const SAVED_AFTER = 15_000;
const MOST_UNDONE = 40;

type Before = { x: number; y: number; width: number; kinds: Uint8Array };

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
    const search = new Search();
    search.worker.postMessage({ picture: data, width, height } satisfies Asked, [data.buffer]);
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

export class Coast {
  readonly canvas = make("canvas");
  /** Called when there is something to undo, or no more. */
  onChange = () => {};
  /** Whether there is any water on the map worth the name. */
  hasWater = true;
  private readonly c = this.canvas.getContext("2d")!;
  private strokes: Before[] = [];
  /** What the stroke that is being painted has changed, and what was there. */
  private painted: { before: Uint8Array; part: Part } | undefined;
  private changes = 0;
  private kept = 0;
  private saving: Promise<void> = Promise.resolve();
  private timer: number | undefined;
  private search: Promise<Search> | undefined;
  private closed = false;

  private constructor(
    private readonly image: string,
    private map: Kinds,
    /** The file with what is shown. */
    private saved: string | null,
    private readonly options: Keeping,
  ) {}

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
    const { width, height } = coast.map;
    Object.assign(coast.canvas, { width: width * FINER, height: height * FINER });
    await drawAll(coast.c, coast.map);
    return coast;
  }

  get kinds(): Kinds {
    return this.map;
  }

  private look() {
    let wet = 0;
    for (const k of this.map.kinds) if (k !== LAND) wet++;
    this.hasWater = wet > HARDLY * this.map.kinds.length;
  }

  // ---- correcting ----------------------------------------------------------------------

  /** Paints from one place to the next, all from 0 to 1. `radius` is a part of the longer side. */
  stroke(from: { u: number; v: number }, to: { u: number; v: number }, radius: number, kind: Kind) {
    const { width, height, kinds } = this.map;
    const r = Math.max(1, radius * Math.max(width, height));
    const [ax, ay, bx, by] = [from.u * width, from.v * height, to.u * width, to.v * height];
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r));
    const x1 = Math.min(width, Math.ceil(Math.max(ax, bx) + r) + 1);
    const y1 = Math.min(height, Math.ceil(Math.max(ay, by) + r) + 1);
    if (x1 <= x0 || y1 <= y0) return;
    this.painted ??= { before: kinds.slice(), part: [x0, y0, x1, y1] };
    const { part } = this.painted;
    this.painted.part = [Math.min(part[0], x0), Math.min(part[1], y0), Math.max(part[2], x1), Math.max(part[3], y1)];
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const [px, py] = [x + 0.5 - ax, y + 0.5 - ay];
        const t = long ? Math.min(1, Math.max(0, (px * (bx - ax) + py * (by - ay)) / long)) : 0;
        if (Math.hypot(px - t * (bx - ax), py - t * (by - ay)) <= r) kinds[y * width + x] = kind;
      }
    }
    draw(this.c, this.map, [x0, y0, x1, y1]);
  }

  /** The stroke is complete, and can be undone as one. */
  endStroke() {
    if (!this.painted) return;
    const { before, part } = this.painted;
    this.painted = undefined;
    this.remember(before, part);
  }

  /** Changes the area around a place, as far as its color reaches in the picture. */
  async fill({ u, v }: { u: number; v: number }, kind: Kind) {
    const { width, height, kinds } = this.map;
    const [x, y] = [Math.floor(u * width), Math.floor(v * height)];
    if (x < 0 || y < 0 || x >= width || y >= height || kinds[y * width + x] === kind) return;
    this.search ??= Search.of(this.image).then(({ search }) => search);
    const search = await this.search.catch((error) => {
      this.search = undefined;
      throw error;
    });
    const now = this.changes;
    const filled = await search.ask({ at: y * width + x, to: kind, kinds });
    // What was painted meanwhile would be lost.
    if (this.closed || this.painted || now !== this.changes) return;
    const part: Part = [width, height, 0, 0];
    for (let i = 0; i < filled.length; i++) {
      if (filled[i] === kinds[i]) continue;
      const [px, py] = [i % width, Math.floor(i / width)];
      [part[0], part[1]] = [Math.min(part[0], px), Math.min(part[1], py)];
      [part[2], part[3]] = [Math.max(part[2], px + 1), Math.max(part[3], py + 1)];
    }
    if (part[2] <= part[0]) return;
    this.map = { width, height, kinds: filled };
    this.remember(kinds, part);
    await drawAll(this.c, this.map, part);
  }

  private remember(before: Uint8Array, [x0, y0, x1, y1]: Part) {
    const { width } = this.map;
    const wide = x1 - x0;
    const kinds = new Uint8Array(wide * (y1 - y0));
    for (let y = y0; y < y1; y++) kinds.set(before.subarray(y * width + x0, y * width + x1), (y - y0) * wide);
    this.strokes.push({ x: x0, y: y0, width: wide, kinds });
    if (this.strokes.length > MOST_UNDONE) this.strokes.shift();
    this.changed();
  }

  get canUndo() {
    return this.strokes.length > 0;
  }

  async undo() {
    const last = this.strokes.pop();
    if (!last) return;
    const { width, kinds } = this.map;
    const rows = last.kinds.length / last.width;
    for (let y = 0; y < rows; y++) {
      kinds.set(last.kinds.subarray(y * last.width, (y + 1) * last.width), (last.y + y) * width + last.x);
    }
    this.changed();
    await drawAll(this.c, this.map, [last.x, last.y, last.x + last.width, last.y + rows]);
  }

  private changed() {
    this.changes++;
    this.look();
    this.onChange();
    clearTimeout(this.timer);
    // Each saved state is a file, so not after every stroke.
    this.timer = window.setTimeout(() => this.save().catch(this.options.onError), SAVED_AFTER);
  }

  // ---- keeping -------------------------------------------------------------------------

  /** Keeps what is land and water, if it was changed. */
  save(): Promise<void> {
    clearTimeout(this.timer);
    const { save } = this.options;
    // One that failed is tried again with the next.
    this.saving = this.saving.catch(() => {}).then(async () => {
      if (!save || this.kept === this.changes) return;
      const now = this.changes;
      this.saved = await save(await toFile(this.map));
      this.kept = now;
    });
    return this.saving;
  }

  /** Whether another computer or an older state brought another one, which then has to be
   * opened. What is being changed here now is newer. */
  isBehind(view: MapView) {
    return !!view.coast && view.coast !== this.saved && this.kept === this.changes;
  }

  close() {
    if (this.closed) return;
    this.save().catch(this.options.onError);
    this.closed = true;
    void this.search?.then((search) => search.close(), () => {});
  }
}

export type Keeping = {
  onError: (error: unknown) => void;
  /** Without it the map is only looked at. Gives back the name of the file. */
  save?: (file: ArrayBuffer) => Promise<string>;
};
