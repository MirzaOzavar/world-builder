// "Reset camera": one key for whatever can be moved about on the screen, which is the
// map, the map of the players and the network.
import { KEYS } from "./keys";
import { isWriting } from "./shortcuts";

/** What can be seen from elsewhere, and how it is seen as at first again. */
const views = new Map<HTMLElement, () => void>();

/** Gives back how to end it. */
export function canReset(element: HTMLElement, reset: () => void): () => void {
  views.set(element, reset);
  return () => {
    if (views.get(element) === reset) views.delete(element);
  };
}

/** Of two side by side, such as the map and the network, the one under the pointer is
 * meant, or else the one that lies on top. */
export function resetCamera() {
  const seen = [...views.keys()].filter((e) => e.getClientRects().length && !e.closest("[inert]"));
  const order = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1);
  const meant = seen.find((e) => e.matches(":hover")) ?? seen.sort(order)[0];
  if (meant) views.get(meant)!();
}

export function setUpResetCamera() {
  const [key] = KEYS.resetCamera;
  document.addEventListener("keydown", (event) => {
    if (event.key.toUpperCase() !== key || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.defaultPrevented || isWriting(document.activeElement) || document.querySelector("dialog[open]")) return;
    event.preventDefault();
    resetCamera();
  });
}
