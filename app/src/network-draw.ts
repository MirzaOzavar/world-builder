// Draws the network: records as dots, links as lines.
import type { Look } from "./look";
import { signPath } from "./look";
import { onColors } from "./own-colors";

export const KINDS = ["ally", "enemy", "member", "other"] as const;
export type Kind = (typeof KINDS)[number];

export type Dot = { id: string; name: string; look: Look; size: number; x: number; y: number };
/** `bend` is how far the middle of the line is moved aside, for those between the same two. */
export type Line = { id: string; source: Dot; target: Dot; kind: Kind; name: string; inverse: string; unsure: boolean; said: string; bend: number };
/** What is in the middle of the drawing, and how large everything is. */
export type Camera = { x: number; y: number; zoom: number };
export type Scene = {
  dots: Dot[];
  lines: Line[];
  camera: Camera;
  width: number;
  height: number;
  /** The one that was chosen, or else is under the pointer. */
  focus: string | undefined;
  over: string | undefined;
};

/** More names than this at once cannot be read. */
const MOST_NAMES = 220;
/** From this zoom on the dots have their signs. */
const SIGNS_FROM = 0.55;
const LONGEST_NAME = 34;
const LONGEST_WORDS = 44;

const colors = new Map<string, string>();
/** A canvas does not know the names of `theme.css`. */
export function color(name: string): string {
  let found = colors.get(name);
  if (!found) {
    found = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim() || "#fff";
    colors.set(name, found);
  }
  return found;
}
/** The color of what something is about, which the user may have chosen. */
export function colorOfLook({ color: usual, part }: Look): string {
  if (!part) return color(usual);
  let found = colors.get(part);
  if (found === undefined) {
    found = getComputedStyle(document.documentElement).getPropertyValue(`--${part}`).trim();
    colors.set(part, found);
  }
  return found || color(usual);
}
onColors(() => colors.clear());

export const colorOf: Record<Kind, string> = { ally: "ally", enemy: "enemy", member: "member", other: "other-link" };

const shorten = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);

type Box = { left: number; top: number; right: number; bottom: number };

/** Names and what links are called, one after the other. They do not lie over each other. */
export class Words {
  private readonly taken: Box[] = [];

  constructor(private readonly context: CanvasRenderingContext2D) {
    context.textBaseline = "middle";
    context.textAlign = "center";
    context.lineJoin = "round";
  }

  private free(box: Box) {
    return this.taken.every((t) => box.right < t.left || box.left > t.right || box.bottom < t.top || box.top > t.bottom);
  }

  keepFree(x: number, y: number, radius: number) {
    this.taken.push({ left: x - radius, right: x + radius, top: y - radius, bottom: y + radius });
  }

  /** Below what ends at `bottom`. From rank 2 on a name is always written. */
  name(name: string, x: number, bottom: number, rank: number, alpha: number) {
    const { context } = this;
    context.font = `${rank ? 600 : 500} ${rank === 3 ? 15 : 13}px Figtree, system-ui, sans-serif`;
    const text = shorten(name, LONGEST_NAME);
    const half = context.measureText(text).width / 2;
    const middle = bottom + (rank === 3 ? 19 : 12);
    const box = { left: x - half - 3, right: x + half + 3, top: middle - 9, bottom: middle + 9 };
    if (rank < 2 && !this.free(box)) return;
    this.taken.push(box);
    context.globalAlpha = alpha;
    context.lineWidth = 4;
    context.strokeStyle = color("back");
    context.strokeText(text, x, middle);
    context.fillStyle = rank ? "#fff" : color("text");
    context.fillText(text, x, middle);
    context.globalAlpha = 1;
  }

  /** What a link says, seen from one of its ends. `at` gives the point after a part of its
   * line, or nothing where it cannot be seen. */
  link(line: Pick<Line, "source" | "kind" | "name" | "inverse" | "said">, from: string, at: (part: number) => { x: number; y: number } | undefined) {
    const { context } = this;
    const words = (line.source.id === from ? line.name : line.inverse) + (line.said && ` (${line.said})`);
    if (!words) return;
    context.font = "600 12px Figtree, system-ui, sans-serif";
    const text = shorten(words, LONGEST_WORDS);
    const half = context.measureText(text).width / 2 + 8;
    // In the middle, or else a little nearer to one of the two.
    let box: Box | undefined;
    for (const part of [0.5, 0.58, 0.42, 0.66, 0.34]) {
      const point = at(part);
      if (!point) continue;
      const here = { left: point.x - half, right: point.x + half, top: point.y - 10, bottom: point.y + 10 };
      if (!this.free(here)) continue;
      box = here;
      break;
    }
    if (!box) return;
    this.taken.push(box);
    const own = color(colorOf[line.kind]);
    context.fillStyle = color("paper");
    context.strokeStyle = own;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(box.left, box.top, half * 2, 20, 10);
    context.fill();
    context.stroke();
    context.fillStyle = `color-mix(in srgb, ${own} 60%, #fff)`;
    context.fillText(text, box.left + half, box.top + 10.5);
  }
}

/** What a line is pulled to, if there are several between the same two. */
function pulledTo({ source, target, bend }: Line) {
  const [dx, dy] = [target.x - source.x, target.y - source.y];
  const length = Math.hypot(dx, dy) || 1;
  // Those that lead back are bent to the same side as they would be from here.
  const side = source.id < target.id ? 1 : -1;
  const aside = (2 * bend * side) / length;
  return { x: (source.x + target.x) / 2 - dy * aside, y: (source.y + target.y) / 2 + dx * aside };
}

/** The point after this part of a line. */
function along(line: Line, part: number) {
  const { source, target } = line;
  const pull = pulledTo(line);
  const [a, b, c] = [(1 - part) ** 2, 2 * part * (1 - part), part ** 2];
  return { x: a * source.x + b * pull.x + c * target.x, y: a * source.y + b * pull.y + c * target.y };
}

export function draw(context: CanvasRenderingContext2D, scene: Scene) {
  const { dots, lines, camera, width, height, focus, over } = scene;
  const { zoom } = camera;
  const ratio = devicePixelRatio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const at = ({ x, y }: { x: number; y: number }) => ({ x: (x - camera.x) * zoom + width / 2, y: (y - camera.y) * zoom + height / 2 });
  const visible = ({ x, y }: { x: number; y: number }, edge: number) => x > -edge && y > -edge && x < width + edge && y < height + edge;

  const near = new Map<string, Kind>();
  const touching: Line[] = [];
  for (const line of lines) {
    if (line.source.id !== focus && line.target.id !== focus) continue;
    touching.push(line);
    const other = line.source.id === focus ? line.target.id : line.source.id;
    // An alliance says more than that they have met.
    const known = near.get(other);
    if (!known || KINDS.indexOf(line.kind) < KINDS.indexOf(known)) near.set(other, line.kind);
  }

  // Lines of a color are drawn together, which is much quicker.
  const strokes = (some: Line[], thick: number, alpha: number) => {
    for (const kind of KINDS) {
      for (const unsure of [false, true]) {
        const path = new Path2D();
        let any = false;
        for (const line of some) {
          if (line.kind !== kind || line.unsure !== unsure) continue;
          const [a, b] = [at(line.source), at(line.target)];
          path.moveTo(a.x, a.y);
          if (line.bend) {
            const pulled = at(pulledTo(line));
            path.quadraticCurveTo(pulled.x, pulled.y, b.x, b.y);
          } else path.lineTo(b.x, b.y);
          any = true;
        }
        if (!any) continue;
        context.globalAlpha = kind === "other" ? alpha * 0.75 : alpha;
        context.strokeStyle = color(colorOf[kind]);
        context.lineWidth = thick;
        context.setLineDash(unsure ? [7, 6] : []);
        context.stroke(path);
      }
    }
    context.setLineDash([]);
    context.globalAlpha = 1;
  };
  strokes(focus ? lines.filter((l) => !touching.includes(l)) : lines, Math.max(0.6, Math.min(1.8, zoom * 1.6)), focus ? 0.13 : 0.6);
  strokes(touching, Math.max(2, Math.min(3.4, zoom * 2.8)), 1);

  const background = color("back");
  const seen: { dot: Dot; x: number; y: number; radius: number; rank: number }[] = [];
  for (const dot of dots) {
    const place = at(dot);
    const radius = Math.max(2, dot.size * zoom);
    if (!visible(place, radius + 160)) continue;
    const rank = dot.id === focus ? 3 : dot.id === over ? 2 : near.has(dot.id) ? 1 : 0;
    seen.push({ dot, ...place, radius, rank });
  }
  // The important ones stand in front.
  seen.sort((a, b) => a.rank - b.rank || a.dot.size - b.dot.size);
  for (const { dot, x, y, radius, rank } of seen) {
    context.globalAlpha = focus && !rank ? 0.28 : 1;
    const own = colorOfLook(dot.look);
    const kind = near.get(dot.id);
    const ring = kind && dot.id !== focus ? color(colorOf[kind]) : own;
    if (dot.id === focus) {
      context.fillStyle = own;
      context.globalAlpha = 0.28;
      context.beginPath();
      context.arc(x, y, radius + 7, 0, 7);
      context.fill();
      context.globalAlpha = 1;
    }
    const large = zoom >= SIGNS_FROM || (rank > 0 && radius > 6);
    context.beginPath();
    context.arc(x, y, radius, 0, 7);
    context.fillStyle = dot.id === focus || !large ? ring : background;
    context.fill();
    if (!large) continue;
    context.lineWidth = kind ? 2.6 : 1.6;
    context.strokeStyle = ring;
    context.stroke();
    const scale = (radius * 1.15) / 16;
    context.save();
    context.translate(x - 8 * scale, y - 8 * scale);
    context.scale(scale, scale);
    context.lineWidth = 1.4;
    context.lineCap = context.lineJoin = "round";
    context.strokeStyle = dot.id === focus ? background : own;
    context.stroke(signPath(dot.look.sign));
    context.restore();
  }
  context.globalAlpha = 1;

  // Words, the important ones first. Those without room are left out.
  const words = new Words(context);
  const name = ({ dot, x, y, radius, rank }: (typeof seen)[number]) => words.name(dot.name, x, y + radius, rank, focus && !rank ? 0.35 : 1);
  const names = seen.reverse();
  // Words do not cover the dots that matter now.
  for (const { x, y, radius } of names.filter((s) => s.rank)) words.keepFree(x, y, radius);
  for (const one of names.filter((s) => s.rank)) name(one);

  // What the chosen one is to the others.
  for (const line of touching) words.link(line, focus!, (part) => at(along(line, part)));

  // Of a large world only the names of what has the most links, until one comes closer.
  const least = zoom >= 0.75 ? 0 : zoom >= 0.4 ? 9 : 12;
  for (const one of names.filter((s) => !s.rank && s.dot.size >= least).slice(0, MOST_NAMES)) name(one);
  context.globalAlpha = 1;
}
