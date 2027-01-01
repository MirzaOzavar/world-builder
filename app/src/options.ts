// The window where the user sets how the application looks and works on this computer.
// What the settings are is in `settings.ts`, and what they are called in `texts.ts`.
import type { Category } from "./backend";
import { $, button, make, withIcon } from "./dom";
import { icon, lookOfCategory, paint, type Look, type Sign } from "./look";
import { anyChosen, chosenColor, resetColors, setColor, SIDES } from "./own-colors";
import { isSwitch, isUsual, onSetting, reset, setSetting, setting, SETTING_NAMES, valuesOf, type Setting, type Value } from "./settings";
import { KEYS } from "./keys";
import { PARTS } from "./styles";
import { tabLooks } from "./tabs";
import { texts } from "./texts";
import { tells } from "./tip";
import { toolLooks } from "./tool-bar";

/** What is not set but opened, such as the backups. */
type Actions = Record<keyof typeof texts.optionActions, () => void>;
type Section = { sign: Sign; settings?: Setting[]; actions?: (keyof Actions)[]; colors?: ColorGroup[] };
type ColorGroup = keyof typeof texts.colorGroups;

const SECTIONS: Record<keyof typeof texts.optionSections, Section> = {
  graphics: { sign: "picture", settings: ["quality", "shadows", "trees", "treeDetail", "moves", "fps"] },
  looks: { sign: "tree", settings: [...PARTS, "sky", "hourLight"] },
  maps: { sign: "map", settings: ["distances", "newMaps", "wheel"] },
  appearance: { sign: "eye", settings: ["size", "reading", "toolNames", "animations"] },
  colors: { sign: "palette", colors: ["sides", "tools", "categories", "tabs"] },
  pages: { sign: "page", settings: ["previews", "undoStays", "start", "tellTravels", "tellCombats", "tellDays"] },
  sync: { sign: "cloud", actions: ["drive", "backups", "files"] },
  about: { sign: "keyboard", settings: ["news"], actions: ["updates", "shortcuts"] },
};
type SectionName = keyof typeof SECTIONS;

/** The section that is shown, also when the window opens again. */
let shown: SectionName = "graphics";
let actions: Actions;
let openCategories: () => Category[];

/** More choices than this do not stand well beside each other. */
const MOST_BESIDE = 4;

/** What sets it. */
export function control<S extends Setting>(name: S, title: string): HTMLElement {
  const names = (texts.settings[name] as { values?: Record<string, string> }).values ?? {};
  const now = setting(name);
  if (isSwitch(name)) {
    const input = make("input");
    input.type = "checkbox";
    input.setAttribute("role", "switch");
    input.setAttribute("aria-label", title);
    input.checked = now === "on";
    input.onchange = () => setSetting(name, (input.checked ? "on" : "off") as Value<S>);
    return input;
  }
  const values = valuesOf(name);
  if (values.length > MOST_BESIDE) {
    const select = make("select");
    select.setAttribute("aria-label", title);
    select.append(...values.map((value) => new Option(names[value], value, false, value === now)));
    select.onchange = () => setSetting(name, select.value as Value<S>);
    return select;
  }
  const group = make("div", "", "choices");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", title);
  for (const value of values) {
    const one = button(names[value], () => setSetting(name, value));
    one.dataset.value = value;
    one.setAttribute("aria-pressed", String(value === now));
    group.append(one);
  }
  return group;
}

function row(title: string, help: string, element: HTMLElement): HTMLElement {
  const area = make("div", "", "setting");
  const words = make("div");
  words.append(make("strong", title), make("small", help));
  area.append(words, element);
  return area;
}

// ---- colors ----------------------------------------------------------------------

const SIDE_LOOKS: Record<(typeof SIDES)[number], { name: string; sign: Sign }> = {
  world: { name: texts.worldSide, sign: "globe" },
  campaign: { name: texts.campaignSide, sign: "book" },
  session: { name: texts.sessionSide, sign: "list" },
};
/** What can have a color of its own. */
const COLORED: Record<ColorGroup, () => { name: string; look: Look }[]> = {
  sides: () => SIDES.map((side) => ({ name: SIDE_LOOKS[side].name, look: { color: side, sign: SIDE_LOOKS[side].sign, part: `side-${side}` } })),
  tools: toolLooks,
  categories: () => openCategories().filter((c) => !c.parent).map(({ id, name }) => ({ name, look: lookOfCategory(id) })),
  tabs: tabLooks,
};

/** One that can be chosen. It changes in its place, since drawing everything anew would
 * close the window in which the color is being chosen. */
function colorChoice({ name, look }: { name: string; look: Look }, changed: () => void) {
  const part = look.part!;
  const usual = () => getComputedStyle(document.documentElement).getPropertyValue(`--${look.color}`).trim();
  const element = paint(make("div", "", "colored"), look);
  element.dataset.part = part;
  const input = make("input");
  input.type = "color";
  input.setAttribute("aria-label", name);
  const back = button("", () => choose(undefined), "back");
  back.append(icon("undo"));
  back.title = texts.usualColorOf(name);
  back.setAttribute("aria-label", back.title);
  const show = () => {
    input.value = chosenColor(part) ?? usual();
    back.classList.toggle("none", !chosenColor(part));
  };
  const choose = (hex: string | undefined) => {
    setColor(part, hex);
    if (!hex) input.focus();
    changed();
  };
  input.oninput = () => choose(input.value);
  const label = make("label");
  label.append(icon(look.sign), make("span", name), input);
  element.append(label, back);
  return { element, show };
}

function colorGroups(groups: ColorGroup[]): HTMLElement[] {
  const all = groups.map((group) => ({ group, choices: COLORED[group]().map((one) => colorChoice(one, () => show())) }));
  const reset = button(texts.allUsualColors, () => {
    resetColors();
    show();
  }, "reset");
  const show = () => {
    for (const { choices } of all) for (const choice of choices) choice.show();
    reset.disabled = !anyChosen();
  };
  show();
  const areas = all.filter(({ choices }) => choices.length).map(({ group, choices }) => {
    const { name, help } = texts.colorGroups[group];
    const area = make("section", "", "color-group");
    area.dataset.setting = group;
    const list = make("div");
    list.append(...choices.map((c) => c.element));
    area.append(make("strong", name), make("small", help), list);
    return area;
  });
  return [make("p", texts.ownColorsHelp), ...areas, reset, make("small", texts.optionsHere)];
}

function draw() {
  const dialog = $<HTMLDialogElement>("options");
  // Whoever works with the keyboard goes on where they were.
  const focused = dialog.contains(document.activeElement) ? (document.activeElement as HTMLElement) : undefined;
  const at = focused && [focused.closest<HTMLElement>("[data-setting]")?.dataset.setting, focused.dataset.value, focused.dataset.section];

  const { settings = [], actions: opens = [], colors = [] } = SECTIONS[shown];
  const list = make("nav");
  list.setAttribute("aria-label", texts.options);
  for (const [name, { sign }] of Object.entries(SECTIONS) as [SectionName, Section][]) {
    const one = withIcon(button("", () => show(name)), sign, texts.optionSections[name]);
    one.dataset.section = name;
    one.setAttribute("aria-current", String(name === shown));
    list.append(one);
  }

  const content = make("div", "", "settings");
  content.append(make("h2", texts.optionSections[shown]));
  for (const name of settings) {
    const { name: title, help } = texts.settings[name];
    const one = row(title, help, control(name, title));
    one.dataset.setting = name;
    content.append(one);
  }
  for (const name of opens) {
    const { name: title, help, open } = texts.optionActions[name];
    const one = row(title, help, button(open, () => actions[name]()));
    one.dataset.setting = name;
    content.append(one);
  }
  if (settings.length) {
    const back = button(texts.resetOptions, () => settings.forEach(reset), "reset");
    back.disabled = settings.every(isUsual);
    content.append(back, make("small", texts.optionsHere));
  }

  if (colors.length) content.append(...colorGroups(colors));

  dialog.setAttribute("aria-label", texts.options);
  const close = button(texts.close, () => dialog.close(), "main");
  dialog.replaceChildren(list, content, close);
  if (!at) return;
  const [inSetting, value, section] = at;
  const again = section
    ? `[data-section="${section}"]`
    : `[data-setting="${inSetting}"] ${value ? `[data-value="${value}"]` : ":is(input, select, button)"}`;
  dialog.querySelector<HTMLElement>(section || inSetting ? again : "nav [aria-current=true]")?.focus();
}

function show(section: SectionName) {
  shown = section;
  draw();
  const dialog = $<HTMLDialogElement>("options");
  if (!dialog.open) dialog.showModal();
}

/** Everything that can be set or opened here, for the search. */
export function optionPlaces() {
  return (Object.entries(SECTIONS) as [SectionName, Section][]).flatMap(([section, { sign, settings = [], actions: opens = [], colors = [] }]) =>
    [
      ...settings.map((name) => ({ name, text: texts.settings[name] })),
      ...opens.map((name) => ({ name, text: texts.optionActions[name] })),
      ...colors.map((name) => ({ name, text: { ...texts.colorGroups[name], name: `${texts.optionSections.colors}: ${texts.colorGroups[name].name}` } })),
    ].map((one) => ({ ...one, sign, section: texts.optionSections[section], open: () => showOption(section, one.name) })),
  );
}

/** Opens the window at one of them, and points at it. */
function showOption(section: SectionName, name: string) {
  show(section);
  const row = $("options").querySelector<HTMLElement>(`[data-setting="${name}"]`);
  row?.scrollIntoView({ block: "nearest" });
  row?.classList.add("found-part");
  row?.querySelector<HTMLElement>("input, select, [aria-pressed=true], button")?.focus();
}

/** `categories` are those of the world or campaign that is open. */
export function setUpOptions(what: Actions, categories: () => Category[]) {
  actions = what;
  openCategories = categories;
  const opens = withIcon($("open-options"), "options", texts.options);
  tells(opens, texts.options, KEYS.options);
  opens.onclick = () => show(shown);
  for (const name of SETTING_NAMES) onSetting(name, () => $<HTMLDialogElement>("options").open && draw());
  document.addEventListener("keydown", (event) => {
    if (event.key !== "," || event.shiftKey || event.altKey || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    // Players may look at the other screen.
    if (!document.querySelector("dialog[open]") && $("players").hidden) show(shown);
  });
}
