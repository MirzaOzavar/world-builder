// The course of a river that was drawn by hand.
import type { Place } from "./lines";

/** Lengths are in points of the clean map. So far apart are the places along a river. */
const STEP = 3;
/** Over so many of them the course is smoothed. */
const SMOOTH = 2.5;
/** A river that ends so near other water flows into it. */
const JOINS = 12;
/** Half as wide as at least this it can still be seen. */
const THINNEST = 0.9;

/** The places of a river, from its spring to its mouth, and half its width there.
 * `isWater` tells what was water before. */
export function riverAlong(drawn: Place[], half: number, isWater: (point: number) => boolean, w: number, h: number): { at: Place; half: number }[] {
  if (!drawn.length) return [];
  const nearWater = ([x, y]: Place): Place | undefined => {
    let [best, away] = [undefined as Place | undefined, JOINS];
    for (let v = Math.max(0, Math.floor(y - JOINS)); v <= Math.min(h - 1, y + JOINS); v++) {
      for (let u = Math.max(0, Math.floor(x - JOINS)); u <= Math.min(w - 1, x + JOINS); u++) {
        const far = Math.hypot(u + 0.5 - x, v + 0.5 - y);
        if (far < away && isWater(v * w + u)) [best, away] = [[u + 0.5, v + 0.5], far];
      }
    }
    return best;
  };
  let course = drawn;
  // Who draws it from the mouth to the spring means the same river.
  if (nearWater(course[0]) && !nearWater(course[course.length - 1])) course = course.toReversed();
  const mouth = nearWater(course[course.length - 1]);
  if (mouth && course.length > 1) course = [...course, mouth];

  const even = [course[0]];
  let left = STEP;
  for (let i = 1; i < course.length; i++) {
    let [ax, ay] = course[i - 1];
    const [bx, by] = course[i];
    for (let long = Math.hypot(bx - ax, by - ay); long >= left; long = Math.hypot(bx - ax, by - ay)) {
      [ax, ay] = [ax + ((bx - ax) * left) / long, ay + ((by - ay) * left) / long];
      even.push([ax, ay]);
      left = STEP;
    }
    left -= Math.hypot(bx - ax, by - ay);
  }
  even.push(course[course.length - 1]);

  return even.map((_, i) => {
    // The ends stay where they are.
    const reach = Math.min(Math.ceil(2 * SMOOTH), i, even.length - 1 - i);
    let [x, y, all] = [0, 0, 0];
    for (let n = -reach; n <= reach; n++) {
      const weight = Math.exp((-n * n) / (2 * SMOOTH * SMOOTH));
      x += even[i + n][0] * weight;
      y += even[i + n][1] * weight;
      all += weight;
    }
    const along = even.length > 1 ? i / (even.length - 1) : 1;
    return { at: [x / all, y / all], half: Math.max(THINNEST, half * (0.4 + 0.6 * along ** 0.7)) };
  });
}
