// Takes what is written on a map out of its picture, so that no letter is taken for a
// mountain, an island or the bank of a river.
import type { Writing } from "./backend";
import type { Mask } from "./grids";

/** Letters have a rim or a shadow, which reaches a little further than they do. */
const RIM = 0.12;

/** The points on which something is written. */
export function writtenOn(writing: Writing[], w: number, h: number): Mask {
  const written = new Uint8Array(w * h);
  for (const { x, y, along: [dx, dy], length, height } of writing) {
    const rim = 1 + RIM * height * h;
    const [long, high] = [(length * h) / 2 + rim, (height * h) / 2 + rim];
    const [across, down] = [Math.abs(dx) * long + Math.abs(dy) * high, Math.abs(dy) * long + Math.abs(dx) * high];
    for (let v = Math.max(0, Math.floor(y * h - down)); v < Math.min(h, y * h + down); v++) {
      for (let u = Math.max(0, Math.floor(x * w - across)); u < Math.min(w, x * w + across); u++) {
        const [a, b] = [u + 0.5 - x * w, v + 0.5 - y * h];
        if (Math.abs(a * dx + b * dy) <= long && Math.abs(b * dx - a * dy) <= high) written[v * w + u] = 1;
      }
    }
  }
  return written;
}

/** Puts in place of these points of a picture what is on the four sides of them, the
 * nearest most of all. What is in `kept` stays, and
 * what is in `left` is not put anywhere. */
export function filledIn(data: Uint8ClampedArray, written: Mask, w: number, h: number, kept?: (i: number) => boolean, left?: (i: number) => boolean) {
  const sums = new Float32Array(w * h * 4);
  const pass = (count: number, start: number, step: number) => {
    let from = -1;
    for (let n = 0; n < count; n++) {
      const i = start + n * step;
      if (!written[i]) {
        if (!left?.(i)) from = i;
        continue;
      }
      if (from < 0) continue;
      const weight = 1 / (Math.abs(i - from) / Math.abs(step)) ** 2;
      for (let c = 0; c < 3; c++) sums[i * 4 + c] += data[from * 4 + c] * weight;
      sums[i * 4 + 3] += weight;
    }
  };
  for (let y = 0; y < h; y++) pass(w, y * w, 1), pass(w, y * w + w - 1, -1);
  for (let x = 0; x < w; x++) pass(h, x, w), pass(h, (h - 1) * w + x, -w);
  for (let i = 0; i < written.length; i++) {
    const weight = sums[i * 4 + 3];
    if (written[i] && weight && !kept?.(i)) for (let c = 0; c < 3; c++) data[i * 4 + c] = sums[i * 4 + c] / weight;
  }
}
