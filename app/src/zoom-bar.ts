// The bar in the corner of a map: how near it is seen, from a quarter of the size at
// which the whole of it fits to five times that. The mouse wheel goes further.
import { button, make } from "./dom";
import { KEYS } from "./keys";
import { icon } from "./look";
import { canReset } from "./reset-camera";
import { texts } from "./texts";
import { tells } from "./tip";

export const [LEAST_ZOOM, MOST_ZOOM, WHOLE_MAP] = [25, 500, 100];
/** Equal ways on the bar are equal factors, so it is as fine near one end as near the other. */
const PLACES = 600;
const GROWTH = Math.log(MOST_ZOOM / LEAST_ZOOM);
const placeOf = (percent: number) => (PLACES * Math.log(percent / LEAST_ZOOM)) / GROWTH;
const percentAt = (place: number) => LEAST_ZOOM * Math.exp((place / PLACES) * GROWTH);

/** The next round number after this one, `by` 1 or -1. */
export function nextZoom(percent: number, by: 1 | -1): number {
  // From exactly 100 the way down has the smaller steps.
  const now = percent + by * 0.5;
  const step = now < 100 ? 10 : now < 200 ? 25 : 50;
  const next = by > 0 ? (Math.floor(now / step) + 1) * step : (Math.ceil(now / step) - 1) * step;
  return Math.min(MOST_ZOOM, Math.max(LEAST_ZOOM, next));
}

export class ZoomBar {
  private readonly area = make("div", "", "zoom-bar");
  private readonly input = make("input");
  private readonly shown = button("", () => this.change(WHOLE_MAP));
  private readonly less = button("−", () => this.change(nextZoom(this.percent, -1)));
  private readonly more = button("+", () => this.change(nextZoom(this.percent, 1)));
  private readonly reset: HTMLButtonElement;
  private readonly forget: () => void;
  private percent = 0;

  /** `change` shows the map so near, and then calls `show`. `reset` shows it as at first. */
  constructor(
    element: HTMLElement,
    private readonly change: (percent: number) => void,
    reset: () => void,
  ) {
    const { area, input, shown, less, more } = this;
    Object.assign(input, { type: "range", min: "0", max: String(PLACES), step: "1" });
    input.oninput = () => {
      const percent = percentAt(Number(input.value));
      this.percent = percent;
      change(percent);
    };
    for (const [one, text] of [[input, texts.zoom], [less, texts.zoomOut], [more, texts.zoomIn], [shown, texts.zoomWhole]] as const) {
      one.title = text;
      one.setAttribute("aria-label", text);
    }
    this.reset = tells(button("", reset, "reset"), texts.resetCamera, KEYS.resetCamera);
    this.reset.append(icon("camera"));
    this.forget = canReset(element, reset);
    shown.className = "shown";
    area.append(less, input, more, shown, this.reset);
    // What is done here is not meant for the map below.
    for (const kind of ["pointerdown", "mousedown", "touchstart", "click", "dblclick", "contextmenu", "wheel"]) {
      area.addEventListener(kind, (event) => event.stopPropagation(), { passive: true });
    }
    area.addEventListener("contextmenu", (event) => event.preventDefault());
    element.append(area);
  }

  /** Shows how near the map is seen now. */
  show(percent: number) {
    const { input, shown, less, more } = this;
    const text = `${Math.round(percent)}%`;
    // The user holds the bar where it is.
    if (Math.abs(percent - this.percent) > 0.01) input.value = String(placeOf(Math.min(MOST_ZOOM, Math.max(LEAST_ZOOM, percent))));
    this.percent = percent;
    if (shown.textContent === text) return;
    shown.textContent = text;
    input.setAttribute("aria-valuetext", text);
    less.disabled = percent < LEAST_ZOOM + 0.5;
    more.disabled = percent > MOST_ZOOM - 0.5;
  }

  remove() {
    this.forget();
    this.area.remove();
  }
}
