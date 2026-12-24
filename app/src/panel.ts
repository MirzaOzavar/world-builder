// The page over the map: open, closed, or wide for writing.
import { $ } from "./dom";
import { icon } from "./look";
import { texts } from "./texts";

const WIDE = "wide page";

const panel = () => $("panel");
const isWide = () => localStorage.getItem(WIDE) === "yes";

/** Tells how much of the map is behind the page, whenever that changes. */
export function setUpPanel(close: () => void, covers: () => void) {
  const closing = $("close-page");
  closing.append(icon("close"));
  closing.title = texts.closePage;
  closing.setAttribute("aria-label", texts.closePage);
  closing.onclick = close;
  $("widen-page").onclick = () => {
    localStorage.setItem(WIDE, isWide() ? "no" : "yes");
    draw();
    covers();
  };
  draw();
}

function draw() {
  const wide = isWide();
  document.body.toggleAttribute("data-wide", wide);
  const button = $("widen-page");
  button.replaceChildren(icon(wide ? "narrow" : "widen"));
  button.title = wide ? texts.narrowPage : texts.widenPage;
  button.setAttribute("aria-label", button.title);
}

export function showPanel(open: boolean) {
  panel().hidden = !open;
  document.body.toggleAttribute("data-page", open);
}

/** How many pixels of the map, from its left, are behind the page. */
export const covered = () =>
  panel().hidden ? 0 : panel().getBoundingClientRect().right - $("map").getBoundingClientRect().left;
