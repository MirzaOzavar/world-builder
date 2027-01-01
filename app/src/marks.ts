// Small marks on a text, link, map or pin: who may see it, and whether it is
// decided.
import { backend, type Marks, type Named, type Overview } from "./backend";
import { askDetails, detailsText } from "./details";
import { $, ask, button, make } from "./dom";
import { secretMark } from "./secrets";
import { texts } from "./texts";
import { askWho, isSame, namesOf, playersOf, audienceOf, type Seen } from "./who";

const EYE = "M1.5 8S4 3.5 8 3.5 14.500 8 14.500 8 12 12.500 8 12.500 1.500 8 1.500 8Z M8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z";
const CROSSED = `${EYE} M2.500 13.500 13.500 2.500`;

export function mark(label: string, on: boolean, inside: Node, change: () => void): HTMLButtonElement {
  const element = make("button", "", "mark");
  element.type = "button";
  element.setAttribute("aria-label", label);
  element.title = label;
  element.setAttribute("aria-pressed", String(on));
  element.append(inside);
  element.onclick = change;
  return element;
}

/** Who sees something, if it can be shown to some players alone. */
type Who = { players: Named[] | undefined; seen: Seen; set: (to: Seen) => void };

/** Shows whether players may see something, and changes it. */
export function eye(name: string, open: boolean, change: (open: boolean) => void, who?: Who): HTMLButtonElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", open ? EYE : CROSSED);
  svg.append(path);
  if (!who?.players) return mark(open ? texts.playersSee(name) : texts.playersDoNotSee(name), open, svg, () => change(!open));
  const { seen, set } = who;
  const players = who.players;
  const choose = () => askWho(texts.who.title(name), "", players, seen, (to) => isSame(to, seen) || set(to));
  const some = namesOf(seen, players);
  const label = some ? texts.who.someSee(name, some) : open ? texts.playersSee(name) : texts.playersDoNotSee(name);
  if (some) path.setAttribute("d", EYE);
  const element = mark(label, open || !!some, svg, () => (some ? choose() : change(!open)));
  element.title = some ? label : `${label} ${texts.who.rightClick}`;
  if (some) {
    element.classList.add("some");
    element.append(make("small", String(seen.players.length)));
  }
  element.oncontextmenu = (event) => {
    event.preventDefault();
    event.stopPropagation();
    choose();
  };
  return element;
}

/** The eye of a part of a page. */
export const eyeOf = (name: string, item: { id: string; open: boolean }, { overview, change }: MarkOptions) =>
  eye(name, item.open, (open) => change(() => backend.setOpen(item.id, open)), {
    players: playersOf(overview()),
    seen: audienceOf(overview(), item),
    set: (to) => change(() => backend.showParts([[item.id, to]])),
  });

/** The campaign's own text is lost with it, so it asks first. */
export function followWorld(
  name: string,
  identity: () => Promise<string>,
  change: (work: () => Promise<unknown>) => void,
) {
  const dialog = $<HTMLDialogElement>("ask");
  ask(texts.followTitle(name), texts.followText, [
    button(
      texts.follow,
      () => {
        dialog.close();
        change(async () => backend.followWorld(await identity()));
      },
      "main",
    ),
    button(texts.cancel, () => dialog.close()),
  ]);
}

/** To see whether the marks of a text are still right. */
export const markState = ({ open, undecided, differs, details }: Marks) =>
  JSON.stringify([open, undecided, differs, details]);

export type MarkOptions = {
  overview: () => Overview;
  change: (work: () => Promise<unknown>) => void;
};

/** Opens what is said about something: whether it is true, and while it is valid. */
export function detailsMark(
  name: string,
  now: Marks & { id: string },
  { overview, change }: MarkOptions,
  only: "truth" | "all" = "all",
): HTMLButtonElement {
  const { calendar } = overview();
  const dots = document.createTextNode("⋯");
  const said = detailsText(now.details, calendar) !== "";
  return mark(texts.details(name), said, dots, () =>
    askDetails(name, now.details, calendar, only, (details) => change(() => backend.setDetails(now.id, details))),
  );
}

/** The marks of a text. One that is still empty gets its identity first. */
export function marks(
  name: string,
  now: (Marks & { id: string }) | undefined,
  identity: () => Promise<string>,
  options: MarkOptions,
): HTMLElement {
  const { change } = options;
  const both = make("span", "", "marks");
  if (now) {
    both.dataset.marks = now.id;
    both.dataset.state = markState(now);
  }
  if (now?.differs) {
    const same = document.createTextNode("≠");
    both.append(mark(texts.differsHere(name), true, same, () => followWorld(name, identity, change)));
  }
  const undecided = now?.undecided ?? false;
  const question = document.createTextNode("?");
  both.append(
    mark(undecided ? texts.undecided(name) : texts.markUndecided(name), undecided, question, () =>
      change(async () => backend.setUndecided(await identity(), !undecided)),
    ),
  );
  if (now) both.append(...secretMark(name, now, options));
  if (now) {
    both.append(detailsMark(name, now, options));
    both.append(eyeOf(name, now, options));
  }
  return both;
}
