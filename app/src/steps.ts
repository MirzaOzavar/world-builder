// The way the user went through what was open, to go back on it and forward again,
// as in a browser. It is remembered only while the window is open.
import { button } from "./dom";
import { icon } from "./look";
import type { MapScreen, View } from "./map";
import { texts } from "./texts";

/** What the panel over the map shows: the page of a record, a screen of the bar at
 * the top, what a search found, or nothing. */
export type What = { record: string } | { own: string } | { search: string } | "nothing";

/** What the user sees of it, which returns with it: the place on the page, its tab, the
 * map and the part of it, and in `folder` the open category while the categories are
 * boxes, or null at the top of them. */
export type Seen = { scroll: number; tab?: string; map?: string; view?: View; folder?: string | null };

/** `place` is the world or campaign. */
export type Step = Seen & { what: What; place: string; name: string };

/** More than anybody goes back. */
const MOST = 200;

const same = (a: What, b: What) => JSON.stringify(a) === JSON.stringify(b);
const isSearch = (what: What) => typeof what === "object" && "search" in what;

export class Steps {
  private all: Step[] = [];
  private at = -1;
  /** Whether the step is shown, and what is seen of it is not kept yet. */
  private here = false;
  /** Whether the user returns to it, and it is not shown yet. */
  private going = false;
  private readonly back: HTMLButtonElement;
  private readonly forward: HTMLButtonElement;

  /** `seen` tells how the shown step looks now. `isStill` is false for what was
   * deleted, which is passed over. */
  constructor(
    private readonly seen: () => Seen,
    private readonly isStill: (step: Step) => boolean,
    go: (by: 1 | -1) => void,
  ) {
    this.back = button("", () => go(-1), "step");
    this.forward = button("", () => go(1), "step");
    this.back.append(icon("back"));
    this.forward.append(icon("forward"));
    this.show();
  }

  get buttons() {
    return [this.back, this.forward];
  }

  get now(): Step | undefined {
    return this.all[this.at];
  }

  /** Something is shown now. The answer is the step if the user returns to it, and
   * then it is to look as it did. */
  arrive(what: What, place: string, name: string): Step | undefined {
    const { now } = this;
    const again = now?.place === place && same(now.what, what);
    const back = again && this.going ? now : undefined;
    // A word that is typed further is no other search.
    const typing = now?.place === place && !this.going && isSearch(now.what) && isSearch(what);
    if (again || typing) Object.assign(now, { what, name });
    else this.add({ what, place, name, scroll: 0 });
    this.here = true;
    this.going = false;
    this.show();
    return back;
  }

  /** The same with another map behind it is a step too. */
  changeMap(name: string) {
    const { now } = this;
    if (!now || !this.here) return;
    this.leave();
    this.add({ ...now, name: now.what === "nothing" ? name : now.name });
    this.here = true;
    this.show();
  }

  /** So is the same beside another category. To be called before that is opened. */
  changeFolder(name: string) {
    const { now } = this;
    if (!now || !this.here) return;
    this.leave();
    this.add({ ...now, name });
    this.here = true;
    this.show();
  }

  private add(step: Step) {
    this.all = [...this.all.slice(0, this.at + 1), step].slice(-MOST);
    this.at = this.all.length - 1;
  }

  /** Keeps how the shown step looks. To be called before anything of it changes, also
   * before its editors close, which makes a page shorter. */
  leave() {
    if (this.here && this.now) Object.assign(this.now, this.seen());
    this.here = false;
  }

  /** The nearest step on one side. */
  private beside(by: 1 | -1): number | undefined {
    for (let i = this.at + by; i >= 0 && i < this.all.length; i += by) if (this.isStill(this.all[i])) return i;
    return undefined;
  }

  /** Goes there. Showing it is left to the window, which then arrives at it. */
  go(by: 1 | -1): Step | undefined {
    const to = this.beside(by);
    if (to === undefined) return undefined;
    this.leave();
    this.going = true;
    this.at = to;
    this.show();
    return this.now;
  }

  /** A search that ended without a choice leaves no step. The answer is what was
   * open before it. */
  endSearch(): Step | undefined {
    this.leave();
    this.going = true;
    if (this.now && isSearch(this.now.what)) this.all.length = this.at--;
    this.show();
    return this.now && this.isStill(this.now) ? this.now : undefined;
  }

  /** Something may have been deleted, or have come back. */
  show() {
    for (const [element, by, text, keys] of [
      [this.back, -1, texts.stepBack, texts.stepBackKeys],
      [this.forward, 1, texts.stepForward, texts.stepForwardKeys],
    ] as const) {
      const to = this.beside(by);
      element.disabled = to === undefined;
      element.title = `${text(to === undefined ? undefined : this.all[to].name)} (${keys})`;
      element.setAttribute("aria-label", element.title);
    }
  }
}

/** Whether only the open category is another. */
export const onlyFolderDiffers = (a: Step, b: Step) =>
  a.place === b.place && same(a.what, b.what) && a.map === b.map && a.tab === b.tab &&
  a.folder !== undefined && b.folder !== undefined && a.folder !== b.folder;

/** Shows the map as it was, if it is the same one. */
export const lookAgain = (step: Step | undefined, map: MapScreen | undefined, shown: string | undefined): boolean =>
  !!step?.view && !!map && step.map === shown && map.showView(step.view);

export const isMac = navigator.userAgent.includes("Mac");

/** The keys of browsers, and the buttons at the side of a mouse. */
export function listenForSteps(go: (by: 1 | -1) => void) {
  const free = () => !document.querySelector("dialog[open]");
  document.addEventListener("keydown", (event) => {
    const { key, code, altKey, metaKey, ctrlKey, shiftKey } = event;
    const alone = !shiftKey && !ctrlKey;
    // With Alt and an arrow the cursor goes over a word on a Mac.
    const mac = { BracketLeft: -1, BracketRight: 1 }[code];
    const other = { ArrowLeft: -1, ArrowRight: 1 }[key];
    const own = { BrowserBack: -1, BrowserForward: 1 }[key];
    const by = own ?? (alone && (isMac ? metaKey && !altKey && mac : altKey && !metaKey && other));
    if (!by) return;
    event.preventDefault();
    if (free()) go(by as 1 | -1);
  });
  for (const type of ["mousedown", "mouseup"] as const) {
    document.addEventListener(
      type,
      (event) => {
        const by = { 3: -1, 4: 1 }[event.button];
        if (!by) return;
        // The web view has nowhere to go itself, and the map does not turn.
        event.preventDefault();
        event.stopPropagation();
        if (type === "mouseup" && free()) go(by as 1 | -1);
      },
      true,
    );
  }
}
