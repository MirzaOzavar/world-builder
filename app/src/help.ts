// The Help menu at the top right, and the keys for it. The guide itself is loaded when
// it is opened.
import { $, button, menu, withIcon } from "./dom";
import { leaveFocus } from "./focus";
import { KEYS } from "./keys";
import { openNews } from "./news";
import { showShortcuts } from "./shortcuts";
import { texts } from "./texts";
import { tells, withKeys } from "./tip";

const t = texts.helping;

/** The topic of the guide about what can be seen now, the most special first. */
const ABOUT: [string, string][] = [
  ["body[data-tracker] #panel", "combats"],
  ['#tools #combats[aria-current="true"]', "combats"],
  ['#tools #timeline[aria-current="true"]', "timeline"],
  ['#tools #templates[aria-current="true"]', "templates"],
  ['#tools #sessions[aria-current="true"]', "sessions"],
  ['#tools #knowledge[aria-current="true"]', "players"],
  ['#tools #for-the-world[aria-current="true"]', "campaigns"],
  ['#tools #gaps[aria-current="true"]', "ideas"],
  ['#tools #contradictions[aria-current="true"]', "ideas"],
  ['#tools #random[aria-current="true"]', "random"],
  ['#tools #similar[aria-current="true"]', "records"],
  ["body[data-session] #panel", "sessions"],
  ["#web", "network"],
  ["#measured", "measure"],
  ['#automize[aria-pressed="true"]', "roads"],
  ['#name-pins[aria-pressed="true"]', "pins"],
  ['#environment[aria-pressed="true"]', "look"],
  ["#shaping", "terrain"],
  [".results", "find"],
  ["#panel", "records"],
  ["#map > *", "maps"],
];
export function topicNow(): string {
  const seen = (selector: string) => [...document.querySelectorAll(selector)].some((e) => e.getClientRects().length);
  if (seen("#welcome")) return "first-steps";
  return ABOUT.find(([selector]) => seen(selector))?.[1] ?? "first-steps";
}

/** It points at things all over the window, and the tour does too. */
export async function openGuide(topic?: string) {
  const { openGuide } = await import("./guide/window");
  leaveFocus();
  openGuide(topic);
}

const TOLD = "tour was shown";
export async function startTour() {
  localStorage.setItem(TOLD, "yes");
  const { startTour } = await import("./guide/tour");
  leaveFocus();
  startTour();
}
/** For the first world on this computer, once. */
export const firstTour = async () => void (localStorage.getItem(TOLD) || (await startTour()));

export function setUpHelp({ updates, about, run }: { updates: () => void; about: () => void; run: (work: Promise<unknown>) => void }) {
  const guide = withKeys(withIcon(button("", () => run(openGuide())), "book", t.guide), KEYS.guide);
  const area = menu(
    [
      guide,
      withIcon(button("", () => run(startTour())), "flag", t.takeTour),
      withKeys(withIcon(button("", showShortcuts), "keyboard", texts.shortcuts), KEYS.list),
      withIcon(button("", () => run(openNews())), "star", t.news),
      withIcon(button("", updates), "sync", t.updates),
      withIcon(button("", about), "globe", t.about),
    ],
    { sign: "gap", name: t.help },
  );
  tells(area.querySelector("button")!, t.help, KEYS.guide);
  $("help").replaceChildren(area);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "F1" || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    // Players may look at the other screen.
    if (!document.querySelector("dialog[open]") && $("players").hidden) run(openGuide(topicNow()));
  });
}
