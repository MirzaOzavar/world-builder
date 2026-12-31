// Calculations with all points of a picture, for finding coasts and mountains in it.

export type Grid = Float32Array;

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
  // Which points of the small grid are beside each column.
  const [lefts, rights, overs] = [new Int32Array(w), new Int32Array(w), new Float32Array(w)];
  for (let x = 0; x < w; x++) {
    const part = Math.max(0, x / 2 - 0.25);
    lefts[x] = Math.floor(part);
    rights[x] = Math.min(lefts[x] + 1, w2 - 1);
    overs[x] = part - lefts[x];
  }
  for (let y = 0, i = 0; y < h; y++) {
    const at = Math.max(0, y / 2 - 0.25);
    const row = Math.floor(at);
    const down = at - row;
    const above = row * w2;
    const below = Math.min(row + 1, h2 - 1) * w2;
    for (let x = 0; x < w; x++, i++) {
      const left = lefts[x];
      const right = rights[x];
      const over = overs[x];
      const high = soft[above + left] * (1 - over) + soft[above + right] * over;
      result[i] = high * (1 - down) + (soft[below + left] * (1 - over) + soft[below + right] * over) * down;
    }
  }
  return result;
}

/** Nearly a Gaussian blur: three times the mean of a square. */
export function blurred(from: Grid, w: number, h: number, sigma: number): Grid {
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
export function distances(has: (i: number) => boolean, w: number, h: number): Grid {
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = has(i) ? 0 : 1e6;
  const [near, far] = [0.955, 1.369];
  // This runs often, over millions of points, so it only compares.
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      let least = d[i];
      let other = 0;
      if (least === 0) continue;
      if (x && (other = d[i - 1] + near) < least) least = other;
      if (y) {
        if ((other = d[i - w] + near) < least) least = other;
        if (x && (other = d[i - w - 1] + far) < least) least = other;
        if (x < w - 1 && (other = d[i - w + 1] + far) < least) least = other;
      }
      d[i] = least;
    }
  }
  for (let y = h - 1, i = d.length - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--, i--) {
      let least = d[i];
      let other = 0;
      if (least === 0) continue;
      if (x < w - 1 && (other = d[i + 1] + near) < least) least = other;
      if (y < h - 1) {
        if ((other = d[i + w] + near) < least) least = other;
        if (x && (other = d[i + w - 1] + far) < least) least = other;
        if (x < w - 1 && (other = d[i + w + 1] + far) < least) least = other;
      }
      d[i] = least;
    }
  }
  return d;
}

export type Mask = Uint8Array;
export const mask = (count: number, has: (i: number) => boolean): Mask => {
  const m = new Uint8Array(count);
  for (let i = 0; i < count; i++) if (has(i)) m[i] = 1;
  return m;
};
export const wider = (m: Mask, w: number, h: number, by: number) => {
  const d = distances((i) => !!m[i], w, h);
  return mask(m.length, (i) => d[i] <= by);
};
export const narrower = (m: Mask, w: number, h: number, by: number) => {
  const d = distances((i) => !m[i], w, h);
  return mask(m.length, (i) => d[i] > by);
};
export const closed = (m: Mask, w: number, h: number, by: number) => narrower(wider(m, w, h, by), w, h, by);
export const opened = (m: Mask, w: number, h: number, by: number) => wider(narrower(m, w, h, by), w, h, by);

/** Goes through the areas of points that hang together and have `value`. */
export function areas(m: Mask, w: number, value: number, each: (points: Int32Array) => void) {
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
export function seenColors(points: Uint8ClampedArray): [Grid, Grid, Grid] {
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
