// The tools that correct the heights of a map in 3D, and make water on its clean map.
import type { MapView } from "./backend";
import { button, labelled, make } from "./dom";
import { FINEST } from "./heights";
import type { Brush, ReliefMap } from "./relief";
import { setSetting, setting } from "./settings";
import { brushSize, paintOn } from "./strokes";
import { texts } from "./texts";
import { takesStroke } from "./undo";
import { inTheWater, reachSliders, usualReach, WATER_TOOLS, waterTool, type WaterTool } from "./water-tools";

type Window = {
  run: (work: Promise<unknown>) => void;
  /** The map that is shown, as it is known now. */
  view: () => MapView | undefined;
  /** Shows the clean map, on which water can be made, and then these tools again. */
  toClean: () => void;
  done: () => void;
};

/** Forests are planted in the panel "Environment". */
const HEIGHTS: Brush[] = ["raise", "lower", "smooth"];

/** Ends what the pointer does with the water tool that is chosen. */
let endWater: (() => void) | undefined;

/** Fills `area` with the tools for this map. The first brush is ready at once. */
export function showShaping(area: HTMLElement, map: ReliefMap, { run, view, toClean, done }: Window) {
  const { clean } = map;
  const [brushes, waters] = [make("div", "", "brushes"), make("div", "", "brushes four")];
  const reach = usualReach();
  const { sliders, show } = reachSliders(reach);
  const [help, wet] = [make("small"), make("small", "", "warning")];
  const press = (chosen: string) => {
    for (const b of [...brushes.children, ...waters.children]) b.setAttribute("aria-pressed", String((b as HTMLElement).dataset.brush === chosen));
    wet.textContent = "";
  };
  const letGo = () => {
    endWater?.();
    endWater = undefined;
  };
  const choose = (brush: Brush) => {
    letGo();
    map.setBrush(brush);
    press(brush);
    show(undefined);
    size.hidden = false;
    help.textContent = texts.brushHelp;
  };
  const chooseWater = (tool: WaterTool) => {
    if (!clean) return;
    letGo();
    map.setBrush(undefined);
    press(tool);
    show(tool);
    size.hidden = true;
    help.textContent = `${texts.waterTools[tool][1]} ${texts.brushHelp}`;
    const brush = waterTool(clean, () => tool, reach, (before) => {
      map.flood(before, tool === "lake");
      const now = view();
      wet.textContent = now ? inTheWater(now, before, clean.kinds, tool) : "";
    });
    endWater = paintOn(map, { ...brush, click: async () => {} }, run);
  };
  const add = <T extends string>(row: HTMLElement, name: T, text: string, onclick: (name: T) => void) => {
    const one = button(text, () => onclick(name));
    one.dataset.brush = name;
    row.append(one);
    return one;
  };
  for (const brush of HEIGHTS) add(brushes, brush, texts.brushes[brush], choose);
  for (const tool of WATER_TOOLS) add(waters, tool, texts.waterTools[tool][0], chooseWater).disabled = !clean;
  const needsClean = make("small", texts.waterNeedsClean);
  const slider = (min: number, max: number, now: number, change: (value: number) => void) => {
    const input = make("input");
    input.type = "range";
    [input.min, input.max, input.value] = [String(min), String(max), String(now)];
    input.oninput = () => change(Number(input.value));
    return input;
  };
  const size = labelled(texts.brushSize, brushSize(map.brushSize, (to) => (map.brushSize = to), FINEST));
  const strength = slider(0, 150, map.strength, (value) => (map.strength = value));
  const undo = takesStroke(button(texts.undoStroke, () => {
    wet.textContent = "";
    run(map.undo());
  }));
  const again = button(texts.estimateAgain, () => {
    again.disabled = true;
    wet.textContent = texts.estimating;
    const ended = () => {
      again.disabled = false;
      wet.textContent = "";
    };
    run(map.estimateAgain().finally(ended));
  });
  map.onChange = () => {
    undo.disabled = !map.canUndo;
    strength.value = String(map.strength);
  };
  const moves = make("input");
  moves.type = "checkbox";
  moves.checked = setting("moves") === "on";
  moves.onchange = () => setSetting("moves", moves.checked ? "on" : "off");
  const movement = make("label", "", "check");
  movement.append(moves, texts.waterMoves);
  const actions = make("div", "", "actions");
  actions.append(undo, again, button(texts.shapeDone, done, "main"));
  area.replaceChildren(
    brushes,
    make("h3", texts.waterAndLand),
    waters,
    ...(clean ? [] : [needsClean, button(texts.toCleanMap, toClean)]),
    size,
    ...sliders,
    labelled(texts.strength, strength),
    movement,
    help,
    wet,
    actions,
  );
  area.hidden = false;
  map.onChange();
  choose("raise");
}

export function endShaping(area: HTMLElement, map: ReliefMap | undefined) {
  area.hidden = true;
  area.replaceChildren();
  endWater?.();
  endWater = undefined;
  if (!map) return;
  map.onChange = () => {};
  map.setBrush(undefined);
}
