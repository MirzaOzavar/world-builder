// The tools that correct a clean map in 2D.
import { FRESH, LAND, SEA, type Kind } from "./coast";
import type { Coast } from "./coast-map";
import { button, labelled, make } from "./dom";
import { brushSize, choice, paintOn, type Surface } from "./strokes";
import { texts } from "./texts";

/** Fills `area` with the tools. Gives back what puts everything away again. */
export function showCorrecting(
  area: HTMLElement,
  map: Surface,
  coast: Coast,
  run: (work: Promise<unknown>) => void,
  done: () => void,
): () => void {
  let kind: Kind = LAND;
  let whole = false;
  let radius = 0.015;
  const sized = labelled(texts.brushSize, brushSize(radius, (to) => (radius = to)));
  const help = make("small", texts.paintHelp);
  const kinds = choice<Kind>([[LAND, texts.land], [SEA, texts.sea], [FRESH, texts.fresh]], kind, (to) => (kind = to));
  kinds.classList.add("kinds");
  const ways = choice([[false, texts.paint], [true, texts.wholeArea]], whole, (to) => {
    whole = sized.hidden = to;
    help.textContent = to ? texts.wholeAreaHelp : texts.paintHelp;
  });
  ways.classList.add("two");
  const undo = button(texts.undoStroke, () => run(coast.undo()));
  const actions = make("div", "", "actions");
  actions.append(undo, button(texts.shapeDone, done, "main"));
  const found = make("small", texts.noWater, "warning");
  coast.onChange = () => {
    undo.disabled = !coast.canUndo;
    found.hidden = coast.hasWater;
  };
  area.replaceChildren(found, kinds, ways, sized, help, actions);
  area.hidden = false;
  coast.onChange();

  const tool = {
    radius: () => (whole ? undefined : radius),
    stroke: (from, to) => coast.stroke(from, to, radius, kind),
    end: () => coast.endStroke(),
    click: (at) => coast.fill(at, kind),
  } satisfies Parameters<typeof paintOn>[1];
  const end = paintOn(map, tool, run);
  return () => {
    end();
    coast.onChange = () => {};
    area.hidden = true;
    area.replaceChildren();
  };
}
