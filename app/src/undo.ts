// The last change can be taken back, whatever it was: with a click in the line that
// offers it, or with the key. The line stands over everything, wherever the click was.
//
// What is written with one call of `backend` is one step, and nothing has to be told
// here about a new one. Two cases need a word: several calls that belong together go
// through `asOne`, and a button of its own that takes something back through `takingBack`.
import { backend, type Moved } from "./backend";
import { $, button, make } from "./dom";
import { KEYS } from "./keys";
import { setting } from "./settings";
import { isWriting } from "./shortcuts";
import { texts } from "./texts";
import { withKeys } from "./tip";

/** A line that offers nothing is read quickly. */
const ONLY_SAID = 4000;

let line: HTMLElement | undefined;
let timer: number | undefined;
/** Set when the key has to do the same as the button of the line, because nothing was
 * written that could be taken back otherwise. */
let onlyHere = false;

export function dropUndo() {
  clearTimeout(timer);
  line?.remove();
  line = undefined;
  onlyHere = false;
}

/** Says something over everything, with a button or without one. Gives back what takes
 * this line away, but no later one. */
export function say(text: string, offer?: HTMLButtonElement): () => void {
  dropUndo();
  const mine = (line = make("div", "", "undone"));
  line.setAttribute("role", "status");
  line.append(make("span", text));
  if (offer) line.append(offer);
  // Long enough to read it and to think again. After that there is the trash.
  const stays = setting("undoStays");
  if (!offer) timer = window.setTimeout(dropUndo, ONLY_SAID);
  else if (stays === "always") line.append(button(texts.close, dropUndo, "quiet"));
  else timer = window.setTimeout(dropUndo, Number(stays) * 1000);
  // Behind an open dialog nothing can be clicked.
  (document.querySelector("dialog[open]") ?? document.body).append(line);
  return () => {
    if (line === mine) dropUndo();
  };
}

/** Says what is gone, and offers to undo it, or something else that is done now or not.
 * `undo` gives back its work, if that takes time. `unwritten` says that it is about
 * something that is not in the world, such as a setting. */
export function offerUndo(text: string, undo: () => unknown, label = texts.undo, unwritten = false): () => void {
  const back = button(label, () => {
    dropUndo();
    if (label === texts.undo && !unwritten) void takingBack(undo);
    else undo();
  });
  const forget = say(text, back);
  onlyHere = unwritten;
  return forget;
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

/** Runs what takes something back. The key then goes on with what was before that, and
 * does not take back the taking back. */
export async function takingBack(undo: () => unknown) {
  const from = await backend.stepsNow();
  await undo();
  await backend.stepsTakenBack(from);
}

/** Runs several changes that are taken back together. With `kinds` only changes of such
 * items belong to them, since the user may do something else meanwhile. */
export async function asOne<T>(work: () => Promise<T>, kinds: string[] = []): Promise<T> {
  const from = await backend.stepsNow();
  try {
    return await work();
  } finally {
    await backend.joinSteps(from, kinds);
  }
}

/** Marks the button of a tool that takes back its last stroke. While it can be seen and
 * there is one, the key does the same. */
export function takesStroke<T extends HTMLElement>(element: T): T {
  element.dataset.takesStroke = "";
  return withKeys(element, KEYS.undo);
}

/** Says what the key did, and offers the opposite. */
export function sayMoved(moved: Moved | null, again: boolean, other: () => void) {
  if (!moved) return say(again ? texts.steps.nothingAgain : texts.steps.nothing);
  const text = (again ? texts.steps.again : texts.steps.back)(moved);
  if (!moved.done) return say(text);
  const offer = button(again ? texts.undo : texts.redo, () => {
    dropUndo();
    other();
  });
  return say(text, withKeys(offer, again ? KEYS.undo : KEYS.redo));
}

/** Where something was typed that the field itself can take back. */
const typed = new WeakSet<Element>();
const fieldOf = (at: Element | null) =>
  at && isWriting(at) && !(at instanceof HTMLSelectElement) ? (at.closest("[contenteditable=true]") ?? at) : undefined;

/** Listens for the keys. `go` takes back the last change, or does it again. */
export function setUpTakingBack(go: (again: boolean) => Promise<void>) {
  document.addEventListener("input", ({ target }) => {
    const field = fieldOf(target as Element);
    if (field) typed.add(field);
  }, true);
  // It was finished, and what it said is written.
  document.addEventListener("change", ({ target }) => typed.delete(target as Element), true);

  let strokes = false;
  let busy = false;
  document.addEventListener("keydown", (event) => {
    if (event.altKey || !(event.ctrlKey || event.metaKey)) return;
    // The letter and not its place, except where the keyboard has other letters.
    const key = /^[a-z]$/i.test(event.key) ? event.key.toLowerCase() : event.code.slice(-1).toLowerCase();
    const again = (key === "z" && event.shiftKey) || (key === "y" && !event.shiftKey);
    if (key !== "z" && !again) return;
    // A text takes back its own words first.
    if (event.defaultPrevented) return;
    const field = fieldOf(document.activeElement);
    if (field && typed.has(field)) {
      if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) event.preventDefault();
      return;
    }
    event.preventDefault();
    if (!$("players").hidden) return;
    const offered = line?.querySelector("button");
    // What is behind a dialog cannot be seen.
    if (document.querySelector("dialog[open]")) {
      if (!again && line?.closest("dialog")) offered?.click();
      return;
    }
    const tools = [...document.querySelectorAll<HTMLButtonElement>("[data-takes-stroke]")].filter((t) => t.checkVisibility());
    const tool = tools.find((t) => !t.disabled);
    if (again && strokes && tools.length) return void say(texts.steps.noStrokeAgain);
    strokes = !again && !!tool;
    if (!again && tool) return tool.click();
    if (!again && onlyHere) return offered?.click();
    // While the key is held down, one after the other.
    if (busy && event.repeat) return;
    busy = true;
    void go(again).finally(() => (busy = false));
  });
}
