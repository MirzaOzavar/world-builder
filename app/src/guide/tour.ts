// A short walk through the window for somebody who is new here, or has forgotten. It
// starts by itself with the first world, and again from the Help menu.
import { button, make } from "../dom";
import { texts } from "../texts";
import { endPointing, ring, seenOf } from "./pointing";

const t = texts.helping;

/** What each step points at. The first selector that finds something counts. What the
 * steps say is in `texts.helping.tour`, in the same order. */
export const STOPS = [["#world"], ["#new-record, #sheet", "#sheet"], ["#panel", "main"], ["#add-map, #maps", "main"], ["#search, #tools"], ["#help"]];

export function startTour() {
  show(0);
}

function show(at: number) {
  const { title, text } = t.tour[at];
  const last = at === STOPS.length - 1;
  const step = (to: number) => (to < STOPS.length ? to >= 0 && show(to) : endPointing());
  const card = make("div", "", "tour");
  const buttons = make("div", "", "buttons");
  const next = button(last ? t.endTour : t.next, () => step(at + 1), "main");
  buttons.append(
    make("small", t.stepOf(at + 1, STOPS.length)),
    ...(last ? [] : [button(t.skip, endPointing, "quiet")]),
    ...(at ? [button(t.before, () => step(at - 1))] : []),
    next,
  );
  card.append(make("strong", title), make("p", text), buttons);
  // The words of the step before may lie over what comes next.
  endPointing();
  const seen = STOPS[at].map(seenOf).find((elements) => elements.length) ?? [];
  ring(seen, card, (event) => {
    if (event instanceof KeyboardEvent) {
      const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (event.key === "Escape") endPointing();
      else if (by && (by < 0 || !last)) step(at + by);
      // Tab and Enter work on the buttons; nothing behind them hears a key.
      else if (event.key === "Tab" || event.key === "Enter" || event.key === " ") return;
    } else if (card.contains(event.target as Node)) return;
    event.preventDefault();
    event.stopPropagation();
  });
  next.focus({ preventScroll: true });
}
