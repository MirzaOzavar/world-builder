// Points at something in the window: a ring around it, words beside it, and everything
// else darker.
import "./guide.css";
import { make } from "../dom";

/** Of the elements that a selector finds, those that can be seen and have nothing over
 * them. */
export const seenOf = (selector: string) => [...document.querySelectorAll(selector)].filter(isSeen);

function isSeen(element: Element): boolean {
  const { left, top, width, height } = element.getBoundingClientRect();
  if (!width || !height) return false;
  // Over the middle of the map stands a page.
  const places = [[0.5, 0.5], [0.9, 0.5], [0.1, 0.5], [0.95, 0.9]];
  return places.some(([x, y]) => element.contains(document.elementFromPoint(left + width * x, top + height * y)));
}

let end: (() => void) | undefined;
export const endPointing = () => end?.();

/** How far the ring stands from what it goes around, and the words from the ring. */
const [EDGE, GAP] = [5, 12];

/** `onEvent` hears every click and key while it is there. Without elements the words
 * stand alone in the middle. */
export function ring(elements: Element[], content: HTMLElement, onEvent: (event: Event) => void) {
  endPointing();
  const sign = make("div", "", "pointing");
  const words = make("div", "", "pointed");
  words.setAttribute("role", "status");
  words.append(content);
  if (!elements.length) sign.classList.add("nowhere");
  document.body.append(sign, words);

  const place = () => {
    const { offsetWidth: wide, offsetHeight: high } = words;
    let [x, y] = [(innerWidth - wide) / 2, (innerHeight - high) / 2];
    if (elements.length) {
      const all = elements.map((e) => e.getBoundingClientRect());
      const left = Math.max(2, Math.min(...all.map((r) => r.left)) - EDGE);
      const top = Math.max(2, Math.min(...all.map((r) => r.top)) - EDGE);
      const right = Math.min(innerWidth - 2, Math.max(...all.map((r) => r.right)) + EDGE);
      const bottom = Math.min(innerHeight - 2, Math.max(...all.map((r) => r.bottom)) + EDGE);
      Object.assign(sign.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
      x = (left + right - wide) / 2;
      if (bottom + GAP + high < innerHeight) y = bottom + GAP;
      else if (top - GAP - high > 0) y = top - GAP - high;
      else {
        // It is as high as the window: the words stand beside it, or else inside.
        y = Math.min(top + 40, innerHeight - high - GAP);
        if (right + GAP + wide < innerWidth) x = right + GAP;
        else if (left - GAP - wide > 0) x = left - GAP - wide;
        else y = (top + bottom - high) / 2;
      }
    }
    x = Math.min(Math.max(GAP, x), innerWidth - wide - GAP);
    Object.assign(words.style, { left: `${x}px`, top: `${y}px` });
  };
  place();

  const events = ["pointerdown", "click", "keydown"];
  for (const type of events) window.addEventListener(type, onEvent, true);
  window.addEventListener("resize", place);
  end = () => {
    end = undefined;
    sign.remove();
    words.remove();
    for (const type of events) window.removeEventListener(type, onEvent, true);
    window.removeEventListener("resize", place);
  };
}
