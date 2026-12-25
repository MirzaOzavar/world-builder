// The tools that correct a clean map in 2D.
import { FRESH, LAND, SEA, type Kind } from "./coast";
import type { Coast } from "./coast-map";
import { button, labelled, make } from "./dom";
import type { WorldMap } from "./map";
import { texts } from "./texts";

/** Fills `area` with the tools. Gives back what puts everything away again. */
export function showCorrecting(
  area: HTMLElement,
  map: WorldMap,
  coast: Coast,
  run: (work: Promise<unknown>) => void,
  done: () => void,
): () => void {
  let kind: Kind = LAND;
  let whole = false;
  /** A part of the longer side of the map. */
  let radius = 0.015;
  const box = map.map.getContainer();
  const circle = make("div", "", "brush-circle");
  box.append(circle);

  /** One of several buttons is pressed. */
  const choice = <T>(options: [T, string][], now: T, choose: (to: T) => void) => {
    const row = make("div", "", "brushes");
    row.append(
      ...options.map(([value, text]) => {
        const one = button(text, () => {
          for (const b of row.children) b.setAttribute("aria-pressed", String(b === one));
          choose(value);
        });
        one.setAttribute("aria-pressed", String(value === now));
        return one;
      }),
    );
    return row;
  };
  const size = make("input");
  size.type = "range";
  [size.min, size.max, size.value] = ["2", "28", String(Math.sqrt(radius) * 100)];
  // Rivers need a much finer brush than seas.
  size.oninput = () => (radius = (Number(size.value) / 100) ** 2);
  const sized = labelled(texts.brushSize, size);
  const help = make("small", texts.paintHelp);
  const kinds = choice<Kind>([[LAND, texts.land], [SEA, texts.sea], [FRESH, texts.fresh]], kind, (to) => (kind = to));
  kinds.classList.add("kinds");
  const ways = choice([[false, texts.paint], [true, texts.wholeArea]], whole, (to) => {
    whole = to;
    circle.hidden = sized.hidden = to;
    help.textContent = to ? texts.wholeAreaHelp : texts.paintHelp;
  });
  ways.classList.add("two");
  const undo = button(texts.undoStroke, () => run(coast.undo()));
  const actions = make("div", "", "actions");
  actions.append(undo, button(texts.shapeDone, done, "main"));
  const found = make("small", texts.noWater, "warning");
  coast.onChange = () => {
    undo.disabled = !coast.canUndo;
    found.hidden = coast.hasWater;
  };
  area.replaceChildren(
    found,
    kinds,
    ways,
    sized,
    help,
    actions,
  );
  area.hidden = false;
  coast.onChange();

  let last: { u: number; v: number } | undefined;
  let moving: { x: number; y: number } | undefined;
  let filling = false;
  const isOnMap = (e: Event) => !(e.target as Element).closest(".leaflet-control");
  const show = (e: PointerEvent) => {
    const at = box.getBoundingClientRect();
    const across = `${2 * radius * map.long}px`;
    circle.style.width = circle.style.height = across;
    circle.style.transform = `translate(${e.clientX - at.left}px, ${e.clientY - at.top}px) translate(-50%, -50%)`;
  };
  const down = (e: PointerEvent) => {
    if (!isOnMap(e)) return;
    if (e.button === 2) moving = { x: e.clientX, y: e.clientY };
    if (e.button !== 0) return;
    const at = map.under(e);
    if (whole) {
      if (filling) return;
      filling = true;
      box.classList.add("busy");
      const end = () => {
        filling = false;
        box.classList.remove("busy");
      };
      return run(coast.fill(at, kind).finally(end));
    }
    last = at;
    coast.stroke(at, at, radius, kind);
  };
  const move = (e: PointerEvent) => {
    show(e);
    if (moving) {
      map.map.panBy([moving.x - e.clientX, moving.y - e.clientY], { animate: false });
      moving = { x: e.clientX, y: e.clientY };
    }
    if (!last) return;
    const at = map.under(e);
    coast.stroke(last, at, radius, kind);
    last = at;
  };
  const up = () => {
    moving = undefined;
    if (!last) return;
    last = undefined;
    coast.endStroke();
  };
  const noMenu = (e: Event) => e.preventDefault();
  box.addEventListener("pointerdown", down);
  box.addEventListener("contextmenu", noMenu);
  // Also when the pointer has left the map.
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);
  map.hold(true);
  box.classList.add("correcting");

  return () => {
    up();
    coast.onChange = () => {};
    map.hold(false);
    box.classList.remove("correcting");
    box.removeEventListener("pointerdown", down);
    box.removeEventListener("contextmenu", noMenu);
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
    removeEventListener("pointercancel", up);
    circle.remove();
    area.hidden = true;
    area.replaceChildren();
  };
}
