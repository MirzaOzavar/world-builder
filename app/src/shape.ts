// The tools that correct the heights of a map in 3D.
import { button, labelled, make } from "./dom";
import type { Brush, ReliefMap } from "./relief";
import { letMove, mayMove } from "./screens";
import { texts } from "./texts";

/** Fills `area` with the tools for this map. The first brush is ready at once. */
export function showShaping(area: HTMLElement, map: ReliefMap, run: (work: Promise<unknown>) => void, done: () => void) {
  const brushes = make("div", "", "brushes");
  const choose = (brush: Brush) => {
    map.setBrush(brush);
    for (const b of brushes.children) b.setAttribute("aria-pressed", String((b as HTMLElement).dataset.brush === brush));
  };
  for (const [brush, text] of Object.entries(texts.brushes) as [Brush, string][]) {
    const one = button(text, () => choose(brush));
    one.dataset.brush = brush;
    brushes.append(one);
  }
  const slider = (min: number, max: number, now: number, change: (value: number) => void) => {
    const input = make("input");
    input.type = "range";
    [input.min, input.max, input.value] = [String(min), String(max), String(now)];
    input.oninput = () => change(Number(input.value));
    return input;
  };
  const size = slider(1, 12, map.brushSize * 100, (value) => (map.brushSize = value / 100));
  const strength = slider(0, 150, map.strength, (value) => (map.strength = value));
  const undo = button(texts.undoStroke, () => map.undo());
  const again = button(texts.estimateAgain, () => run(map.estimateAgain()));
  map.onChange = () => {
    undo.disabled = !map.canUndo;
    strength.value = String(map.strength);
  };
  const moves = make("input");
  moves.type = "checkbox";
  moves.checked = mayMove();
  moves.onchange = () => {
    letMove(moves.checked);
    map.redraw();
  };
  const movement = make("label", "", "check");
  movement.append(moves, texts.waterMoves);
  const actions = make("div", "", "actions");
  actions.append(undo, again, button(texts.shapeDone, done, "main"));
  area.replaceChildren(
    brushes,
    labelled(texts.brushSize, size),
    labelled(texts.strength, strength),
    movement,
    make("small", texts.brushHelp),
    actions,
  );
  area.hidden = false;
  map.onChange();
  choose("raise");
}

export function endShaping(area: HTMLElement, map: ReliefMap | undefined) {
  area.hidden = true;
  area.replaceChildren();
  if (!map) return;
  map.onChange = () => {};
  map.setBrush(undefined);
}
