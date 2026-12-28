// The edge between the list on the left and the map, which can be drawn to make the
// list wider or narrower. The width is remembered on this computer.
import { $ } from "./dom";
import { texts } from "./texts";

const KEY = "width of the list";
const [LEAST, MOST] = [210, 640];
/** The map keeps more than half of the window. */
const PART = 0.45;
/** What a press of an arrow key adds. */
const STEP = 20;

export function setUpListEdge() {
  const edge = $("list-edge");
  edge.title = texts.listEdge;
  edge.setAttribute("aria-label", texts.listEdge);
  const root = document.documentElement;
  const now = () => document.querySelector("nav")!.getBoundingClientRect().width;
  const set = (width: number | undefined) => {
    if (width === undefined) root.style.removeProperty("--list");
    else root.style.setProperty("--list", `clamp(${LEAST}px, ${Math.round(width)}px, ${PART * 100}vw)`);
  };
  const keep = (width: number | undefined) => {
    set(width);
    if (width === undefined) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(Math.round(now())));
    // The map and what lies over it take the room that is left.
    window.dispatchEvent(new Event("resize"));
  };
  const kept = Number(localStorage.getItem(KEY));
  if (kept) set(kept);

  edge.onpointerdown = (event) => {
    if (event.button) return;
    event.preventDefault();
    const from = now() - event.clientX;
    let width: number | undefined;
    edge.classList.add("held");
    edge.setPointerCapture(event.pointerId);
    edge.onpointermove = (move) => {
      width = Math.min(MOST, Math.max(LEAST, from + move.clientX));
      set(width);
    };
    edge.onlostpointercapture = () => {
      edge.onpointermove = edge.onlostpointercapture = null;
      edge.classList.remove("held");
      if (width !== undefined) keep(width);
    };
  };
  edge.ondblclick = () => keep(undefined);
  edge.onkeydown = (event) => {
    const by = { ArrowLeft: -STEP, ArrowRight: STEP }[event.key];
    if (!by || event.altKey || event.metaKey) return;
    event.preventDefault();
    keep(Math.min(MOST, now() + by));
  };
}
