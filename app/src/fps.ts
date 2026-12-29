// Shows how many pictures a second a map or the network in 3D draws, if the user wants
// to know. Nothing is drawn while nothing moves, which is no slowness.
import { make } from "./dom";
import { setting } from "./settings";
import { texts } from "./texts";

/** How often the number changes, in milliseconds. */
const EVERY = 500;
/** After so long without a picture nothing moves. */
const REST = 400;

export class Fps {
  private readonly element = make("div", "", "fps");
  private count = 0;
  private from = 0;
  private last = 0;
  private timer: number | undefined;

  constructor(private readonly area: HTMLElement) {}

  /** A picture was drawn at this time, in this level of detail. */
  drew(now: number, level: number) {
    if (setting("fps") === "off") return this.remove();
    if (!this.element.isConnected) {
      this.area.append(this.element);
      this.say(texts.fpsRests, level);
    }
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.say(texts.fpsRests, level), REST);
    // The pause before this one says nothing about the speed.
    if (now - this.last > REST) {
      this.from = now;
      this.count = 0;
    } else {
      this.count++;
    }
    this.last = now;
    if (now - this.from < EVERY) return;
    this.say(texts.fps(Math.round((this.count * 1000) / (now - this.from))), level);
    this.from = now;
    this.count = 0;
  }

  private say(text: string, level: number) {
    this.element.textContent = `${text} · ${texts.levels[level]}`;
  }

  remove() {
    clearTimeout(this.timer);
    this.element.remove();
  }
}
