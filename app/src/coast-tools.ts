// The tools that correct a clean map in 2D.
import type { MapView } from "./backend";
import type { Coast } from "./coast-map";
import { button, make } from "./dom";
import { choice, paintOn, type Surface } from "./strokes";
import { texts } from "./texts";
import { inTheWater, KINDS, reachSliders, usualReach, WATER_TOOLS, waterTool, type WaterTool } from "./water-tools";

/** Fills `area` with the tools. Gives back what puts everything away again. */
export function showCorrecting(
  area: HTMLElement,
  map: Surface,
  coast: Coast,
  view: () => MapView | undefined,
  run: (work: Promise<unknown>) => void,
  done: () => void,
): () => void {
  let kind: WaterTool = "land";
  let whole = false;
  const reach = usualReach();
  const { sliders, show } = reachSliders(reach);
  const help = make("small");
  const wet = make("small", "", "warning");
  const ways = choice([[false, texts.paint], [true, texts.wholeArea]], whole, (to) => {
    whole = to;
    fit();
  });
  ways.classList.add("two");
  /** A river is always drawn as a line. */
  const isWhole = () => whole && kind !== "river";
  const fit = () => {
    ways.hidden = kind === "river";
    show(isWhole() ? undefined : kind);
    help.textContent = isWhole() ? texts.wholeAreaHelp : `${texts.waterTools[kind][1]} ${texts.paintHelp}`;
  };
  const kinds = choice<WaterTool>(WATER_TOOLS.map((tool) => [tool, texts.waterTools[tool][0]]), kind, (to) => {
    kind = to;
    fit();
  });
  kinds.classList.add("kinds");
  const undo = button(texts.undoStroke, () => {
    wet.textContent = "";
    run(coast.undo());
  });
  const actions = make("div", "", "actions");
  actions.append(undo, button(texts.shapeDone, done, "main"));
  const found = make("small", texts.noWater, "warning");
  coast.onChange = () => {
    undo.disabled = !coast.canUndo;
    found.hidden = coast.hasWater;
  };
  area.replaceChildren(found, kinds, ways, ...sliders, help, wet, actions);
  area.hidden = false;
  fit();
  coast.onChange();

  const tell = (before: Uint8Array<ArrayBuffer>) => {
    const now = view();
    wet.textContent = now ? inTheWater(now, before, coast.kinds, kind) : "";
  };
  const brush = waterTool(coast, () => kind, reach, tell);
  const end = paintOn(
    map,
    {
      ...brush,
      radius: () => (isWhole() ? undefined : brush.radius()),
      click: async (at) => {
        const before = coast.kinds.kinds;
        await coast.fill(at, KINDS[kind]);
        if (coast.kinds.kinds !== before) tell(before);
      },
    },
    run,
  );
  return () => {
    end();
    coast.onChange = () => {};
    area.hidden = true;
    area.replaceChildren();
  };
}
