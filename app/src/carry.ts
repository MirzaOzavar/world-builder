// Records are carried with the pointer: from a list or a link onto a category or onto a
// map. This follows the pointer and shows what would happen; whoever drew the places
// says what does. It goes by the pointer and not by the dragging of the web view, which
// is different on each system.
import type { Named } from "./backend";
import { make } from "./dom";
import { icon, lookOf, paint } from "./look";
import { isMac } from "./steps";
import { texts } from "./texts";

/** `from` is the category it was seen in, and leaves when it is moved. */
export type Carried = Named & { from?: string };
export type Cargo = { records: Carried[] };
/** Somewhere they can be let go. `text` says what happens then. */
export type Place = { element: Element; text: string; drop: (at: { clientX: number; clientY: number }) => void };

/** A smaller movement is a click. */
const CLICK = 6;
/** So near the edge a list scrolls, and so fast. */
const EDGE = 32;
const SCROLL = 9;
/** So long the pointer rests on something closed before it opens. */
const RESTS = 700;

const carried = new WeakMap<Element, () => Cargo | undefined>();

/** Says what is carried when an element is dragged. */
export function carries<T extends Element>(element: T, cargo: () => Cargo | undefined): T {
  carried.set(element, cargo);
  return element;
}

type Around = {
  /** What a link to a record carries, wherever it stands. */
  linked: (target: Element) => Cargo | undefined;
  /** `both` leaves them where they were too. */
  placeAt: (element: Element, cargo: Cargo, both: boolean) => Place | undefined;
  /** The pointer rests there with them. */
  rest: (element: Element) => void;
  /** Lists that scroll while something is carried over them. */
  lists: () => HTMLElement[];
};

/** With this key they stay where they were as well, as with files. */
const isBoth = (event: PointerEvent | KeyboardEvent) => (isMac ? event.altKey : event.ctrlKey);

export function setUpCarrying(around: Around) {
  let held: { x: number; y: number; cargo: Cargo } | undefined;
  document.addEventListener("pointerdown", (event) => {
    held = undefined;
    const target = event.target as Element;
    // A finger scrolls the list, and players only look.
    if (event.button || event.pointerType === "touch" || (isMac && event.ctrlKey) || target.closest("dialog, #players, .bin, .edit, .star")) return;
    let cargo = around.linked(target);
    for (let at: Element | null = target; at && !cargo; at = at.parentElement) cargo = carried.get(at)?.();
    if (cargo?.records.length) held = { x: event.clientX, y: event.clientY, cargo };
  });
  document.addEventListener("pointermove", (event) => {
    if (!held) return;
    if (!event.buttons) return void (held = undefined);
    if (Math.hypot(event.clientX - held.x, event.clientY - held.y) < CLICK) return;
    const { cargo } = held;
    held = undefined;
    carry(cargo, event, around);
  });
  document.addEventListener("pointerup", () => (held = undefined));
  // The picture in a box would be dragged by itself.
  document.addEventListener("dragstart", (event) => held && event.preventDefault());
}

function noClick() {
  const stop = (event: Event) => (event.preventDefault(), event.stopPropagation());
  addEventListener("click", stop, { capture: true, once: true });
  setTimeout(() => removeEventListener("click", stop, true));
}

function carry(cargo: Cargo, start: PointerEvent, around: Around) {
  const [first] = cargo.records;
  const look = lookOf(first.id);
  const ghost = paint(make("div", "", "carried"), look);
  const says = make("small");
  const name = cargo.records.length > 1 ? texts.records(cargo.records.length) : first.name;
  ghost.append(icon(look.sign), make("strong", name), says);
  document.body.append(ghost);
  document.body.toggleAttribute("data-carrying", true);
  getSelection()?.removeAllRanges();

  let at = { clientX: start.clientX, clientY: start.clientY };
  let both = isBoth(start);
  let place: Place | undefined;
  let rests: { on: Element | null; since: number } = { on: null, since: 0 };
  let going = true;

  const follow = () => {
    const under = document.elementFromPoint(at.clientX, at.clientY);
    const now = under ? around.placeAt(under, cargo, both) : undefined;
    if (now?.element !== place?.element) {
      place?.element.classList.remove("takes");
      now?.element.classList.add("takes");
    }
    place = now;
    says.textContent = now?.text ?? "";
    ghost.classList.toggle("nowhere", !now);
    const { width, height } = ghost.getBoundingClientRect();
    ghost.style.left = `${Math.min(at.clientX + 14, innerWidth - width - 4)}px`;
    ghost.style.top = `${Math.min(at.clientY + 12, innerHeight - height - 4)}px`;
    const on = under?.closest("li, button") ?? null;
    if (on !== rests.on) rests = { on, since: performance.now() };
    else if (on && performance.now() - rests.since > RESTS) {
      rests.since = Infinity;
      around.rest(on);
    }
  };
  const frame = () => {
    if (!going) return;
    for (const list of around.lists()) {
      const { left, right, top, bottom } = list.getBoundingClientRect();
      if (at.clientX < left || at.clientX > right || at.clientY < top - EDGE || at.clientY > bottom + EDGE) continue;
      if (at.clientY < top + EDGE) list.scrollTop -= SCROLL;
      else if (at.clientY > bottom - EDGE) list.scrollTop += SCROLL;
    }
    follow();
    requestAnimationFrame(frame);
  };
  const end = (drop: boolean) => {
    going = false;
    document.removeEventListener("pointermove", move, true);
    document.removeEventListener("pointerup", up, true);
    document.removeEventListener("pointercancel", leave, true);
    removeEventListener("keydown", keys, true);
    removeEventListener("keyup", keys, true);
    removeEventListener("blur", leave);
    place?.element.classList.remove("takes");
    ghost.remove();
    document.body.toggleAttribute("data-carrying", false);
    // Letting go of the button is no click, also when it was broken off before that.
    if (drop) noClick();
    else addEventListener("pointerup", noClick, { capture: true, once: true });
    if (drop) place?.drop(at);
  };
  const move = (event: PointerEvent) => {
    // It was let go outside of the window.
    if (!event.buttons) return end(false);
    at = { clientX: event.clientX, clientY: event.clientY };
    both = isBoth(event);
    follow();
  };
  const up = (event: PointerEvent) => {
    at = { clientX: event.clientX, clientY: event.clientY };
    both = isBoth(event);
    follow();
    end(true);
  };
  const leave = () => end(false);
  const keys = (event: KeyboardEvent) => {
    both = isBoth(event);
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    if (event.type === "keydown") end(false);
  };
  try {
    // So that it is followed outside of the window too.
    document.body.setPointerCapture(start.pointerId);
  } catch {
    // One that a script makes cannot be held.
  }
  document.addEventListener("pointermove", move, true);
  document.addEventListener("pointerup", up, true);
  document.addEventListener("pointercancel", leave, true);
  addEventListener("keydown", keys, true);
  addEventListener("keyup", keys, true);
  addEventListener("blur", leave);
  follow();
  requestAnimationFrame(frame);
}
