// Estimates the heights of a drawn map from its picture. This takes a while, so it
// runs beside the window and not in it.
import { CELL, cellsOf, type Points, type Relief } from "./heights";

type Grid = Float32Array;

/** A wide blur has no details, so it is made from a quarter of the points. */
function halved(from: Grid, w: number, h: number, sigma: number): Grid {
  const [w2, h2] = [Math.ceil(w / 2), Math.ceil(h / 2)];
  const small = new Float32Array(w2 * h2);
  for (let y = 0; y < h2; y++) {
    const [above, below] = [2 * y * w, Math.min(2 * y + 1, h - 1) * w];
    for (let x = 0; x < w2; x++) {
      const [left, right] = [2 * x, Math.min(2 * x + 1, w - 1)];
      small[y * w2 + x] = (from[above + left] + from[above + right] + from[below + left] + from[below + right]) / 4;
    }
  }
  const soft = blurred(small, w2, h2, sigma / 2);
  const result = new Float32Array(from.length);
  for (let y = 0, i = 0; y < h; y++) {
    const at = Math.max(0, y / 2 - 0.25);
    const [row, down] = [Math.floor(at), at % 1];
    const [above, below] = [row * w2, Math.min(row + 1, h2 - 1) * w2];
    for (let x = 0; x < w; x++, i++) {
      const part = Math.max(0, x / 2 - 0.25);
      const [left, over] = [Math.floor(part), part % 1];
      const right = Math.min(left + 1, w2 - 1);
      const high = soft[above + left] * (1 - over) + soft[above + right] * over;
      result[i] = high * (1 - down) + (soft[below + left] * (1 - over) + soft[below + right] * over) * down;
    }
  }
  return result;
}

/** Nearly a Gaussian blur: three times the mean of a square. */
function blurred(from: Grid, w: number, h: number, sigma: number): Grid {
  if (sigma > 8) return halved(from, w, h, sigma);
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  let [a, b] = [from.slice(), new Float32Array(from.length)];
  const line = (count: number, start: number, step: number) => {
    let sum = a[start] * r;
    for (let i = 0; i < r; i++) sum += a[start + Math.min(i, count - 1) * step];
    for (let i = 0; i < count; i++) {
      sum += a[start + Math.min(i + r, count - 1) * step];
      b[start + i * step] = sum / (2 * r + 1);
      sum -= a[start + Math.max(i - r, 0) * step];
    }
  };
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) line(w, y * w, 1);
    [a, b] = [b, a];
    // Row by row, because going down column by column is slow in a large grid.
    const sums = new Float32Array(w);
    for (let x = 0; x < w; x++) sums[x] = a[x] * r;
    for (let i = 0; i < r; i++) for (let x = 0, y = Math.min(i, h - 1) * w; x < w; x++) sums[x] += a[y + x];
    for (let y = 0; y < h; y++) {
      const [ahead, behind] = [Math.min(y + r, h - 1) * w, Math.max(y - r, 0) * w];
      for (let x = 0; x < w; x++) {
        sums[x] += a[ahead + x];
        b[y * w + x] = sums[x] / (2 * r + 1);
        sums[x] -= a[behind + x];
      }
    }
    [a, b] = [b, a];
  }
  return a;
}

/** How far each point is from the nearest one that has what is looked for. */
function distances(has: (i: number) => boolean, w: number, h: number): Grid {
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = has(i) ? 0 : 1e6;
  const [near, far] = [0.955, 1.369];
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (x) d[i] = Math.min(d[i], d[i - 1] + near);
      if (y) d[i] = Math.min(d[i], d[i - w] + near, x ? d[i - w - 1] + far : 1e6, x < w - 1 ? d[i - w + 1] + far : 1e6);
    }
  }
  for (let y = h - 1, i = d.length - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--, i--) {
      if (x < w - 1) d[i] = Math.min(d[i], d[i + 1] + near);
      if (y < h - 1) d[i] = Math.min(d[i], d[i + w] + near, x ? d[i + w - 1] + far : 1e6, x < w - 1 ? d[i + w + 1] + far : 1e6);
    }
  }
  return d;
}

type Mask = Uint8Array;
const mask = (count: number, has: (i: number) => boolean): Mask => {
  const m = new Uint8Array(count);
  for (let i = 0; i < count; i++) if (has(i)) m[i] = 1;
  return m;
};
const wider = (m: Mask, w: number, h: number, by: number) => {
  const d = distances((i) => !!m[i], w, h);
  return mask(m.length, (i) => d[i] <= by);
};
const narrower = (m: Mask, w: number, h: number, by: number) => {
  const d = distances((i) => !m[i], w, h);
  return mask(m.length, (i) => d[i] > by);
};
const closed = (m: Mask, w: number, h: number, by: number) => narrower(wider(m, w, h, by), w, h, by);
const opened = (m: Mask, w: number, h: number, by: number) => wider(narrower(m, w, h, by), w, h, by);

/** Goes through the areas of points that hang together and have `value`. */
function areas(m: Mask, w: number, value: number, each: (points: Int32Array) => void) {
  const seen = new Uint8Array(m.length);
  const found = new Int32Array(m.length);
  for (let start = 0; start < m.length; start++) {
    if (seen[start] || m[start] !== value) continue;
    let count = 1;
    found[0] = start;
    seen[start] = 1;
    for (let n = 0; n < count; n++) {
      const i = found[n];
      const x = i % w;
      for (const next of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (next < 0 || next >= m.length || seen[next] || m[next] !== value) continue;
        seen[next] = 1;
        found[count++] = next;
      }
    }
    each(found.subarray(0, count));
  }
}

/** The colors as people see them: lightness from 0 to 255, green to red, blue to yellow. */
function seenColors(points: Uint8ClampedArray): [Grid, Grid, Grid] {
  const count = points.length / 4;
  const [light, red, yellow] = [new Float32Array(count), new Float32Array(count), new Float32Array(count)];
  const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255 > 0.04045 ? ((i / 255 + 0.055) / 1.055) ** 2.4 : i / 255 / 12.92));
  const root = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  for (let i = 0; i < count; i++) {
    const [r, g, b] = [linear[points[i * 4]], linear[points[i * 4 + 1]], linear[points[i * 4 + 2]]];
    const y = root(0.2126 * r + 0.7152 * g + 0.0722 * b);
    light[i] = (116 * y - 16) * 2.55;
    red[i] = 500 * (root((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505) - y);
    yellow[i] = 200 * (y - root((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089));
  }
  return [light, red, yellow];
}

function estimate({ width, height, finer, data, places }: Points): Relief {
  const [w, h] = [width * finer, height * finer];
  /** Lengths below are in the 1600 points of the map with which this was tried. */
  const scale = Math.max(w, h) / 1600;
  const [light, red0, yellow0] = seenColors(data);
  const [red, yellow] = [blurred(red0, w, h, 2 * scale), blurred(yellow0, w, h, 2 * scale)];

  // Water is blue or bluish green. Gray and white can be mountains or snow.
  // The last rule is for pale seas, which are hardly blue.
  const isWater = (i: number) => {
    const [r, y] = [red[i], yellow[i]];
    return r + y < 4 && (y < -4 || (r < -7 && y < 2) || (r < -3 && y < -1));
  };
  let land = opened(mask(w * h, (i) => !isWater(i)), w, h, 2 * scale);
  const dry = land.reduce((sum, l) => sum + l, 0) / land.length;
  areas(land, w, 1, (area) => {
    // A compass or a title on the sea has the colors of the sea, or none.
    const warmth = area.reduce((sum, i) => sum + red[i] + yellow[i], 0) / area.length;
    const onTheSea = dry < 0.95 && area.length < 0.15 * land.length && warmth < 6;
    if (onTheSea || area.length < 120 * scale * scale) for (const i of area) land[i] = 0;
  });
  areas(land, w, 0, (area) => {
    if (area.length < 60 * scale * scale) for (const i of area) land[i] = 1;
  });
  land = closed(land, w, h, 3 * scale);
  const inland = distances((i) => !land[i], w, h);
  const offshore = distances((i) => !!land[i], w, h);

  // Mountains are drawn with strokes of light and shadow close together.
  const squares = light.map((l) => l * l);
  const [mean, meanSquare] = [blurred(light, w, h, 2.6 * scale), blurred(squares, w, h, 2.6 * scale)];
  const isForest = (i: number) => red[i] < -9 && yellow[i] > 6;
  let drawn = mask(w * h, (i) => inland[i] > 4 * scale && !isForest(i) && meanSquare[i] - mean[i] ** 2 > 121);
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
  areas(mountain, w, 1, (area) => {
    if (area.length < 2000 * scale * scale) for (const i of area) mountain[i] = 0;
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
  const usual = strong[Math.floor(strong.length * 0.97)] || 1;
  const inside = distances((i) => !mountain[i], w, h);
  const peaks = blurred(
    inside.map((d, i) => Math.min(d / (34 * scale), 1) ** 0.75 * (0.55 + 0.45 * Math.min(1.3, Math.max(-1, ridges[i] / usual)))),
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
  return { width, height, strength: 60, heights, lakes, forest: forests() };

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
          if (land[i] && !mountain[i] && isForest(i) && mean[i] < usualLight - 12) has += 4;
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
  postMessage(relief, { transfer: [relief.heights.buffer, relief.lakes.buffer, relief.forest.buffer] });
};
