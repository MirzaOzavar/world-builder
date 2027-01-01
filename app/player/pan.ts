// Moving and zooming a picture with one or two fingers, the mouse or the wheel.
// `show` draws it; `tap` is called for a short touch that did not move.
type Finger = { x: number; y: number };
type Timed = Finger & { at: number };
type Options = {
  show: (x: number, y: number, scale: number, moving: boolean) => void;
  /** Says whether the touch was meant for something. Otherwise a second one zooms. */
  tap?: (x: number, y: number) => boolean;
  /** The largest scale. */
  most: number;
};

export class Pan {
  x = 0;
  y = 0;
  s = 1;
  private readonly fingers = new Map<number, Finger>();
  private start: Timed = { x: 0, y: 0, at: 0 };
  private last: Timed | undefined;
  private path: Timed[] = [];
  private moved = false;
  private frame = 0;

  constructor(
    private readonly area: HTMLElement,
    public width: number,
    public height: number,
    private readonly options: Options,
  ) {
    area.addEventListener("pointerdown", (e) => this.down(e));
    area.addEventListener("pointermove", (e) => this.move(e));
    for (const t of ["pointerup", "pointercancel"] as const) area.addEventListener(t, (e) => this.up(e));
    area.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.stop();
      const r = area.getBoundingClientRect();
      this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    // Without this a browser may take the swipe for its own scrolling, and then swallow the next tap.
    area.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
    // Safari would zoom the whole page.
    for (const t of ["gesturestart", "gesturechange"]) area.addEventListener(t, (e) => e.preventDefault());
  }
  private get w() { return this.area.clientWidth; }
  private get h() { return this.area.clientHeight; }
  /** The scale that shows all of it. */
  get least() { return Math.min(this.w / this.width, this.h / this.height); }
  whole(move = false) {
    const s = this.least;
    this.to((this.w - this.width * s) / 2, (this.h - this.height * s) / 2, s, move);
  }
  /** Brings a place of the picture to a point of the screen. */
  center(px: number, py: number, sx: number, sy: number, s: number, move = true) { this.to(sx - px * s, sy - py * s, s, move); }
  to(x: number, y: number, s: number, move = false) {
    this.stop();
    if (!move || matchMedia("(prefers-reduced-motion: reduce)").matches) return this.set(x, y, s);
    const from = [this.x, this.y, this.s], start = performance.now(), ms = 420;
    // Places stay on a steady course while the scale changes.
    const cx = this.w / 2, cy = this.h / 2, at = (X: number, S: number) => X / S;
    const a = [at(cx - from[0], from[2]), at(cy - from[1], from[2])], b = [at(cx - x, s), at(cy - y, s)];
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms), k = 1 - (1 - t) ** 3;
      const S = from[2] * (s / from[2]) ** k, near = s === from[2] ? k : (1 / from[2] - 1 / S) / (1 / from[2] - 1 / s);
      this.set(cx - (a[0] + (b[0] - a[0]) * near) * S, cy - (a[1] + (b[1] - a[1]) * near) * S, S, true);
      if (t < 1) this.frame = requestAnimationFrame(step);
      else this.set(x, y, s);
    };
    this.frame = requestAnimationFrame(step);
  }
  set(x: number, y: number, s: number, moving = false) {
    [this.x, this.y, this.s] = [x, y, s];
    this.options.show(x, y, s, moving);
  }
  /** Keeps the middle of the screen over the picture. */
  private within() {
    const cx = this.w / 2, cy = this.h / 2;
    this.x = Math.min(cx, Math.max(cx - this.width * this.s, this.x));
    this.y = Math.min(cy, Math.max(cy - this.height * this.s, this.y));
  }
  private zoom(by: number, px: number, py: number) {
    const s = Math.min(this.options.most, Math.max(this.least * 0.9, this.s * by)), k = s / this.s;
    this.x = px - (px - this.x) * k;
    this.y = py - (py - this.y) * k;
    this.s = s;
    this.within();
    this.options.show(this.x, this.y, this.s, false);
  }
  private stop() { cancelAnimationFrame(this.frame); }
  private point(e: PointerEvent) {
    const r = this.area.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  private down(e: PointerEvent) {
    if (e.button || (e.target as Element).closest("button:not(.mark)")) return;
    this.stop();
    try { this.area.setPointerCapture(e.pointerId); } catch {}
    const p = this.point(e);
    this.fingers.set(e.pointerId, p);
    if (this.fingers.size === 1) {
      this.start = { ...p, at: e.timeStamp };
      this.moved = false;
      this.path = [{ ...p, at: e.timeStamp }];
    } else this.moved = true;
  }
  private move(e: PointerEvent) {
    const old = this.fingers.get(e.pointerId);
    if (!old) return;
    const p = this.point(e);
    if (this.fingers.size === 1) {
      if (!this.moved && Math.hypot(p.x - this.start.x, p.y - this.start.y) < 8) return;
      this.moved = true;
      this.x += p.x - old.x;
      this.y += p.y - old.y;
      this.within();
      this.path.push({ ...p, at: e.timeStamp });
      if (this.path.length > 6) this.path.shift();
      this.later();
    } else if (this.fingers.size === 2) {
      const other = [...this.fingers].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(old.x - other.x, old.y - other.y), now = Math.hypot(p.x - other.x, p.y - other.y);
      this.x += (p.x - old.x) / 2;
      this.y += (p.y - old.y) / 2;
      const s = Math.min(this.options.most, Math.max(this.least * 0.9, this.s * (now / Math.max(before, 1)))), k = s / this.s;
      const mx = (p.x + other.x) / 2, my = (p.y + other.y) / 2;
      this.x = mx - (mx - this.x) * k;
      this.y = my - (my - this.y) * k;
      this.s = s;
      this.within();
      this.later();
    }
    this.fingers.set(e.pointerId, p);
  }
  /** Draws once in a frame, however often the fingers report. */
  private later() {
    this.stop();
    this.frame = requestAnimationFrame(() => this.options.show(this.x, this.y, this.s, true));
  }
  private up(e: PointerEvent) {
    if (!this.fingers.delete(e.pointerId)) return;
    if (this.fingers.size) {
      // One finger of two is left: it goes on moving, without a throw.
      this.path = [];
      return;
    }
    if (!this.moved && e.type === "pointerup") {
      const p = this.start, last = this.last;
      if (last && e.timeStamp - last.at < 320 && Math.hypot(p.x - last.x, p.y - last.y) < 30) {
        this.last = undefined;
        const s = Math.min(this.options.most, this.s * 2.2), k = s / this.s;
        return this.to(p.x - (p.x - this.x) * k, p.y - (p.y - this.y) * k, s, true);
      }
      this.last = this.options.tap?.(p.x, p.y) ? undefined : { ...p, at: e.timeStamp };
      return;
    }
    const a = this.path[0], b = this.path.at(-1), ms = b ? b.at - a.at : 0;
    if (!b || !ms || e.timeStamp - b.at > 60) return this.set(this.x, this.y, this.s);
    let vx = (b.x - a.x) / ms, vy = (b.y - a.y) / ms, then = performance.now();
    this.stop();
    const glide = (now: number) => {
      const d = Math.min(40, now - then);
      then = now;
      this.x += vx * d;
      this.y += vy * d;
      this.within();
      const slow = Math.exp(-d / 260);
      vx *= slow;
      vy *= slow;
      const on = Math.hypot(vx, vy) > 0.03;
      this.options.show(this.x, this.y, this.s, on);
      if (on) this.frame = requestAnimationFrame(glide);
    };
    this.frame = requestAnimationFrame(glide);
  }
}
