// What was deleted with one click can be brought back with another. The line that
// offers it stands over everything, wherever the click was.
import { backend } from "./backend";
import { button, make } from "./dom";
import { texts } from "./texts";

/** Long enough to read it and to think again. After that there is the trash. */
const STAYS = 12_000;

let line: HTMLElement | undefined;
let timer: number | undefined;

export function dropUndo() {
  clearTimeout(timer);
  line?.remove();
  line = undefined;
}

/** Says what is gone, and offers to undo it. */
export function offerUndo(text: string, undo: () => void) {
  dropUndo();
  line = make("div", "", "undone");
  line.setAttribute("role", "status");
  const back = button(texts.undo, () => {
    dropUndo();
    undo();
  });
  line.append(make("span", text), back);
  // Behind an open dialog nothing can be clicked.
  (document.querySelector("dialog[open]") ?? document.body).append(line);
  timer = window.setTimeout(dropUndo, STAYS);
}

/** Deletes an item without a question. `change` runs something and shows the result. */
export function deleteWithUndo(
  id: string,
  text: string,
  remove: () => Promise<unknown>,
  change: (work: () => Promise<unknown>) => void,
) {
  change(async () => {
    await remove();
    offerUndo(text, () => change(() => backend.bringBack(id)));
  });
}
