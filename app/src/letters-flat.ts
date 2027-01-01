// The names that are written large over a flat map. They lie above the roads and below the
// pins, and grow with the map.
import L from "leaflet";
import type { Lettering, Pin } from "./backend";
import { BASE, EDGE, fontOf, HELD, lay, lookFor, middleOf, strength, withFonts, type Laid } from "./lettering";

const SVG = "http://www.w3.org/2000/svg";
function shape(name: string, values: Record<string, string | number>, ...inside: (Element | string)[]) {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(values)) element.setAttribute(key, String(value));
  element.append(...inside);
  return element;
}
/** So many units the longer side of the map has in a drawing. Type can't be smaller than 1. */
const UNITS = 10_000;

type Shown = { pin: Pin; lettering: Lettering; laid: Laid; drawing: SVGElement; layer: L.SVGOverlay };
type Actions = {
  /** The size of the picture. */
  size: () => { width: number; height: number };
  /** Whether a name belongs on the map as it is seen now. */
  isShown: (pin: Pin) => boolean;
  open: (pin: string, e: MouseEvent) => void;
  menu: (pin: string, at: { x: number; y: number }) => void;
};
/** The name that is being changed, and what is told where its middle was drawn to. */
export type Held = { pin: string; drag: (to: { u: number; v: number }) => void };

export class FlatLetters {
  private shown = new Map<string, Shown>();
  private pins: Pin[] = [];
  private marked: string[] = [];
  private held: Held | undefined;

  constructor(
    private readonly map: L.Map,
    private readonly actions: Actions,
  ) {
    map.createPane("letters").style.zIndex = "455";
    map.on("zoom resize", () => this.choose());
  }

  show(pins: Pin[]) {
    this.pins = pins;
    withFonts(() => this.draw());
  }

  mark(pins: string[]) {
    const before = this.marked;
    this.marked = pins;
    for (const pin of this.pins) if (before.includes(pin.id) !== pins.includes(pin.id)) this.drawOne(pin);
    this.choose();
  }

  hold(held: Held | undefined) {
    const before = this.held;
    this.held = held;
    for (const pin of this.pins) if ([before?.pin, held?.pin].includes(pin.id)) this.drawOne(pin);
    this.choose();
  }

  /** Shows one name another way before that is kept. */
  change(pin: Pin) {
    this.pins = this.pins.map((p) => (p.id === pin.id ? pin : p));
    this.drawOne(pin);
    this.choose();
  }

  private draw() {
    for (const { layer } of this.shown.values()) layer.remove();
    this.shown.clear();
    for (const pin of this.pins) this.drawOne(pin);
    this.choose();
  }

  private drawOne(pin: Pin) {
    this.shown.get(pin.id)?.layer.remove();
    this.shown.delete(pin.id);
    const { lettering } = pin;
    if (!lettering) return;
    const laid = lay(pin, lettering);
    const look = lookFor(pin, lettering, this.marked.includes(pin.id));
    const size = laid.type * UNITS;
    const of = (n: number) => (n * UNITS).toFixed(1);
    const letters = (values: Record<string, string | number>) =>
      shape("g", values, ...laid.letters.map(({ text, x, y, angle }) =>
        shape("text", { transform: `translate(${of(x)} ${of(y)}) rotate(${((angle * 180) / Math.PI).toFixed(2)})`, y: (BASE * size).toFixed(1) }, text)));
    const line = Array.from({ length: 25 }, (_, i) => laid.at(i / 24)).map(({ x, y }) => `${of(x)} ${of(y)}`).join("L");
    const area = shape("path", { class: "name-area", d: `M${line}`, "stroke-width": of(2 * laid.across) }, shape("title", {}, [pin.label, pin.note].filter(Boolean).join("\n")));
    const font = { style: `font: ${fontOf(look, Number(size.toFixed(1)))}`, "text-anchor": "middle" };
    const turned = shape("g", { transform: `rotate(${lettering.turn})` },
      letters({ ...font, stroke: look.edge, "stroke-width": (2 * EDGE * size).toFixed(1), "stroke-linejoin": "round", "stroke-opacity": 0.8, fill: "none" }),
      letters({ ...font, fill: look.ink }),
      area);
    // As large as the longest line in it, so that it can be turned.
    const reach = this.reachOf(laid);
    const drawing = shape("svg", { xmlns: SVG, viewBox: [-reach, -reach, 2 * reach, 2 * reach].map(of).join(" "), class: "map-name", "data-pin": pin.id }, turned) as SVGElement;
    drawing.classList.toggle("held", this.held?.pin === pin.id);
    const layer = L.svgOverlay(drawing, this.boundsOf(pin, lettering, laid), { pane: "letters", interactive: false });
    this.shown.set(pin.id, { pin, lettering, laid, drawing, layer });
    this.listen(area, pin);
  }

  private reachOf({ box }: Laid) {
    return Math.max(...[0, 2].flatMap((x) => [1, 3].map((y) => Math.hypot(box[x], box[y]))));
  }

  private boundsOf(pin: Pin, lettering: Lettering, laid: Laid) {
    const { width, height } = this.actions.size();
    const { u, v } = middleOf(pin, lettering);
    const reach = this.reachOf(laid) * Math.max(width, height);
    const [x, y] = [u * width, (1 - v) * height];
    return L.latLngBounds([y - reach, x - reach], [y + reach, x + reach]);
  }

  private listen(area: Element, pin: Pin) {
    let from: { x: number; y: number } | undefined;
    area.addEventListener("pointerdown", (event) => {
      const e = event as PointerEvent;
      from = { x: e.clientX, y: e.clientY };
      if (this.held?.pin !== pin.id) return;
      // A finger would move the map too, and with another one on the map it would zoom.
      e.stopPropagation();
      if (e.button === 0) this.drag(area, e, pin);
    });
    // The map must not move with the name.
    for (const type of ["mousedown", "touchstart"]) area.addEventListener(type, (e) => this.held?.pin === pin.id && e.stopPropagation());
    area.addEventListener("click", (event) => {
      const e = event as MouseEvent;
      const moved = from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4;
      if (moved || this.held?.pin === pin.id) return e.stopPropagation();
      this.actions.open(pin.id, e);
    });
    area.addEventListener("dblclick", (e) => e.stopPropagation());
    area.addEventListener("contextmenu", (event) => {
      const e = event as MouseEvent;
      e.preventDefault();
      e.stopPropagation();
      this.actions.menu(pin.id, { x: e.clientX, y: e.clientY });
    });
  }

  private drag(area: Element, start: PointerEvent, pin: Pin) {
    const shown = this.shown.get(pin.id)!;
    const begin = middleOf(pin, shown.lettering);
    const { width, height } = this.actions.size();
    const scale = this.map.getZoomScale(this.map.getZoom(), 0);
    let to: { u: number; v: number } | undefined;
    area.setPointerCapture(start.pointerId);
    const move = (event: Event) => {
      const e = event as PointerEvent;
      // Its middle stays on the map, so that it can always be found again.
      const part = (n: number) => Math.min(1, Math.max(0, n));
      to = { u: part(begin.u + (e.clientX - start.clientX) / scale / width), v: part(begin.v + (e.clientY - start.clientY) / scale / height) };
      const reach = this.reachOf(shown.laid) * Math.max(width, height);
      const [x, y] = [to.u * width, (1 - to.v) * height];
      shown.layer.setBounds(L.latLngBounds([y - reach, x - reach], [y + reach, x + reach]));
    };
    const end = () => {
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerup", end);
      area.removeEventListener("pointercancel", end);
      if (to) this.held?.drag(to);
    };
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerup", end);
    area.addEventListener("pointercancel", end);
  }

  /** Which names are seen now, and how strongly. */
  choose() {
    const { width, height } = this.actions.size();
    const scale = this.map.getZoomScale(this.map.getZoom(), 0) * Math.max(width, height);
    for (const [id, { pin, laid, drawing, layer }] of this.shown) {
      const held = this.held?.pin === id;
      const strong = held ? 1 : strength(laid.type * 0.7 * scale, this.map.getSize().y);
      const shown = held || (strong > 0 && this.actions.isShown(pin));
      if (shown !== this.map.hasLayer(layer)) {
        if (shown) layer.addTo(this.map);
        else layer.remove();
      }
      drawing.style.opacity = String(strong);
      drawing.classList.toggle("weak", strong < HELD);
    }
  }
}
