// The panel that chooses how a map looks in 3D, for all maps or only for this one, and
// that plants forests on it.
import type { MapView } from "./backend";
import { button, labelled, make } from "./dom";
import type { Brush, ReliefMap } from "./relief";
import { onSetting, valuesOf } from "./settings";
import { choice } from "./strokes";
import { PARTS, SETS, setIn, SET_NAMES, stylesOf, wearEverywhere, type Part, type Styles } from "./styles";
import pictures from "./styles.webp";
import { texts } from "./texts";

type Window = {
  /** The map that is shown, as it is known now. */
  view: () => MapView | undefined;
  /** Keeps the look that this map has of its own. Nothing gives it that of all maps. */
  keep: (styles: Styles | null) => Promise<void>;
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
  end: () => void;
};

type Tab = "everything" | Part;
const TABS: Tab[] = ["everything", ...PARTS];
/** The one that was open last. */
let tab: Tab = "everything";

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

  // ---- the looks -----------------------------------------------------------------------

  const tabs = make("div", "", "tabs");
  tabs.setAttribute("role", "tablist");
  for (const name of TABS) {
    const one = button(name === "everything" ? texts.everything : texts.settings[name].name, () => {
      tab = name;
      letGo();
      draw();
    });
    one.dataset.tab = name;
    one.setAttribute("role", "tab");
    tabs.append(one);
  }

  const looks = make("div", "", "looks");
  const drawLooks = (now: Styles) => {
    const chosen = tab === "everything" ? setIn(now) : now[tab];
    const names: Record<string, string> = tab === "everything" ? texts.styleSets : texts.settings[tab].values;
    const values: readonly string[] = tab === "everything" ? SET_NAMES : valuesOf(tab);
    const focused = looks.contains(document.activeElement) && (document.activeElement as HTMLElement).dataset.style;
    looks.replaceChildren(
      ...values.map((value, column) => {
        const picture = make("i");
        picture.style.backgroundImage = `url("${pictures}")`;
        picture.style.backgroundSize = `${COLUMNS * 100}% ${ROWS * 100}%`;
        picture.style.backgroundPosition = `${(column / (COLUMNS - 1)) * 100}% ${(TABS.indexOf(tab) / (ROWS - 1)) * 100}%`;
        const one = button("", () => wear(tab === "everything" ? SETS[value as keyof typeof SETS] : { [tab]: value }));
        one.append(picture, make("span", names[value]));
        one.dataset.style = value;
        one.setAttribute("aria-pressed", String(value === chosen));
        return one;
      }),
    );
    if (focused) looks.querySelector<HTMLElement>(`[data-style="${focused}"]`)?.focus();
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
  const size = labelled(texts.brushSize, make("input"));
  const input = size.querySelector("input")!;
  Object.assign(input, { type: "range", min: "1", max: "12", value: String(map.brushSize * 100) });
  input.oninput = () => (map.brushSize = Number(input.value) / 100);
  const help = make("small", texts.brushHelp);
  const drawBrushes = () => {
    for (const one of brushes.children) one.setAttribute("aria-pressed", String((one as HTMLElement).dataset.brush === map.brush));
    size.hidden = help.hidden = !map.brush;
  };
  const letGo = () => {
    map.setBrush(undefined);
    drawBrushes();
  };
  for (const brush of TREES) {
    const one = button(texts.brushes[brush], () => {
      map.setBrush(map.brush === brush ? undefined : brush);
      drawBrushes();
    });
    one.dataset.brush = brush;
    brushes.append(one);
  }
  const automizer = button(`${texts.forester}…`, window.plantForests);
  automizer.title = texts.foresterHelp;
  const undo = button(texts.undoStroke, () => window.run(map.undo()));
  trees.append(make("h3", texts.trees), brushes, size, help, automizer);
  map.onChange = () => (undo.disabled = !map.canUndoForest);

  // ---- for which maps ------------------------------------------------------------------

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
    about.textContent = single ? texts.onlyThisMapHelp : texts.allMapsHelp;
  };

  const draw = () => {
    for (const one of tabs.children) one.setAttribute("aria-selected", String((one as HTMLElement).dataset.tab === tab));
    const now = own() ?? stylesOf(null);
    drawLooks(now);
    drawKept();
    trees.hidden = undo.hidden = tab !== "forest";
    drawWhere();
  };

  const actions = make("div", "", "actions");
  actions.append(undo, button(texts.shapeDone, window.done, "main"));
  area.replaceChildren(tabs, looks, kept, toClean, trees, make("h3", texts.lookFor), where, about, actions);
  area.classList.add("environment");
  area.hidden = false;
  map.onChange();
  drawBrushes();
  draw();
  const forget = PARTS.map((part) => onSetting(part, draw));

  return {
    refresh: draw,
    end: () => {
      for (const one of forget) one();
      map.onChange = () => {};
      map.setBrush(undefined);
      area.classList.remove("environment");
      area.hidden = true;
      area.replaceChildren();
    },
  };
}
