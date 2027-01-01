// The buttons at the top that open something of the whole world or campaign, each
// with a sign and a color of its own. What they open is decided in `main`.
import type { Named, Overview } from "./backend";
import type { Command } from "./commands";
import { $, withIcon } from "./dom";
import { KEYS, type Keys } from "./keys";
import { paint, type Look } from "./look";
import { onSetting, setting } from "./settings";
import { texts } from "./texts";
import { tells } from "./tip";

type Tool = Look & { text: string; help?: string; keys?: Keys };

/** No two that stand side by side have colors that look alike. */
const TOOLS = {
  notes: { color: "nation", sign: "note", text: texts.quickNote, keys: KEYS.note },
  timeline: { color: "system", sign: "hourglass", text: texts.timeline },
  network: { color: "organization", sign: "network", text: texts.network, help: texts.networkHelp },
  templates: { color: "nature", sign: "template", text: texts.templates },
  sessions: { color: "species", sign: "book", text: texts.sessions },
  knowledge: { color: "cosmos", sign: "key", text: texts.playersKnow },
  combats: { color: "war", sign: "swords", text: texts.combats },
  "for-the-world": { color: "place", sign: "globe", text: texts.forTheWorld },
  similar: { color: "cosmos", sign: "same", text: texts.similar },
  replace: { color: "nature", sign: "replace", text: texts.replace, keys: KEYS.replace },
  gaps: { color: "faith", sign: "gap", text: texts.gaps },
  contradictions: { color: "war", sign: "unequal", text: texts.contradictions },
  random: { color: "economy", sign: "die", text: texts.randomGenerator },
  trash: { color: "archive", sign: "trash", text: texts.trash },
} satisfies Record<string, Tool>;
export type ToolName = keyof typeof TOOLS;
const lookOfTool = (id: ToolName): Look => ({ ...TOOLS[id], part: `tool-${id}` });
/** For the options. */
export const toolLooks = () => (Object.keys(TOOLS) as ToolName[]).map((id) => ({ name: TOOLS[id].text, look: lookOfTool(id) }));

export const toolText = (id: string): string | undefined => (TOOLS as Record<string, Tool>)[id]?.text;

/** Only a campaign has these. */
const inCampaigns: ToolName[] = ["sessions", "knowledge", "combats"];
/** These do not take the place of what the search found. */
const IN_WINDOWS: ToolName[] = ["notes", "network", "trash"];
const all = Object.entries(TOOLS) as [ToolName, Tool][];

function name(id: ToolName, text: string) {
  const { help, keys } = TOOLS[id] as Tool;
  // Without room for its name a button still tells it.
  $(id).title = help ? `${text} (${help})` : text;
  $(id).setAttribute("aria-label", text);
  if (keys) tells($(id), text, keys);
  withIcon($(id), TOOLS[id].sign, text);
}

export function setUpTools(open: Record<ToolName, () => void>) {
  $("tools").setAttribute("aria-label", texts.tools);
  for (const [id, look] of all) {
    paint($(id), lookOfTool(id));
    name(id, look.text);
    $(id).onclick = open[id];
  }
  window.addEventListener("resize", fitAgain);
  onSetting("toolNames", fitAgain);
  // The names are wider or narrower in the typeface that arrives.
  void document.fonts.ready.then(fitAgain);
}

/** `shown` are the one whose page is open, and what lies over the map. */
export function showTools({ campaign, notes }: Overview, shown: (ToolName | undefined)[]) {
  for (const id of inCampaigns) $(id).hidden = !campaign;
  for (const id of ["templates", "similar"]) $(id).hidden = !!campaign;
  $("for-the-world").hidden = campaign?.mode !== "keep_differences";
  name("notes", texts.quickNotes(notes));
  for (const [id] of all) $(id).setAttribute("aria-current", String(shown.includes(id)));
  fitTools();
}

/** The same as commands for the search. In a world, those that only its campaigns have
 * lead there: `enter` opens a campaign and then the tool. */
export function toolCommands(campaigns: Named[], enter: (campaign: string, open: () => void) => void): Command[] {
  return all.flatMap(([id, { text, sign }]): Command[] => {
    const { help, words } = texts.commands.pages[id];
    const command: Omit<Command, "run"> = { id, name: text, help, words, sign, where: texts.commands.onTop, opens: !IN_WINDOWS.includes(id) };
    // The network stays when it is open already.
    const open = () => {
      if (id !== "network" || $(id).getAttribute("aria-current") !== "true") $(id).click();
    };
    if (!$(id).hidden) return [{ ...command, keys: (TOOLS[id] as Tool).keys, run: open }];
    if (!inCampaigns.includes(id)) return [];
    return campaigns.map((c) => ({ ...command, id: `${id} ${c.id}`, name: `${text} › ${c.name}`, opens: true, run: () => enter(c.id, open) }));
  });
}

/** What the bar held when it was measured. */
let measured = "";

/** Shows the names of the buttons beside their signs, below them in a narrower
 * window, or not at all if even that has no room. */
export function fitTools() {
  const bar = $("tools").parentElement!;
  // Measuring makes the browser lay out the whole window at once, which takes long
  // in a large world. So it waits for a change that can make a difference.
  const parts = [...bar.children, ...$("tools").children] as HTMLElement[];
  const held = JSON.stringify(parts.map((p) => !p.hidden && p.id !== "status" && [p.textContent, p.className]));
  if (held === measured) return;
  measured = held;
  const fits = () => {
    // The width of what is in it is rounded, and may hide that a part of a pixel is cut off.
    const cut = bar.lastElementChild!.getBoundingClientRect().right > bar.getBoundingClientRect().right;
    return bar.scrollWidth <= bar.clientWidth && !cut;
  };
  delete bar.dataset.tight;
  for (const names of setting("toolNames") === "never" ? ["none"] : ["beside", "below", "none"]) {
    bar.dataset.names = names;
    if (fits()) return;
  }
  // Then what has a key too goes.
  bar.dataset.tight = "";
}

function fitAgain() {
  measured = "";
  fitTools();
}
