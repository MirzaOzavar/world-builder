// Draws the family tree and the organization chart: records as cards, with the lines
// between them.
import { listIn, type Card, type Chart, type Point, type Stroke } from "./charts";
import { signPath, type Look } from "./look";
import { color, colorOfLook, type Camera } from "./network-draw";

export type ChartScene = {
  chart: Chart;
  camera: Camera;
  width: number;
  height: number;
  chosen: string | undefined;
  over: string | undefined;
  /** What the others are to the chosen one. */
  words: Map<string, string> | undefined;
  about: (record: string) => { name: string; look: Look };
};

/** From this zoom on words can be read. */
const WORDS_FROM = 0.3;
const FACE = "Figtree, system-ui, sans-serif";
const ROUND = 9;

const cut = new Map<string, string>();
/** Shortens a text to the room it has. Measuring takes long, so it is remembered. */
function fit(context: CanvasRenderingContext2D, text: string, room: number): string {
  const key = `${context.font} ${room} ${text}`;
  let found = cut.get(key);
  if (found !== undefined) return found;
  found = text;
  if (context.measureText(text).width > room) {
    let [fits, not] = [0, text.length];
    while (not - fits > 1) {
      const half = (fits + not) >> 1;
      if (context.measureText(`${text.slice(0, half)}…`).width <= room) fits = half;
      else not = half;
    }
    found = `${text.slice(0, fits).trimEnd()}…`;
  }
  if (cut.size > 5000) cut.clear();
  cut.set(key, found);
  return found;
}

export function drawChart(context: CanvasRenderingContext2D, scene: ChartScene) {
  const { chart, camera, width, height, chosen, over, words, about } = scene;
  const { zoom } = camera;
  const ratio = devicePixelRatio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  // From here on everything has the size that it has in the chart.
  context.translate(width / 2, height / 2);
  context.scale(zoom, zoom);
  context.translate(-camera.x, -camera.y);

  const matters = (record: string) => record === chosen || !!words?.has(record);
  lines(context, chart.strokes, zoom, chosen, matters);

  const [halfWidth, halfHeight] = [width / 2 / zoom, height / 2 / zoom];
  for (const card of chart.cards) {
    if (Math.abs(card.x - camera.x) > halfWidth + card.width / 2 + 8 || Math.abs(card.y - camera.y) > halfHeight + card.height / 2 + 8) continue;
    const word = words?.get(card.record);
    const weak = !!chosen && !matters(card.record);
    drawCard(context, card, { ...about(card.record), note: word || card.note, chosen: card.record === chosen, over: card.record === over, weak, readable: zoom >= WORDS_FROM });
  }
}

/** Lines that run over each other become one, since they would look thicker there. */
function joined(paths: Point[][]): Path2D {
  const path = new Path2D();
  const along = { x: new Map<number, [number, number][]>(), y: new Map<number, [number, number][]>() };
  for (const points of paths) {
    points.slice(1).forEach((b, i) => {
      const a = points[i];
      if (a.y === b.y) listIn(along.y, a.y).push([Math.min(a.x, b.x), Math.max(a.x, b.x)]);
      else if (a.x === b.x) listIn(along.x, a.x).push([Math.min(a.y, b.y), Math.max(a.y, b.y)]);
      else {
        path.moveTo(a.x, a.y);
        path.lineTo(b.x, b.y);
      }
    });
  }
  for (const way of ["x", "y"] as const) {
    for (const [at, parts] of along[way]) {
      const whole: [number, number][] = [];
      for (const [from, to] of parts.sort((a, b) => a[0] - b[0])) {
        const last = whole.at(-1);
        if (last && from <= last[1]) last[1] = Math.max(last[1], to);
        else whole.push([from, to]);
      }
      for (const [from, to] of whole) {
        path.moveTo(way === "x" ? at : from, way === "x" ? from : at);
        path.lineTo(way === "x" ? at : to, way === "x" ? to : at);
      }
    }
  }
  return path;
}

function lines(context: CanvasRenderingContext2D, strokes: Stroke[], zoom: number, chosen: string | undefined, matters: (record: string) => boolean) {
  // Those of the chosen one lie above the others.
  const ranked = strokes.map((stroke) => {
    if (!chosen) return { stroke, rank: 1 };
    return { stroke, rank: stroke.of.includes(chosen) ? 2 : stroke.of.every(matters) ? 1 : 0 };
  });
  context.lineJoin = context.lineCap = "round";
  for (const rank of [0, 1, 2]) {
    for (const kind of ["line", "couple"] as const) {
      for (const unsure of [false, true]) {
        const paths = ranked.flatMap(({ stroke, rank: own }) => (own === rank && stroke.kind === kind && stroke.unsure === unsure ? stroke.paths : []));
        if (!paths.length) continue;
        context.globalAlpha = [0.4, 0.85, 1][rank];
        context.strokeStyle = color(kind === "couple" ? "faith" : rank === 2 ? "accent" : "other-link");
        // From afar a line does not become thinner than can be seen.
        context.lineWidth = Math.max(rank === 2 ? 2.4 : kind === "couple" ? 2.2 : 1.6, 0.7 / zoom);
        context.setLineDash(unsure ? [6, 7] : []);
        context.stroke(joined(paths));
      }
    }
  }
  context.setLineDash([]);
  context.globalAlpha = 1;
}

type Shown = { name: string; look: Look; note: string; chosen: boolean; over: boolean; weak: boolean; readable: boolean };

function drawCard(context: CanvasRenderingContext2D, card: Card, { name, look, note, chosen, over, weak, readable }: Shown) {
  const own = colorOfLook(look);
  const [left, top] = [card.x - card.width / 2, card.y - card.height / 2];
  const box = new Path2D();
  // One that belongs to the card above it touches it.
  box.roundRect(left, top, card.width, card.height, card.joined ? 4 : ROUND);
  if (chosen) {
    context.strokeStyle = own;
    context.globalAlpha = 0.3;
    context.lineWidth = 9;
    context.stroke(box);
    context.globalAlpha = 1;
  }
  // Lines do not shine through a weak card.
  context.fillStyle = color("back");
  context.fill(box);
  context.globalAlpha = weak ? 0.5 : 1;
  context.fillStyle = `color-mix(in srgb, ${own} ${chosen ? 34 : over ? 24 : card.joined ? 8 : 14}%, ${color("paper")})`;
  context.fill(box);
  context.lineWidth = chosen ? 2.2 : 1.2;
  context.strokeStyle = chosen || over ? own : `color-mix(in srgb, ${own} 55%, ${color("paper")})`;
  context.stroke(box);

  const size = 15;
  context.save();
  context.translate(left + 11, card.y - size / 2);
  context.scale(size / 16, size / 16);
  context.lineWidth = 1.4;
  context.strokeStyle = own;
  context.stroke(signPath(look.sign));
  context.restore();

  const start = left + 34;
  const room = card.width - 34 - 10;
  if (readable) {
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.font = `600 14px ${FACE}`;
    context.fillStyle = chosen ? "#fff" : color("text");
    context.fillText(fit(context, name, room), start, card.y + (note ? -8 : 0.5));
    if (note) {
      context.font = `500 11.5px ${FACE}`;
      context.fillStyle = color("soft");
      context.fillText(fit(context, note, room), start, card.y + 9.5);
    }
  } else {
    // Too small to be read, so a bar tells that a name is there.
    context.globalAlpha *= 0.5;
    context.fillStyle = own;
    context.fillRect(start, card.y - 3, room * 0.75, 6);
  }
  context.globalAlpha = 1;
}
