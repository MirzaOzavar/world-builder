// A political map: colors painted over the clean map of a map.
import { backend, type PoliticalView } from "./backend";
import { FREE, LAND, SEA, TAKEN, WATER, YES } from "./coast";
import { FINER, TILE, type Part } from "./coast-draw";
import type { Coast } from "./coast-map";
import { fromFile, MOST_COLORS, NONE, toFile, type Color, type Colors } from "./colors";
import { tint, type Piece } from "./colors-draw";
import { Painted, type Keeping, type Points, type Spot } from "./painted";
import { texts } from "./texts";

/** The same colors on a coast that has another number of points. */
function fitted({ width, height, palette, points }: Colors, to: { width: number; height: number }): Colors {
  if (width === to.width && height === to.height) return { width, height, palette, points };
  const now = new Uint8Array(to.width * to.height);
  for (let y = 0, i = 0; y < to.height; y++) {
    const row = Math.floor(((y + 0.5) / to.height) * height) * width;
    for (let x = 0; x < to.width; x++, i++) now[i] = points[row + Math.floor(((x + 0.5) / to.width) * width)];
  }
  return { ...to, palette, points: now };
}

export class Political extends Painted {
  /** Called with each part that was drawn anew. */
  onDrawn = (_: Piece) => {};
  /** Colors that are or were on it. */
  readonly palette: Color[];
  private readonly follow = (part: Part) => this.draw(part);

  private constructor(
    /** Says what is land. It can still be corrected. */
    readonly coast: Coast,
    { width, height, palette, points }: Colors,
    saved: string | null,
    options: Keeping,
  ) {
    super(width, height, points, saved, options);
    this.palette = palette;
    Object.assign(this.canvas, { width: width * FINER, height: height * FINER });
    coast.drawn.add(this.follow);
  }

  static async open(view: PoliticalView, coast: Coast, options: Keeping): Promise<Political> {
    const { width, height } = coast;
    const kept = view.colors && fitted(await fromFile(await backend.mapFile(view.colors)), { width, height });
    const empty = { width, height, palette: [], points: new Uint8Array(width * height) };
    const political = new Political(coast, kept || empty, view.colors, options);
    if (kept) await political.drawLarge([0, 0, width, height]);
    return political;
  }

  get colors(): Colors {
    return { width: this.width, height: this.height, palette: this.palette, points: this.points };
  }

  protected draw(part: Part) {
    const piece = tint(this.coast.kinds, this.colors, part);
    if (!piece) return;
    this.c.putImageData(piece.image, piece.x, piece.y);
    this.onDrawn(piece);
  }

  protected async drawLarge([x0, y0, x1, y1]: Part) {
    for (let y = y0; y < y1; y += TILE) {
      for (let x = x0; x < x1; x += TILE) {
        this.draw([x, y, Math.min(x1, x + TILE), Math.min(y1, y + TILE)]);
        await new Promise((done) => setTimeout(done));
      }
    }
  }

  protected file() {
    return toFile(this.colors);
  }

  /** The number of a color, which is added if it is new. Nothing takes color away. */
  private numberOf(color: Color | undefined) {
    if (!color) return NONE;
    const known = this.palette.findIndex((c) => c.every((n, i) => n === color[i]));
    if (known >= 0) return known + 1;
    if (this.palette.length === MOST_COLORS) throw new Error(texts.tooManyColors);
    return this.palette.push(color);
  }

  stroke(from: Spot, to: Spot, radius: number, color: Color | undefined) {
    const { kinds } = this.coast.kinds;
    // The brush goes over rivers, which stay as they are in the drawing.
    this.paint(from, to, radius, this.numberOf(color), (i) => kinds[i] !== SEA);
  }

  /** Colors the land around a place, up to water and to other colors. */
  async fill(spot: Spot, color: Color | undefined) {
    const at = this.landAt(spot);
    if (at === undefined) return;
    const { width, points } = this;
    const { kinds } = this.coast.kinds;
    const [from, to] = [points[at], this.numberOf(color)];
    if (from === to) return;
    const now = points.slice();
    const open = [at];
    now[at] = to;
    for (let i = open.pop(); i !== undefined; i = open.pop()) {
      const x = i % width;
      for (const next of [x ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (next < 0 || next >= now.length || now[next] !== from || kinds[next] !== LAND) continue;
        now[next] = to;
        open.push(next);
      }
    }
    await this.replace(now);
  }

  /** Colors a realm as it is in the picture, with its islands. */
  async fillAsInPicture(spot: Spot, color: Color | undefined) {
    const at = this.landAt(spot);
    if (at === undefined) return;
    const { points } = this;
    const { kinds } = this.coast.kinds;
    const [from, to] = [points[at], this.numberOf(color)];
    if (from === to) return;
    const before = this.changes;
    const found = await this.coast.realm(at, points.map((p, i) => (kinds[i] !== LAND ? WATER : p === from ? FREE : TAKEN)));
    // What was painted meanwhile would be lost.
    if (this.closed || this.stroking || before !== this.changes) return;
    await this.replace(points.map((p, i) => (found[i] === YES ? to : p)) as Points);
  }

  private landAt(spot: Spot) {
    const at = this.pointAt(spot);
    return at !== undefined && this.coast.kinds.kinds[at] === LAND ? at : undefined;
  }

  close() {
    if (this.closed) return;
    super.close();
    this.coast.drawn.delete(this.follow);
  }
}
