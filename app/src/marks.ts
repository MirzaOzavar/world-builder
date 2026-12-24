// Small marks on a text, link, map or pin: who may see it, and whether it is
// decided.
import { backend, type Marks } from "./backend";
import { make } from "./dom";
import { texts } from "./texts";

const EYE = "M1.5 8S4 3.5 8 3.5 14.500 8 14.500 8 12 12.500 8 12.500 1.500 8 1.500 8Z M8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z";
const CROSSED = `${EYE} M2.500 13.500 13.500 2.500`;

function mark(label: string, on: boolean, inside: Node, change: () => void): HTMLButtonElement {
  const element = make("button", "", "mark");
  element.type = "button";
  element.setAttribute("aria-label", label);
  element.title = label;
  element.setAttribute("aria-pressed", String(on));
  element.append(inside);
  element.onclick = change;
  return element;
}

/** Shows whether players may see something, and changes it. */
export function eye(name: string, open: boolean, change: (open: boolean) => void): HTMLButtonElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", open ? EYE : CROSSED);
  svg.append(path);
  return mark(open ? texts.playersSee(name) : texts.playersDoNotSee(name), open, svg, () => change(!open));
}

/** Both marks of a text. One that is still empty gets its identity first. */
export function marks(
  name: string,
  now: Marks | undefined,
  identity: () => Promise<string>,
  change: (work: () => Promise<unknown>) => void,
): HTMLElement {
  const both = make("span", "", "marks");
  const undecided = now?.undecided ?? false;
  const question = document.createTextNode("?");
  both.append(
    mark(undecided ? texts.undecided(name) : texts.markUndecided(name), undecided, question, () =>
      change(async () => backend.setUndecided(await identity(), !undecided)),
    ),
  );
  if (now) {
    both.append(eye(name, now.open, (open) => change(async () => backend.setOpen(await identity(), open))));
  }
  return both;
}
