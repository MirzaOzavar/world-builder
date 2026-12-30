// The panel that chooses how a map looks in 3D, for all maps or only for this one, and
// that paints parts of a map in
// other looks and plants forests on it.
import { countryAt } from "./automize";
import { backend, type MapView } from "./backend";
import { buildingOf } from "./buildings";
import { kindsOf } from "./coast-map";
import { fromFile, type Colors } from "./colors";
import { button, labelled, make } from "./dom";
import { colorButtons, politicalChoice } from "./land-choice";
import { PAINTABLE, type Paint } from "./regions";
import type { Brush, ReliefMap } from "./relief";
import { daylight, onDaylight } from "./daylight";
import { onSetting, setSetting, setting, valuesOf } from "./settings";
import { signOf } from "./pins";
import { choice, paintOn } from "./strokes";
import { PARTS, SETS, setIn, SET_NAMES, setWith, stylesOf, wearEverywhere, type Part, type Styles } from "./styles";
import pictures from "./styles.webp";
import { texts } from "./texts";

type Window = {
  /** The map that is shown, as it is known now. */
  view: () => MapView | undefined;
  /** Keeps the look that this map has of its own. Nothing gives it that of all maps. */
  keep: (styles: Styles | null) => Promise<void>;
  /** Keeps the look of a single road or pin. */
  keepOne: (item: string, style: string | null) => Promise<void>;
  /** The political map that lies over it. */
  political: () => string | undefined;
  /** Opens the panel that plants forests over a part of the land. */
  plantForests: () => void;
  /** Shows the clean map, and then this panel again. */
  toClean: () => void;
  run: (work: Promise<unknown>) => void;
  done: () => void;
};

export type Environment = {
  /** Another computer or another panel may have changed the look. */
  refresh: () => void;
  /** A road or a pin was clicked. Tells whether that was meant for this panel. */
  pickRoad: (road: string) => boolean;
  pickPin: (pin: string) => boolean;
  end: () => void;
};

type Tab = "everything" | Part;
const TABS: Tab[] = ["everything", ...PARTS];
/** The one that was open last. */
let tab: Tab = "everything";

/** What gets the look that is clicked. */
type Place = keyof typeof texts.lookPlaces;
const OF_LAND: Place[] = ["whole", "brush", "area", "color"];
const PLACES: Partial<Record<Tab, Place[]>> = { roads: ["whole", "road"], buildings: ["whole", "pin"], light: ["whole"] };
const placesOf = (tab: Tab) => PLACES[tab] ?? OF_LAND;
let wanted: Place = "whole";
/** Whether the parts of a painted place get looks that fit together. The tab "Everything"
 * is there for that, so in the others only what the tab is about changes at first. */
let together = false;

/** What is painted when a look of a tab is chosen, or `null` for that of the rest. */
export function paintOf(tab: Tab, style: string | null, together: boolean): Paint {
  if (tab !== "everything" && !together) return { [tab]: style };
  const set = style === null ? undefined : SETS[tab === "everything" ? (style as keyof typeof SETS) : setWith(style)];
  return Object.fromEntries(PAINTABLE.map((part) => [part, set ? set[part] : null]));
}

/** Rows and columns of `styles.webp`: a row for each tab, with its looks in their order. */
const [ROWS, COLUMNS] = [TABS.length, SET_NAMES.length];
const TREES: Brush[] = ["plant", "clear"];

export function showEnvironment(area: HTMLElement, map: ReliefMap, window: Window): Environment {
  const id = window.view()!.id;
  /** What this map had before it was given the look of all maps, to go back to. */
  let last: Styles | undefined;
  /** What is being kept, until the map is read again. */
  let waiting: Styles | null | undefined;

  const own = () => {
    if (waiting !== undefined) return waiting;
    const view = window.view();
    return view?.id === id && view.styles ? stylesOf(view.styles) : null;
  };
  const keep = (styles: Styles | null) => {
    waiting = styles;
    draw();
    const saved = window.keep(styles).finally(() => {
      // Another one may have been chosen meanwhile.
      if (waiting !== styles) return;
      waiting = undefined;
      draw();
    });
    window.run(saved);
  };
  const wear = (change: Partial<Styles>) => {
    const now = own();
    if (now) keep({ ...now, ...change });
    else wearEverywhere(change);
  };

  // ---- what is painted -----------------------------------------------------------------

  /** The look that the brush or the next click gives. `null` is that of the rest. */
  let picked: string | null | undefined;
  let letTool: (() => void) | undefined;
  const place = (): Place => (placesOf(tab).includes(wanted) ? wanted : "whole");
  const paint = () => paintOf(tab, picked ?? null, together);

  /** Puts the brush into the hand of the user, or away. */
  const arm = () => {
    letTool?.();
    letTool = undefined;
    map.setBrush(undefined);
    const how = place();
    if (picked === undefined || (how !== "brush" && how !== "area")) return;
    letTool = paintOn(
      map,
      {
        radius: () => (how === "brush" ? map.brushSize : undefined),
        stroke: (from, to) => {
          try {
            map.paintLook(from, to, paint());
          } catch (error) {
            window.run(Promise.reject(error));
          }
        },
        end: () => map.endLook(),
        click: (at) => map.fillLook(at, paint()),
      },
      window.run,
    );
  };
  const pick = (style: string | null) => {
    if (place() === "color") window.run(cover(style));
    else picked = style;
    arm();
    draw();
  };

  /** The political map whose colors are offered. */
  const chosen = new Set<number>();
  let painted: { colors: Colors; at: (u: number, v: number) => number } | undefined;
  let opened: string | undefined;
  const cover = async (style: string | null) => {
    const { at } = painted!;
    await map.coverLook((u, v) => chosen.has(at(u, v)), paintOf(tab, style, together));
  };
  const lands = make("div", "", "trees");
  const colors = make("div", "", "colors");
  const political = politicalChoice(undefined, () => {});
  const openPolitical = async (id: string | undefined) => {
    opened = id;
    const file = window.view()?.political.find((p) => p.id === id)?.colors;
    const found = file ? await fromFile(await backend.mapFile(file)) : undefined;
    const kinds = found && (map.clean?.kinds ?? (await kindsOf(window.view()!)));
    if (opened !== id) return;
    painted = found && kinds && { colors: found, at: (u, v) => countryAt(found, kinds, [u, v]) };
    chosen.clear();
    colors.replaceChildren(...(found ? colorButtons(found.palette, new Set(found.points), chosen, () => draw()) : []));
    draw();
  };
  political.setAttribute("aria-label", texts.politicalFor);
  political.onchange = () => window.run(openPolitical(political.value));
  lands.append(political, colors);
  const drawLands = () => {
    lands.hidden = place() !== "color";
    if (lands.hidden) return;
    const all = (window.view()?.political ?? []).filter((p) => p.colors);
    political.replaceChildren(...all.map((p) => new Option(p.name, p.id)));
    political.hidden = colors.hidden = !all.length;
    if (!all.some((p) => p.id === opened)) {
      const first = all.find((p) => p.id === window.political()) ?? all[0];
      if (first) window.run(openPolitical(first.id));
    }
    political.value = opened ?? "";
  };

  const spots = make("div");
  const hint = make("small");
  const drawPlaces = () => {
    const all = placesOf(tab);
    spots.hidden = all.length < 2;
    hint.hidden = place() === "whole" && (!map.hasLooks || all !== OF_LAND);
    const row = choice(all.map((name): [Place, string] => [name, texts.lookPlaces[name]]), place(), (to) => {
      wanted = to;
      if (to === "whole") picked = undefined;
      arm();
      draw();
    });
    row.classList.add("two");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", texts.lookWhere);
    spots.replaceChildren(row);
    const none = place() === "color" && !window.view()?.political.some((p) => p.colors);
    hint.textContent = none ? texts.noPoliticalYet : texts.lookHelp[place()];
  };

  const joined = make("div", "", "joined");
  const drawJoined = () => {
    const isPainted = OF_LAND.includes(place()) && place() !== "whole";
    joined.hidden = !isPainted;
    const row = choice<boolean>([[true, texts.on], [false, texts.off]], together || tab === "everything", (to) => {
      together = to;
      // Then one of them has to be chosen.
      if (!to && tab === "everything") {
        tab = "forest";
        picked = undefined;
        arm();
      }
      draw();
    });
    row.classList.add("two");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", texts.together);
    joined.replaceChildren(make("h3", texts.together), row, make("small", together || tab === "everything" ? texts.togetherOn : texts.togetherOff));
  };

  /** On this computer, for all maps. */
  const sky = make("div", "", "joined");
  const drawSky = () => {
    sky.hidden = tab !== "light";
    const { name, help } = texts.settings.sky;
    const row = choice<"on" | "off">([["on", texts.on], ["off", texts.off]], setting("sky"), (to) => setSetting("sky", to));
    row.classList.add("two");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", name);
    sky.replaceChildren(make("h3", name), row, make("small", help));
  };

  /** The same for the time of day in the calendar. */
  const hours = make("div", "", "joined");
  const drawHours = () => {
    hours.hidden = tab !== "light";
    const { name, help } = texts.settings.hourLight;
    const row = choice<"on" | "off">([["on", texts.on], ["off", texts.off]], setting("hourLight"), (to) => setSetting("hourLight", to));
    row.classList.add("two");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", name);
    const now = daylight();
    hours.replaceChildren(make("h3", name), row, make("small", now ? texts.hourDecides(texts.settings.light.values[now].toLowerCase()) : help));
  };

  const clear = button(texts.clearLooks, () => window.run(map.clearLooks()));

  /** Lets a single road or pin have the chosen look. */
  const give = (item: { id: string; style?: string | null } | undefined) => {
    const [now, before] = [picked, item?.style ?? null];
    if (!item || now === undefined || now === before) return;
    window.run(window.keepOne(item.id, now).then(() => map.step({ back: () => window.keepOne(item.id, before) })));
  };

  // ---- the looks -----------------------------------------------------------------------

  const tabs = make("div", "", "tabs");
  tabs.setAttribute("role", "tablist");
  for (const name of TABS) {
    const one = button(name === "everything" ? texts.everything : texts.settings[name].name, () => {
      tab = name;
      picked = undefined;
      arm();
      draw();
    });
    one.dataset.tab = name;
    one.setAttribute("role", "tab");
    tabs.append(one);
  }

  const looks = make("div", "", "looks");
  const drawLooks = (now: Styles) => {
    const whole = place() === "whole";
    const pressed = whole ? (tab === "everything" ? setIn(now) : now[tab]) : picked;
    const names: Record<string, string> = tab === "everything" ? texts.styleSets : texts.settings[tab].values;
    const values: readonly (string | null)[] = tab === "everything" ? SET_NAMES : valuesOf(tab);
    const focused = looks.contains(document.activeElement) && (document.activeElement as HTMLElement).dataset.style;
    looks.replaceChildren(
      ...[...values, ...(whole ? [] : [null])].map((value, column) => {
        const picture = make("i");
        picture.style.backgroundImage = `url("${pictures}")`;
        picture.style.backgroundSize = `${COLUMNS * 100}% ${ROWS * 100}%`;
        picture.style.backgroundPosition = `${(column / (COLUMNS - 1)) * 100}% ${(TABS.indexOf(tab) / (ROWS - 1)) * 100}%`;
        const one = button("", () => (whole ? wear(tab === "everything" ? SETS[value as keyof typeof SETS] : { [tab]: value }) : pick(value)));
        if (value === null) one.append(make("span", texts.likeRest));
        else one.append(picture, make("span", names[value]));
        one.dataset.style = value ?? "";
        one.classList.toggle("eraser", value === null);
        one.setAttribute("aria-pressed", String(value === pressed));
        one.disabled = place() === "color" && !chosen.size;
        return one;
      }),
    );
    if (typeof focused === "string") looks.querySelector<HTMLElement>(`[data-style="${focused}"]`)?.focus();
  };

  /** Why the ground does not change here, if it does not. */
  const kept = make("small", "", "warning");
  const toClean = button(texts.toCleanMap, window.toClean);
  const drawKept = () => {
    const matters = tab === "everything" || tab === "ground" || tab === "mountains";
    kept.hidden = !matters || map.canPaintGround;
    toClean.hidden = kept.hidden || !!map.clean;
    kept.textContent = map.clean ? texts.politicalKeepsGround : texts.pictureKeepsGround;
  };

  // ---- the trees -----------------------------------------------------------------------

  const trees = make("div", "", "trees");
  const brushes = make("div", "", "brushes two");
  const newSize = () => {
    const size = labelled(texts.brushSize, make("input"));
    const input = size.querySelector("input")!;
    Object.assign(input, { type: "range", min: "1", max: "12", value: String(map.brushSize * 100) });
    input.oninput = () => (map.brushSize = Number(input.value) / 100);
    return size;
  };
  const [size, ofLooks] = [newSize(), newSize()];
  const help = make("small", texts.brushHelp);
  const drawBrushes = () => {
    for (const one of brushes.children) one.setAttribute("aria-pressed", String((one as HTMLElement).dataset.brush === map.brush));
    size.hidden = help.hidden = !map.brush;
    ofLooks.hidden = place() !== "brush" || !!map.brush;
    for (const each of [size, ofLooks]) each.querySelector("input")!.value = String(map.brushSize * 100);
  };
  for (const brush of TREES) {
    const one = button(texts.brushes[brush], () => {
      const to = map.brush === brush ? undefined : brush;
      picked = undefined;
      arm();
      map.setBrush(to);
      draw();
    });
    one.dataset.brush = brush;
    brushes.append(one);
  }
  const automizer = button(`${texts.forester}…`, window.plantForests);
  automizer.title = texts.foresterHelp;
  const undo = button(texts.undoStroke, () => window.run(map.undo()));
  trees.append(make("h3", texts.trees), brushes, size, help, automizer);
  map.onChange = () => {
    undo.disabled = !map.canUndoLook;
    clear.hidden = !map.hasLooks || !OF_LAND.every((name) => placesOf(tab).includes(name));
  };

  // ---- for which maps ------------------------------------------------------------------

  const forMaps = make("h3", texts.lookFor);
  const where = make("div");
  const about = make("small");
  const drawWhere = () => {
    const single = !!own();
    const choose = (to: boolean) => {
      if (to === !!own()) return;
      if (!to) last = own() ?? undefined;
      keep(to ? (last ?? stylesOf(null)) : null);
    };
    const row = choice<boolean>([[false, texts.allMaps], [true, texts.onlyThisMap]], single, choose);
    row.classList.add("two");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", texts.lookFor);
    where.replaceChildren(row);
    const whole = place() === "whole";
    forMaps.hidden = where.hidden = !whole;
    about.textContent = !whole ? texts.paintedStays : single ? texts.onlyThisMapHelp : texts.allMapsHelp;
  };

  const draw = () => {
    for (const one of tabs.children) one.setAttribute("aria-selected", String((one as HTMLElement).dataset.tab === tab));
    const now = own() ?? stylesOf(null);
    drawPlaces();
    drawLands();
    drawLooks(now);
    drawJoined();
    drawSky();
    drawHours();
    drawKept();
    trees.hidden = tab !== "forest";
    undo.hidden = tab === "light";
    drawBrushes();
    drawWhere();
    map.onChange();
  };

  const actions = make("div", "", "actions");
  actions.append(undo, button(texts.shapeDone, window.done, "main"));
  area.replaceChildren(tabs, spots, hint, lands, looks, ofLooks, joined, sky, hours, kept, toClean, clear, trees, forMaps, where, about, actions);
  area.classList.add("environment");
  area.hidden = false;
  draw();
  const forget = [...PARTS, "sky" as const].map((name) => onSetting(name, draw));
  forget.push(onDaylight(draw));

  return {
    refresh: draw,
    pickRoad: (road) => {
      if (place() !== "road") return false;
      give(window.view()?.roads.find(({ id }) => id === road));
      return true;
    },
    pickPin: (pin) => {
      if (place() !== "pin") return false;
      const found = window.view()?.pins.find(({ id }) => id === pin);
      if (found && buildingOf(signOf(found))) give(found);
      return true;
    },
    end: () => {
      opened = undefined;
      letTool?.();
      for (const one of forget) one();
      map.onChange = () => {};
      map.setBrush(undefined);
      area.classList.remove("environment");
      area.hidden = true;
      area.replaceChildren();
    },
  };
}
