// What the application can do, so that the search finds it as well: typing "road" offers
// to make one. `results.ts` keeps commands apart from what is in the world.
//
// A new button of the bars is found when it gets a line here and its words in
// `texts.commands`. Nothing that deletes belongs here, since a command runs at once.
import type { Overview, WordList } from "./backend";
import { $ } from "./dom";
import { openGuide, startTour } from "./help";
import type { Sign } from "./look";
import type { MapTool } from "./map-bar";
import { MAP_TOOLS } from "./map-bar";
import { openNews } from "./news";
import { optionPlaces } from "./options";
import { valuesOf, type Value } from "./settings";
import { KEYS, type Keys } from "./keys";
import { resetCamera } from "./reset-camera";
import { texts } from "./texts";
import { toolCommands } from "./tool-bar";

export type Command = {
  id: string;
  name: string;
  /** Where the same can be done without the search. */
  where: string;
  help: string;
  sign: Sign;
  /** Other words by which it is found. */
  words?: string;
  keys?: Keys;
  /** Why it cannot be done now. */
  off?: string;
  /** Whether it opens a page in place of the results. The others first bring back what
   * was open before the search. */
  opens?: boolean;
  run: () => void;
};

type Window = {
  overview: () => Overview;
  /** The map that is shown, and how. */
  map: () => { in3d: boolean; clean: boolean } | undefined;
  /** Whether the page of a record is open, or was before the search. */
  page: () => boolean;
  campaigns: { id: string; name: string }[];
  enter: (campaign: string, then: () => void) => void;
  drawClean: (to: boolean) => void;
  light: (to: Value<"light">) => void;
  takeBack: (again: boolean) => void;
  /** Those that only open a window. */
  wordList: (list: WordList) => void;
  worlds: () => void;
  newCampaign: () => void;
  importWorld: () => void;
  linkNames: () => void;
  playerPages: () => void;
  addMap: () => void;
  /** Nothing if no campaign shares a map with its world. */
  matchMaps: (() => void) | undefined;
  /** Nothing if there is nothing to print. */
  print: (() => void) | undefined;
};

const words = texts.commands;

/** Presses a button, unless it is in use already: that would put it away. */
const use = (id: string) => {
  const it = $<HTMLButtonElement>(id);
  if (!it.disabled && it.getAttribute("aria-pressed") !== "true") it.click();
};
const useTool = (id: MapTool) => {
  // The strip shows where the tool is, for the next time.
  if ($("map-tools").hidden) $("edit-map").click();
  use(id);
};

/** What a search has to say so that it lists all commands. */
export const ALL = ">";

function allCommands(window: Window): Command[] {
  const map = window.map();
  const noMap = map ? undefined : words.noMap;
  const { campaign } = window.overview();
  const onMap = (id: string, sign: Sign, name: string, run: () => void, off = noMap): Command => {
    const { help, words: more } = words.map[id as keyof typeof words.map];
    return { id, name, help, words: more, sign, where: words.onMap, off, run };
  };
  const tools = (Object.keys(MAP_TOOLS) as MapTool[]).map((id): Command => {
    const { name, help, words: more } = words.tools[id];
    const needsClean = map && !map.clean && (id === "paint-map" || (id === "shape" && !map.in3d));
    return {
      id, name, help, words: more, sign: MAP_TOOLS[id].sign, where: `${words.onMap} › ${texts.editMap}`,
      off: noMap ?? (needsClean ? texts.onlyClean : undefined),
      run: () => useTool(id),
    };
  });
  const turned = !!map?.in3d;
  const maps: Command[] = [
    onMap("turn", "mountain", turned ? words.to2d : words.to3d, () => $("map-3d").querySelector<HTMLElement>('[aria-pressed="false"]')?.click()),
    onMap("draw", "picture", map?.clean ? words.toPicture : words.toClean, () => window.drawClean(!map?.clean)),
    { ...onMap("reset-camera", "camera", words.resetCamera, resetCamera, document.body.hasAttribute("data-web") ? undefined : noMap), keys: KEYS.resetCamera },
    onMap("measure", "wagon", words.measure, () => use("measure")),
    ...(campaign
      ? [onMap("journey", "map", words.journey, () => use("journey")), onMap("party", "people", words.party, () => $("party").querySelector("button")?.click())]
      : []),
    ...(window.matchMaps ? [onMap("match-maps", "sync", texts.matching.title, window.matchMaps)] : []),
    onMap("add-map", "plus", texts.addMap, window.addMap, undefined),
  ];
  const lights = valuesOf("light").map((to): Command => ({
    id: `light ${to}`,
    name: words.light(texts.settings.light.values[to]),
    help: words.lightHelp,
    words: words.lightWords[to],
    sign: ({ sunrise: "sunrise", day: "sun", dusk: "sunset", night: "moon" } as const)[to],
    where: `${words.onMap} › ${texts.environment}`,
    off: noMap,
    run: () => window.light(to),
  }));
  const elsewhere = (id: keyof typeof words.others, sign: Sign, where: string, run: () => void, keys?: Keys): Command => ({
    id, ...words.others[id], sign, where, run, keys,
  });
  const settings = optionPlaces().map(({ name, text, section, sign, open }): Command => ({
    id: `option ${name}`, ...text,
    words: (words.optionWords as Record<string, string>)[name], sign, where: `${texts.options} › ${section}`, run: open,
  }));
  return [
    ...tools,
    ...maps,
    ...lights,
    ...toolCommands(window.campaigns, window.enter),
    elsewhere("new-record", "plus", words.onLeft, () => $("new-name").focus()),
    // The session on the left has no list of records.
    ...($("select-records").checkVisibility() ? [elsewhere("select", "tick", words.onLeft, () => use("select-records"))] : []),
    { ...elsewhere("beside", "columns", words.onPage, () => use("read-beside")), off: window.page() ? undefined : words.noPage },
    { ...elsewhere("link-names", "link", words.onPage, window.linkNames), off: window.page() ? undefined : words.noPage },
    { ...elsewhere("print", "print", words.onPage, () => window.print?.(), KEYS.print), off: window.print ? undefined : words.noPage },
    { ...elsewhere("species", "people", `${words.onTop} › ${texts.templates}`, () => window.wordList("species")), opens: true },
    { ...elsewhere("languages", "people", `${words.onTop} › ${texts.templates}`, () => window.wordList("languages")), opens: true },
    elsewhere("worlds", "globe", words.onTop, window.worlds),
    elsewhere("new-campaign", "book", words.onLeft, window.newCampaign),
    elsewhere("import", "page", words.onTop, window.importWorld),
    elsewhere("player-view", "eye", words.onTop, () => $("player-view").click()),
    { ...elsewhere("player-pages", "people", `${words.onTop} › ${texts.playerView}`, window.playerPages), off: campaign ? undefined : words.noCampaign },
    elsewhere("focus", "focus", words.onTop, () => $("focus").click(), KEYS.focus),
    elsewhere("undo", "undo", words.everywhere, () => window.takeBack(false), KEYS.undo),
    elsewhere("redo", "redo", words.everywhere, () => window.takeBack(true), KEYS.redo),
    elsewhere("sync", "sync", words.onTop, () => $("sync").click()),
    elsewhere("guide", "book", `${words.onTop} › ${texts.helping.help}`, () => void openGuide(), KEYS.guide),
    elsewhere("tour", "flag", `${words.onTop} › ${texts.helping.help}`, () => void startTour()),
    elsewhere("news", "star", `${words.onTop} › ${texts.helping.help}`, () => void openNews()),
    elsewhere("options", "options", words.onTop, () => $("open-options").click(), KEYS.options),
    ...settings,
  ];
}

const letters = (text: string) => text.toLocaleLowerCase("en").match(/[\p{L}\p{N}]+/gu) ?? [];
/** The words of a command, which are the same as long as the window is open. */
const known = new Map<string, string[]>();
const wordsOf = (text: string) => {
  const found = known.get(text) ?? letters(text);
  known.set(text, found);
  return found;
};

/** How well a command fits, the least being the best. Those that fit alike stay in
 * their order, which begins with what is used most. Every typed word has to begin
 * one of its own, so that a name such as "Night Watch" brings no command. */
function fit({ id, name, words: more = "" }: Command, typed: string[]): number | undefined {
  const [own, all] = [wordsOf(name), wordsOf(`${name} ${more}`)];
  const begins = (among: string[]) => typed.every((word) => among.some((w) => w.startsWith(word)));
  if (!begins(all)) return undefined;
  const rank = begins(own) ? 0 : 1;
  // There are many settings, and what does something goes before them.
  return rank + (id.startsWith("option ") ? 2 : 0);
}

export const wantsCommands = (query: string) => query.trimStart().startsWith(ALL);

export function commandsFor(query: string, window: Window): Command[] {
  const typed = letters(query);
  if (!typed.length) return wantsCommands(query) ? allCommands(window) : [];
  // One or two letters begin too much, but "3D" is a word.
  const whole = wantsCommands(query) || typed.some((word) => word.length > 2 || /\d/.test(word));
  if (!whole) return [];
  return allCommands(window)
    .map((command) => ({ command, rank: fit(command, typed) }))
    .filter((c): c is { command: Command; rank: number } => c.rank !== undefined)
    .sort((a, b) => a.rank - b.rank)
    .map(({ command }) => command);
}
