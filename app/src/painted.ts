// What is painted on a map point by point: strokes, undoing them, and keeping the result.
import type { Part } from "./coast-draw";
import { make } from "./dom";

/** After so long without another change, it is saved. */
const SAVED_AFTER = 15_000;
const MOST_UNDONE = 40;

/** A place on a map, from 0 to 1 each way. */
export type Spot = { u: number; v: number };
export type Points = Uint8Array<ArrayBuffer>;
type Before = { x: number; y: number; width: number; points: Uint8Array };

export type Keeping = {
  onError: (error: unknown) => void;
  /** Without it the map is only looked at. Gives back the name of the file. */
  save?: (file: ArrayBuffer) => Promise<string | null>;
};

export abstract class Painted {
  readonly canvas = make("canvas");
  /** Called when there is something to undo, or no more. */
  onChange = () => {};
  protected readonly c = this.canvas.getContext("2d")!;
  /** Counts the changes, to know whether one came while others were being saved. */
  protected changes = 0;
  protected closed = false;
  /** What the stroke that is being painted has changed, and what was there. */
  protected stroking: { before: Points; part: Part } | undefined;
  private strokes: Before[] = [];
  private kept = 0;
  private saving: Promise<void> = Promise.resolve();
  private timer: number | undefined;

  protected constructor(
    readonly width: number,
    readonly height: number,
    protected points: Points,
    /** The file with what is shown. */
    private saved: string | null,
    private readonly options: Keeping,
  ) {}

  /** Draws a small part at once. */
  protected abstract draw(part: Part): void;
  /** Draws a large part, with pauses. */
  protected abstract drawLarge(part: Part): Promise<void>;
  protected abstract file(): Promise<ArrayBuffer>;

  /** The point at a place, if it is on the map. */
  protected pointAt({ u, v }: Spot): number | undefined {
    const [x, y] = [Math.floor(u * this.width), Math.floor(v * this.height)];
    return x < 0 || y < 0 || x >= this.width || y >= this.height ? undefined : y * this.width + x;
  }

  /** Paints from one place to the next, where `may` allows it. `radius` is a part of the
   * longer side. */
  protected paint(from: Spot, to: Spot, radius: number, value: number, may?: (point: number) => boolean) {
    const part = this.put(from, to, radius, value, may);
    if (part) this.draw(part);
  }

  /** The same without drawing it. Gives back what has to be drawn. `value` can depend on
   * what is there. */
  protected put(from: Spot, to: Spot, radius: number, value: number | ((before: number) => number), may?: (point: number) => boolean): Part | undefined {
    const { width, height, points } = this;
    const r = Math.max(1, radius * Math.max(width, height));
    const [ax, ay, bx, by] = [from.u * width, from.v * height, to.u * width, to.v * height];
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r));
    const x1 = Math.min(width, Math.ceil(Math.max(ax, bx) + r) + 1);
    const y1 = Math.min(height, Math.ceil(Math.max(ay, by) + r) + 1);
    if (x1 <= x0 || y1 <= y0) return;
    this.stroking ??= { before: points.slice(), part: [x0, y0, x1, y1] };
    const { part } = this.stroking;
    this.stroking.part = [Math.min(part[0], x0), Math.min(part[1], y0), Math.max(part[2], x1), Math.max(part[3], y1)];
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const [px, py] = [x + 0.5 - ax, y + 0.5 - ay];
        const t = long ? Math.min(1, Math.max(0, (px * (bx - ax) + py * (by - ay)) / long)) : 0;
        if (Math.hypot(px - t * (bx - ax), py - t * (by - ay)) > r) continue;
        const i = y * width + x;
        if (!may || may(i)) points[i] = typeof value === "number" ? value : value(points[i]);
      }
    }
    return [x0, y0, x1, y1];
  }

  /** The stroke is complete, and can be undone as one. Gives back what was there before. */
  endStroke(): Points | undefined {
    if (!this.stroking) return;
    const { before, part } = this.stroking;
    this.stroking = undefined;
    this.remember(before, part);
    return before;
  }

  /** Puts other points in place of all, as one step. Tells whether any is another one. */
  protected async replace(now: Points): Promise<boolean> {
    const { width, height, points: before } = this;
    const part: Part = [width, height, 0, 0];
    for (let i = 0; i < now.length; i++) {
      if (now[i] === before[i]) continue;
      const [x, y] = [i % width, Math.floor(i / width)];
      [part[0], part[1]] = [Math.min(part[0], x), Math.min(part[1], y)];
      [part[2], part[3]] = [Math.max(part[2], x + 1), Math.max(part[3], y + 1)];
    }
    if (part[2] <= part[0]) return false;
    this.points = now;
    this.remember(before, part);
    await this.drawLarge(part);
    return true;
  }

  private remember(before: Points, [x0, y0, x1, y1]: Part) {
    const { width } = this;
    const wide = x1 - x0;
    const points = new Uint8Array(wide * (y1 - y0));
    for (let y = y0; y < y1; y++) points.set(before.subarray(y * width + x0, y * width + x1), (y - y0) * wide);
    this.strokes.push({ x: x0, y: y0, width: wide, points });
    if (this.strokes.length > MOST_UNDONE) this.strokes.shift();
    this.changed();
  }

  get canUndo() {
    return this.strokes.length > 0;
  }

  async undo() {
    const last = this.strokes.pop();
    if (!last) return;
    const rows = last.points.length / last.width;
    for (let y = 0; y < rows; y++) {
      this.points.set(last.points.subarray(y * last.width, (y + 1) * last.width), (last.y + y) * this.width + last.x);
    }
    this.changed();
    await this.drawLarge([last.x, last.y, last.x + last.width, last.y + rows]);
  }

  protected changed() {
    this.changes++;
    this.onChange();
    clearTimeout(this.timer);
    // Each saved state is a file, so not after every stroke.
    this.timer = window.setTimeout(() => this.save().catch(this.options.onError), SAVED_AFTER);
  }

  /** Keeps what was painted, if anything was. */
  save(): Promise<void> {
    clearTimeout(this.timer);
    const { save } = this.options;
    // One that failed is tried again with the next.
    this.saving = this.saving.catch(() => {}).then(async () => {
      if (!save || this.kept === this.changes) return;
      const now = this.changes;
      this.saved = await save(await this.file());
      this.kept = now;
    });
    return this.saving;
  }

  /** Whether another computer or an older state brought another file, which then has to
   * be opened. What is being changed here now is newer. */
  isOlderThan(file: string | null) {
    return file !== this.saved && this.kept === this.changes;
  }

  close() {
    if (this.closed) return;
    this.save().catch(this.options.onError);
    this.closed = true;
  }
}
