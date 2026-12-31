// The small box that tells what a button is and which keys do the same, once the pointer
// has rested on it. It takes the place of the box of the system for every `title`, which
// looks different on each system and knows no keys.
import { make } from "./dom";
import { together, type Keys } from "./keys";

/** So long the pointer rests before the box appears. */
const RESTS = 1000;
const GAP = 8;
/** On something larger than a button the box appears at the pointer. */
const [WIDE, HIGH] = [320, 70];

const keysOf = new WeakMap<Element, Keys>();

/** Names a button, and says which keys do the same. */
export function tells<T extends HTMLElement>(element: T, name: string, keys: Keys): T {
  element.title = name;
  element.setAttribute("aria-label", `${name} (${together(keys)})`);
  return withKeys(element, keys);
}

/** The same for one that has its name in sight. */
export function withKeys<T extends HTMLElement>(element: T, keys: Keys): T {
  keysOf.set(element, keys);
  element.dataset.keys = "";
  return element;
}

const TELLS = "[title], [data-keys]";

let over: HTMLElement | undefined;
let box: HTMLElement | undefined;
let timer: number | undefined;
let pointer = { x: 0, y: 0 };
/** The titles of what the pointer is over, taken away so that the system shows no box of
 * its own. They are given back when it leaves. */
const taken = new Map<Element, string>();

function take(element: Element) {
  const title = element.getAttribute("title");
  if (title === null) return;
  taken.set(element, title);
  element.removeAttribute("title");
}
/** A button can get another name while the pointer is over it. */
const renamed = new MutationObserver((changes) => {
  for (const { target } of changes) take(target as Element);
  if (box) show();
});

function hide() {
  clearTimeout(timer);
  box?.remove();
  box = undefined;
}

function leave() {
  hide();
  renamed.disconnect();
  for (const [element, title] of taken) if (!element.hasAttribute("title")) element.setAttribute("title", title);
  taken.clear();
  over = undefined;
}

function enter(element: HTMLElement) {
  over = element;
  // Without its own title the system would show that of what it stands in.
  for (let e: Element | null = element; e; e = e.parentElement) {
    take(e);
    if (taken.has(e)) renamed.observe(e, { attributeFilter: ["title"] });
  }
}

/** Whether the words can be read on the button itself. */
function isInSight(words: string, element: HTMLElement) {
  if (element.innerText.trim() !== words) return false;
  return ![element, ...element.querySelectorAll("*")].some(
    (e) => (e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight) && getComputedStyle(e).overflow !== "visible",
  );
}

function show() {
  hide();
  if (!over?.isConnected) return;
  const keys = keysOf.get(over);
  const words = (taken.get(over) ?? over.innerText).trim();
  if (!keys && (!words || isInSight(words, over))) return;
  box = make("div", "", "tip");
  box.setAttribute("role", "tooltip");
  if (words) box.append(make("span", words));
  if (keys) {
    const all = make("span", "", "keys");
    all.append(...keys.map((key) => make("kbd", key)));
    box.append(all);
  }
  // What is open as a dialog lies over everything else.
  (over.closest("dialog") ?? document.body).append(box);
  const it = over.getBoundingClientRect();
  const large = it.width > WIDE || it.height > HIGH;
  const at = large ? { left: pointer.x, right: pointer.x, top: pointer.y, bottom: pointer.y + 14 } : it;
  const { width, height } = box.getBoundingClientRect();
  // The card of a link keeps its place.
  const card = document.querySelector(".preview")?.getBoundingClientRect();
  const covered = !!card && card.top >= it.top;
  const below = at.bottom + GAP + height <= innerHeight && !covered;
  const left = (at.left + at.right - width) / 2;
  box.style.left = `${Math.max(GAP, Math.min(left, innerWidth - width - GAP))}px`;
  box.style.top = `${Math.max(GAP, below ? at.bottom + GAP : at.top - GAP - height)}px`;
}

export function setUpTips() {
  document.addEventListener("pointerover", (event) => {
    // A finger does not rest over anything.
    if (event.pointerType === "touch") return leave();
    const target = event.target as Element;
    const inner = target.closest<HTMLElement>(TELLS);
    // Still the same one, whose title is taken away.
    if (over?.contains(target) && (!inner || inner === over || !over.contains(inner))) return;
    leave();
    const found = target.closest<HTMLElement>(TELLS);
    if (!found) return;
    enter(found);
    // Something is being dragged.
    if (!event.buttons) timer = window.setTimeout(show, RESTS);
  });
  document.addEventListener("pointermove", ({ clientX: x, clientY: y }) => (pointer = { x, y }), { capture: true, passive: true });
  document.documentElement.addEventListener("pointerleave", leave);
  window.addEventListener("blur", hide);
  for (const type of ["pointerdown", "keydown", "scroll", "wheel"]) document.addEventListener(type, hide, { capture: true, passive: true });
}
