// The page over the map: open, closed, or wide for writing.
import { $ } from "./dom";
import { icon } from "./look";
import { texts } from "./texts";

const WIDE = "wide page";

const panel = () => $("panel");
export const isWide = () => localStorage.getItem(WIDE) === "yes";

/** Lets the map be seen beside the page. */
export let narrowPage: () => void = () => {};

/** Wide for writing or reading, or narrow. */
export let widenPage: (wide: boolean) => void = () => {};

/** Tells how much of the map is behind the page, whenever that changes. */
export function setUpPanel(close: () => void, covers: () => void) {
  const closing = $("close-page");
  closing.append(icon("close"));
  closing.title = texts.closePage;
  closing.setAttribute("aria-label", texts.closePage);
  closing.onclick = close;
  widenPage = (wide) => {
    localStorage.setItem(WIDE, wide ? "yes" : "no");
    draw();
    covers();
  };
  $("widen-page").onclick = () => widenPage(!isWide());
  narrowPage = () => isWide() && widenPage(false);
  draw();
}

function draw() {
  const wide = isWide();
  document.body.toggleAttribute("data-wide", wide);
  nameWiden($("widen-page"));
}

/** What the button does now. */
export function nameWiden(button: HTMLElement) {
  const wide = isWide();
  button.replaceChildren(icon(wide ? "narrow" : "widen"));
  button.title = wide ? texts.narrowPage : texts.widenPage;
  button.setAttribute("aria-label", button.title);
}

export function showPanel(open: boolean) {
  panel().hidden = !open;
  document.body.toggleAttribute("data-page", open);
}

/** How many pixels of the map, from its left, are behind the page, or behind the
 * network while there is no page. */
export function covered() {
  const map = $("map").getBoundingClientRect();
  if (!panel().hidden) return panel().getBoundingClientRect().right - map.left;
  // It may still be moving there.
  const web = parseFloat(getComputedStyle(document.body).getPropertyValue("--web")) / 100;
  return $("web").hidden ? 0 : map.width * web;
}
