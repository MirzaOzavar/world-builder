// Focus: only the map, or only the text of the open page, and nothing else of the
// window. The same key or Escape brings everything back.
import { $, make } from "./dom";
import { KEYS } from "./keys";
import { icon } from "./look";
import { texts } from "./texts";
import { tells } from "./tip";

const [KEY] = KEYS.focus;
/** How long the way out stays in sight after the pointer moved. */
const SHOWN = 2500;

type Kind = "map" | "page";
export const focusNow = () => document.body.dataset.focus as Kind | undefined;

/** Escape first ends or closes one of these. */
const FIRST = "dialog[open], .pointing, .format-bar, .suggestions, .link-chooser, .context-menu, .menu > div:not([hidden]), body[data-measuring], body[data-placing]";

let begin = () => {};
let timer: number | undefined;
const wayOut = () => $("leave-focus");

function showWayOut() {
  if (!focusNow()) return;
  document.body.toggleAttribute("data-moved", true);
  clearTimeout(timer);
  timer = window.setTimeout(() => document.body.removeAttribute("data-moved"), SHOWN);
}

/** What the eye or the cursor is at stays where it is while everything around it goes. */
function keepingPlace(change: () => void) {
  const area = $("page-area");
  const top = area.getBoundingClientRect().top;
  const written = document.activeElement?.closest<HTMLElement>("#page article");
  const read = [...area.querySelectorAll<HTMLElement>("#page > article, #page > [role=tabpanel] > article")].find(
    (part) => part.getBoundingClientRect().bottom > top + 40,
  );
  const part = written ?? read;
  // At its start a page also starts in focus.
  const from = area.scrollTop > 0 || written ? part?.getBoundingClientRect().top : undefined;
  change();
  if (part && from !== undefined) area.scrollTop += part.getBoundingClientRect().top - from;
}

function set(kind: Kind | undefined) {
  if (kind === focusNow()) return;
  keepingPlace(() => {
    if (kind) document.body.dataset.focus = kind;
    else delete document.body.dataset.focus;
  });
  clearTimeout(timer);
  document.body.removeAttribute("data-moved");
  // The map and what lies over it take the room there is now.
  window.dispatchEvent(new Event("resize"));
  showWayOut();
}

export const leaveFocus = () => set(undefined);

function toggle() {
  if (focusNow()) return leaveFocus();
  begin();
  // Players see their map and its pages at once, so that is no page of its own there.
  set($("players").hidden && !$("panel").hidden ? "page" : "map");
}

/** `starts` puts away the tools whose buttons will not be seen. */
export function setUpFocus(starts: () => void) {
  begin = starts;
  const opens = $("focus");
  opens.append(icon("focus"));
  tells(opens, texts.focus, KEYS.focus);
  opens.onclick = toggle;
  const out = wayOut();
  out.append(make("span", texts.leaveFocus), make("kbd", "Esc"));
  out.onclick = leaveFocus;
  // The cursor stays in the text.
  for (const one of [opens, out]) one.onmousedown = (event) => event.preventDefault();

  for (const type of ["pointermove", "pointerdown"]) document.addEventListener(type, showWayOut, { capture: true, passive: true });
  // Before anybody else hears it, while what Escape closes is still open.
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.ctrlKey || event.metaKey) {
        // The search stands in the bar at the top.
        if (event.code === "KeyK" && !event.shiftKey && !event.altKey) leaveFocus();
        return;
      }
      if (event.altKey || event.shiftKey) return;
      if (event.key === KEY) {
        event.preventDefault();
        if (!event.repeat && !document.querySelector("dialog[open]") && $("welcome").hidden) toggle();
      } else if (event.key === "Escape" && focusNow() && !document.querySelector(FIRST)) leaveFocus();
    },
    true,
  );
}
