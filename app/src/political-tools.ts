// The tools that paint a political map, in 2D and in 3D.
import { fromHex, toHex } from "./colors";
import { button, labelled, make } from "./dom";
import type { Political } from "./political";
import { brushSize, choice, paintOn, type Surface } from "./strokes";
import { texts } from "./texts";
import { takesStroke } from "./undo";

type Way = keyof typeof texts.paintWays;

/** Chosen last, for the next time. */
let chosen = "#b5483a";
let radius = 0.004;

export type Actions = {
  run: (work: Promise<unknown>) => void;
  done: () => void;
  /** Shows whether players may see it, and changes that. */
  eye: HTMLElement;
  rename: () => void;
  remove: () => void;
};

/** Fills `area` with the tools. Gives back what puts everything away again. */
export function showPainting(area: HTMLElement, map: Surface, political: Political, actions: Actions): () => void {
  const { run } = actions;
  /** Nothing takes color away. */
  let color: string | undefined = chosen;
  let way: Way = "brush";
  const colors = make("div", "", "colors");
  const press = () => {
    for (const one of colors.children) one.setAttribute("aria-pressed", String((one as HTMLElement).dataset.color === (color ?? "")));
  };
  const choose = (to: string | undefined) => {
    color = to;
    chosen = to ?? chosen;
    press();
  };
  const swatch = (hex: string, name: string) => {
    const one = button("", () => choose(hex));
    one.dataset.color = hex;
    one.style.setProperty("--swatch", hex);
    one.title = name;
    one.setAttribute("aria-label", name);
    return one;
  };
  const eraser = button(texts.noColor, () => choose(undefined), "eraser");
  eraser.dataset.color = "";
  const ready = Object.entries(texts.realmColors);
  const others = new Set([...political.palette.map(toHex), chosen].filter((hex) => !(hex in texts.realmColors)));
  colors.append(...ready.map(([hex, name]) => swatch(hex, name)), ...[...others].map((hex) => swatch(hex, hex)), eraser);
  const own = make("input");
  own.type = "color";
  own.value = chosen;
  own.onchange = () => {
    const known = [...colors.children].some((one) => (one as HTMLElement).dataset.color === own.value);
    if (!known) eraser.before(swatch(own.value, own.value));
    choose(own.value);
  };
  const more = labelled(texts.ownColor, own);
  more.classList.add("own");

  const sized = labelled(texts.brushSize, brushSize(radius, (to) => (radius = to)));
  const help = make("small", texts.paintWays.brush[1]);
  const names = Object.entries(texts.paintWays).map(([key, [name]]) => [key as Way, name] as [Way, string]);
  const ways = choice(names, way, (to) => {
    way = to;
    sized.hidden = to !== "brush";
    help.textContent = texts.paintWays[to][1];
  });
  ways.classList.add("ways");
  const undo = takesStroke(button(texts.undoStroke, () => run(political.undo())));
  political.onChange = () => (undo.disabled = !political.canUndo);
  political.onChange();
  const line = (...parts: HTMLElement[]) => {
    const element = make("div", "", "actions");
    element.append(...parts);
    return element;
  };
  area.replaceChildren(
    colors,
    more,
    ways,
    sized,
    help,
    line(undo, button(texts.shapeDone, actions.done, "main")),
    line(actions.eye, button(texts.rename, actions.rename), button(texts.delete, actions.remove)),
  );
  area.hidden = false;
  press();

  const now = () => (color === undefined ? undefined : fromHex(color));
  const tool = {
    radius: () => (way === "brush" ? radius : undefined),
    stroke: (from, to) => political.stroke(from, to, radius, now()),
    end: () => political.endStroke(),
    click: (at) => (way === "area" ? political.fill(at, now()) : political.fillAsInPicture(at, now())),
  } satisfies Parameters<typeof paintOn>[1];
  const end = paintOn(map, tool, run);
  return () => {
    end();
    political.onChange = () => {};
    area.hidden = true;
    area.replaceChildren();
  };
}
