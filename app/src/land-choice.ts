// Chooses a part of a map by the colors of a political map.
import type { MapView } from "./backend";
import { toHex, type Color } from "./colors";
import { button, make } from "./dom";
import { texts } from "./texts";

/** The political maps of a map, and first of all none of them. */
export function politicalChoice(view: MapView | undefined, choose: (id: string | undefined) => void) {
  const select = make("select");
  select.setAttribute("aria-label", texts.automizeWhere);
  select.append(new Option(texts.wholeLand, ""), ...(view?.political ?? []).map((p) => new Option(p.name, p.id)));
  select.onchange = () => choose(select.value || undefined);
  return select;
}

/** Buttons for the colors that are `used`, by their numbers. A click adds one to those
 * that are `chosen`, or takes it away. */
export function colorButtons(palette: Color[], used: Set<number>, chosen: Set<number>, changed: () => void) {
  return palette.flatMap((color, i) => {
    if (!used.has(i + 1)) return [];
    const hex = toHex(color);
    const one = button("", () => {
      if (!chosen.delete(i + 1)) chosen.add(i + 1);
      one.setAttribute("aria-pressed", String(chosen.has(i + 1)));
      changed();
    });
    one.dataset.color = hex;
    one.style.setProperty("--swatch", hex);
    one.title = (texts.realmColors as Record<string, string>)[hex] ?? hex;
    one.setAttribute("aria-label", one.title);
    one.setAttribute("aria-pressed", String(chosen.has(i + 1)));
    return [one];
  });
}
