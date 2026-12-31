// What was deleted with one click can be brought back with another. The line that
// offers it stands over everything, wherever the click was.
import { backend } from "./backend";
import { button, make } from "./dom";
import { setting } from "./settings";
import { texts } from "./texts";

let line: HTMLElement | undefined;
let timer: number | undefined;

export function dropUndo() {
  clearTimeout(timer);
  line?.remove();
  line = undefined;
}

/** Says what is gone, and offers to undo it, or something else that is done now or not.
 * Gives back what takes this offer away, but no later one. */
export function offerUndo(text: string, undo: () => void, label = texts.undo): () => void {
  dropUndo();
  const mine = (line = make("div", "", "undone"));
  line.setAttribute("role", "status");
  const back = button(label, () => {
    dropUndo();
    undo();
  });
  line.append(make("span", text), back);
  // Long enough to read it and to think again. After that there is the trash.
  const stays = setting("undoStays");
  if (stays === "always") line.append(button(texts.close, dropUndo, "quiet"));
  else timer = window.setTimeout(dropUndo, Number(stays) * 1000);
  // Behind an open dialog nothing can be clicked.
  (document.querySelector("dialog[open]") ?? document.body).append(line);
  return () => {
    if (line === mine) dropUndo();
  };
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
