// Estimates the heights of a drawn map from its picture. This takes a while, so it
// runs beside the window and not in it.
import { LAND } from "./coast";
import { buildingsOn, sizeOf, treesOn } from "./drawn";
import { areas, blurred, closed, distances, mask, opened, seenColors, wider, type Grid, type Mask } from "./grids";
import { CELL, cellsOf, type Points, type Relief } from "./heights";
import { usual, waterBeside } from "./sea-color";
import { seaAround } from "./outline";
import { filledIn, writtenOn } from "./writing";

function estimate({ width, height, finer, data, places, writing, kinds }: Points): Relief {
  const [w, h] = [width * finer, height * finer];
  /** Lengths below are in the 1600 points of the map with which this was tried. */
  const scale = Math.max(w, h) / 1600;
  const written = writtenOn(writing, w, h);
  filledIn(data, written, w, h);
  const [light, red0, yellow0] = seenColors(data);
  const [red, yellow] = [blurred(red0, w, h, 2 * scale), blurred(yellow0, w, h, 2 * scale)];

  // Water is blue or bluish green. Gray and white can be mountains or snow.
  // The last rule is for pale seas, which are hardly blue.
  const isWater = (i: number) => {
    const [r, y] = [red[i], yellow[i]];
    return r + y < 4 && (y < -4 || (r < -7 && y < 2) || (r < -3 && y < -1));
  };
  const wet = waterBeside(red, yellow, w, h, isWater);
  let land = opened(mask(w * h, (i) => !wet(i)), w, h, 2 * scale);
  // On old parchment the water has the color of the land.
  const outside = land.reduce((sum, l) => sum + l, 0) > 0.97 * land.length ? seaAround(light, yellow, written, w, h) : undefined;
  outside?.sea.forEach((s, i) => (s || outside.rivers[i]) && (land[i] = 0));
  const dry = land.reduce((sum, l) => sum + l, 0) / land.length;
  const inner = opened(land, w, h, 12 * scale);
  const usualWarmth = usual(red, inner) + usual(yellow, inner);
  areas(land, w, 1, (area) => {
    // A compass or a title on the sea has the colors of the sea, or none.
    const warmth = area.reduce((sum, i) => sum + red[i] + yellow[i], 0) / area.length;
    const onTheSea = dry < 0.95 && area.length < 0.15 * land.length && warmth < Math.min(6, usualWarmth - 4);
    if (onTheSea || area.length < 120 * scale * scale) for (const i of area) land[i] = 0;
  });
  areas(land, w, 0, (area) => {
    if (area.length < 60 * scale * scale) for (const i of area) land[i] = 1;
  });
  land = closed(land, w, h, 3 * scale);
  // The clean map knows better: it looks closer, and the user may have corrected it.
  if (kinds) {
    const [across, down] = [kinds.width / w, kinds.height / h];
    land = mask(w * h, (i) => kinds.kinds[Math.floor((Math.floor(i / w) + 0.5) * down) * kinds.width + Math.floor(((i % w) + 0.5) * across)] === LAND);
  }
  const inland = distances((i) => !land[i], w, h);
  const offshore = distances((i) => !!land[i], w, h);

  // Mountains are drawn with strokes of light and shadow close together.
  const squares = light.map((l) => l * l);
  const [mean, meanSquare] = [blurred(light, w, h, 2.6 * scale), blurred(squares, w, h, 2.6 * scale)];
  const isForest = (i: number) => red[i] < -9 && yellow[i] > 6;
  const rough = (i: number) => meanSquare[i] - mean[i] ** 2;
  // The dark line of a coast is no part of the ground.
  const even = mask(w * h, (i) => inland[i] > 14 * scale && rough(i) < 60);
  let trees = treesOn({ light, red: red0, yellow: yellow0 }, land, even, w, h, scale);
  // Behind a name goes on what is around it.
  const seen = blurred(Float32Array.from(written, (o) => 1 - o), w, h, 14 * scale);
  const behindNames = (found: Mask) => {
    const here = blurred(Float32Array.from(found, (f, i) => f * (1 - written[i])), w, h, 14 * scale);
    return mask(w * h, (i) => (written[i] ? seen[i] > 0.05 && here[i] > 0.75 * seen[i] : !!found[i]));
  };
  trees = behindNames(trees);
  const wood = wider(trees, w, h, 5 * scale);
  let drawn = mask(w * h, (i) => inland[i] > 4 * scale && !isForest(i) && !wood[i] && !written[i] && rough(i) > 121);
  if (outside) {
    // There the two banks of a river are strokes close together too, but they lead far. The
    // outlines of mountains enclose something.
    const filled = closed(drawn, w, h, 3 * scale);
    areas(filled, w, 0, (area) => {
      if (area.length < 8000 * scale * scale) for (const i of area) filled[i] = 1;
    });
    const thick = opened(filled, w, h, 22 * scale);
    // Where it bends, or under a bridge, a river is broad only for a short way.
    areas(thick, w, 1, (area) => {
      if (area.length < 3200 * scale * scale) for (const i of area) thick[i] = 0;
    });
    areas(mask(w * h, (i) => !!drawn[i] && !thick[i]), w, 1, (area) => {
      const long = sizeOf(area, w).size;
      if (long > 150 * scale && area.length < 42 * scale * long) for (const i of area) drawn[i] = 0;
    });
  }
  const buildings = wider(buildingsOn(light, drawn, writing, w, h, scale), w, h, 5 * scale);
  for (let i = 0; i < drawn.length; i++) if (buildings[i]) drawn[i] = 0;
  drawn = behindNames(drawn);
  // What stands at a pin is a town, a castle or a name.
  const around = 0.02 * Math.max(w, h);
  for (const place of places) {
    const [px, py] = [place.x * w, place.y * h];
    for (let y = Math.max(0, Math.floor(py - around)); y < Math.min(h, py + around); y++) {
      for (let x = Math.max(0, Math.floor(px - around)); x < Math.min(w, px + around); x++) {
        if (Math.hypot(x - px, y - py) < around) drawn[y * w + x] = 0;
      }
    }
  }
  drawn = closed(drawn, w, h, 7 * scale);
  const cores = opened(drawn, w, h, 10 * scale);
  const [reach, edge] = [distances((i) => !!cores[i], w, h), distances((i) => !!drawn[i], w, h)];
  const mountain = mask(w * h, (i) => !!land[i] && reach[i] <= 9 * scale && edge[i] <= 5 * scale);
  // What is small and stands on both banks of a river is a bridge.
  const stream = mask(w * h, (i) => !land[i]);
  const broad = opened(stream, w, h, 14 * scale);
  const isBridge = (area: Parameters<typeof sizeOf>[0]) => {
    const { size, x0, x1, y0, y1 } = sizeOf(area, w);
    if (size > 110 * scale) return false;
    let [all, narrow] = [0, 0];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) (all += 1), (narrow += Number(stream[y * w + x] && !broad[y * w + x]));
    return narrow > 0.1 * all;
  };
  areas(mountain, w, 1, (area) => {
    if (area.length < 2000 * scale * scale || isBridge(area)) for (const i of area) mountain[i] = 0;
  });

  // Lit from the left, as maps are: light strokes rise and dark ones fall.
  const where = new Float32Array(mountain);
  const [soft, near] = [blurred(light, w, h, 1.6 * scale), blurred(where, w, h, 16 * scale)];
  const lit = blurred(soft.map((l, i) => l * where[i]), w, h, 16 * scale);
  const slope = soft.map((l, i) => (mountain[i] ? Math.min(1, Math.max(-1, (l - lit[i] / (near[i] + 1e-3)) / 40)) : 0));
  // Adds the slopes up from both sides, and forgets those far away.
  const forgets = Math.exp((-2 * Math.PI) / (70 * scale));
  let ridges: Grid = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0, sum = 0, i = y * w; x < w; x++, i++) ridges[i] += sum = sum * forgets + slope[i] / 2;
    for (let x = w - 1, sum = 0, i = y * w + x; x >= 0; x--, i--) ridges[i] -= sum = sum * forgets + slope[i] / 2;
  }
  ridges = blurred(ridges, w, h, 3 * scale);
  const strong = Float32Array.from(ridges.filter((_, i) => mountain[i]), Math.abs).sort();
  const strongest = strong[Math.floor(strong.length * 0.97)] || 1;
  const inside = distances((i) => !mountain[i], w, h);
  const peaks = blurred(
    inside.map((d, i) => Math.min(d / (34 * scale), 1) ** 0.75 * (0.55 + 0.45 * Math.min(1.3, Math.max(-1, ridges[i] / strongest)))),
    w,
    h,
    1.6 * scale,
  );

  // The ground climbs from the coast and toward the mountains, and is never quite flat.
  const [wide, close] = [blurred(where, w, h, 60 * scale), blurred(where, w, h, 24 * scale)];
  let chance = 1;
  const uneven = blurred(new Float32Array(w * h).map(() => (chance = (chance * 16807) % 2147483647) / 2147483647 - 0.5), w, h, 20 * scale);
  const ground = new Float32Array(w * h);
  for (let i = 0; i < ground.length; i++) {
    if (!land[i]) continue;
    const d = inland[i] / scale;
    ground[i] =
      0.045 * (1 - Math.exp(-d / 6)) +
      0.03 * (1 - Math.exp(-d / 90)) +
      (0.3 * wide[i] + 0.16 * close[i]) * (1 - Math.exp(-d / 22)) +
      uneven[i] * scale * (1 - Math.exp(-d / 40));
  }
  // A lake lies as high as the land around it.
  const [shore, share] = [blurred(ground, w, h, 9 * scale), blurred(new Float32Array(land), w, h, 9 * scale)];
  const sea = new Uint8Array(w * h);
  areas(land, w, 0, (area) => {
    if (area.length > 20000 * scale * scale) for (const i of area) sea[i] = 1;
  });
  const all = new Float32Array(w * h);
  for (let i = 0; i < all.length; i++) {
    const d = offshore[i] / scale;
    const depth = 0.05 * (1 - Math.exp(-d / 10));
    if (land[i]) all[i] = ground[i] + peaks[i];
    else if (sea[i]) all[i] = -depth - 0.05 * (1 - Math.exp(-d / 120));
    else all[i] = (share[i] > 0.05 ? shore[i] / share[i] : 0) - 0.01 - depth / 2;
  }
  const smooth = blurred(all, w, h, 1.2 * scale);
  const heights = new Float32Array(width * height);
  const lakes = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * finer * w + x * finer;
      heights[y * width + x] = (smooth[i] + smooth[i + 1] + smooth[i + w] + smooth[i + w + 1]) / 4;
      lakes[y * width + x] = Number(!land[i] && !sea[i]);
    }
  }
  return { width, height, strength: 60, heights, lakes, forest: forests(), trees: new Uint8Array(width * height) };

  /** Where dark green fills most of a cell. A map that is green all over has no
   * forests, only a green ground. */
  function forests() {
    const { across, down } = cellsOf({ width, height });
    const forest = new Uint8Array(across * down);
    const size = CELL * finer;
    let [green, count] = [0, 0];
    for (let i = 0; i < light.length; i += 7) if (land[i]) (count++, (green += light[i]));
    const usualLight = green / Math.max(1, count);
    for (let cell = 0; cell < forest.length; cell++) {
      const [x0, y0] = [(cell % across) * size, Math.floor(cell / across) * size];
      let has = 0;
      for (let y = y0; y < y0 + size; y += 2) {
        for (let x = x0; x < x0 + size; x += 2) {
          const i = Math.min(y, h - 1) * w + Math.min(x, w - 1);
          if (!land[i] || mountain[i]) continue;
          // On snow nothing else is green, and firs stand apart. A shade without any strokes is no forest.
          if (trees[i]) has += usualWarmth < 6 ? 5.5 : 4;
          else if (isForest(i) && mean[i] < usualLight - 12 && rough(i) > 12) has += 4;
        }
      }
      if (has > 0.55 * size * size) forest[cell] = 1;
    }
    const all = forest.reduce((sum, f) => sum + f, 0) * size * size;
    return all > 0.6 * count * 7 ? new Uint8Array(forest.length) : forest;
  }
}

onmessage = ({ data }: MessageEvent<Points>) => {
  const relief = estimate(data);
  postMessage(relief, { transfer: [relief.heights.buffer, relief.lakes.buffer, relief.forest.buffer, relief.trees.buffer] });
};
