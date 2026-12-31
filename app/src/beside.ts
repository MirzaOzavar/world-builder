// A click that opens a link beside the page and not in its place: with the middle
// button of the mouse, or with Ctrl (⌘ on a Mac) held.

import { recordOf } from "./record-links";

let open: ((record: string) => void) | undefined;

/** What leads to a record: buttons, links in texts, and the lists on the left. */
const LINKS = `[data-leads], [data-record], a[href^="record:"]`;

export const wantsBeside = (event: MouseEvent) => event.button === 1 || event.ctrlKey || event.metaKey;
export const openBeside = (record: string) => open?.(record);

const recordAt = (event: Event) => {
  const link = (event.target as Element).closest<HTMLElement>(LINKS);
  // Players see one page at a time.
  if (!link || link.closest("#players")) return undefined;
  return link.dataset.leads ?? link.dataset.record ?? recordOf(link.getAttribute("href")!);
};

export function setUpBeside(show: (record: string) => void) {
  open = show;
  // The middle button would begin to scroll, or paste.
  document.addEventListener("mousedown", (event) => event.button === 1 && recordAt(event) && event.preventDefault(), true);
  document.addEventListener("auxclick", (event) => {
    const record = event.button === 1 && recordAt(event);
    if (!record) return;
    event.preventDefault();
    show(record);
  });
  document.addEventListener(
    "click",
    (event) => {
      // In the lists it chooses several, and texts follow their links themselves.
      if (!wantsBeside(event) || !(event.target as Element).closest("[data-leads]")) return;
      const record = recordAt(event);
      if (!record) return;
      event.preventDefault();
      event.stopPropagation();
      show(record);
    },
    true,
  );
}
