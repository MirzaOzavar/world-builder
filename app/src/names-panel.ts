// The panel beside the map that says how the name of a pin is written over it.
import type { Lettering, Pin } from "./backend";
import { button, make } from "./dom";
import type { Held } from "./letters-flat";
import { PARTS } from "./lines";
import { kindOf, RANGES, within, type Kind } from "./lettering";
import { texts } from "./texts";
import { takesStroke, takingBack } from "./undo";

export type NamesPanel = {
  readonly pin: string;
  /** The pin was changed elsewhere, or is gone. */
  refresh: () => void;
  end: () => void;
  /** The pins as the map has to show them: what is being changed here is newer than what was read. */
  shown: (pins: Pin[]) => Pin[];
};

type Actions = {
  /** The pin as it is kept. */
  pin: () => Pin | undefined;
  /** Shows the name another way on the map, before it is kept. */
  show: (pin: Pin) => void;
  hold: (held: Held | undefined) => void;
  keep: (to: Lettering | null) => Promise<void>;
  /** Takes the name off the map. */
  remove: () => void;
  run: (work: Promise<unknown>) => void;
  done: () => void;
};
type Slider = keyof typeof RANGES;

/** Fills `area`. The pin has a name over the map already. */
export function showNamesPanel(area: HTMLElement, { pin, show, hold, keep, remove, run, done }: Actions): NamesPanel {
  const first = pin()!;
  const { id } = first;
  let now = first.lettering!;
  const undos: Lettering[] = [];
  /** One change after the other. */
  let last: Promise<unknown> = Promise.resolve();
  /** How many changes are not kept yet. */
  let waiting = 0;
  const save = (to: Lettering, isBack = false) => {
    waiting++;
    // One that could not be kept is told, and does not stop those after it.
    last = last.catch(() => {}).then(() => (isBack ? takingBack(() => keep(to)) : keep(to))).finally(() => waiting--);
    run(last);
  };
  const look = (to: Lettering) => {
    now = to;
    const kept = pin();
    if (kept) show({ ...kept, lettering: now });
    fill();
  };
  /** Keeps what is shown, if it differs from what was kept. */
  const commit = (before: Lettering) => {
    if (JSON.stringify(before) === JSON.stringify(now)) return;
    undos.push(before);
    fill();
    save(now);
  };
  const change = (part: Partial<Lettering>) => {
    const before = now;
    look({ ...now, ...part });
    commit(before);
  };

  const kinds = make("div", "", "brushes kinds");
  const kindButtons = (Object.entries(texts.lettering.kinds) as [Kind, string][]).map(([kind, text]) => {
    const one = button(text, () => change({ kind }));
    kinds.append(one);
    return { kind, one };
  });
  const sliders = (Object.keys(RANGES) as Slider[]).map((name) => {
    const [min, max, step] = RANGES[name];
    const input = make("input");
    Object.assign(input, { type: "range", min: String(min), max: String(max), step: String(step) });
    input.dataset.part = name;
    const shown = make("output");
    const title = make("div", texts.lettering[name]);
    title.append(shown);
    const label = make("label", "", "valued");
    label.append(title, input);
    /** What was kept before the slider began to move. */
    let before: Lettering | undefined;
    input.oninput = () => {
      before ??= now;
      look({ ...now, [name]: Number(input.value) });
    };
    input.onchange = () => {
      const from = before ?? now;
      before = undefined;
      commit(from);
    };
    return { name, input, shown, label, moves: () => !!before };
  });
  const alone = make("input");
  alone.type = "checkbox";
  alone.onchange = () => change({ alone: alone.checked });
  const check = make("label", "", "check");
  check.append(alone, make("span", texts.lettering.alone));

  const undo = takesStroke(button(texts.undo, () => {
    const to = undos.pop();
    if (!to) return;
    look(to);
    save(to, true);
  }));
  const fill = () => {
    for (const { kind, one } of kindButtons) one.setAttribute("aria-pressed", String(kind === kindOf(now)));
    for (const { name, input, shown } of sliders) {
      const value = within(name, now[name]);
      if (Number(input.value) !== value) input.value = String(value);
      shown.textContent = texts.lettering.shown[name](value);
    }
    alone.checked = now.alone;
    undo.disabled = !undos.length;
  };

  hold({
    pin: id,
    drag: ({ u, v }) => {
      const kept = pin();
      if (kept) change({ dx: Math.round(u * PARTS - kept.x), dy: Math.round(v * PARTS - kept.y) });
    },
  });
  const actions = make("div", "", "actions");
  actions.append(undo, button(texts.lettering.remove, remove), button(texts.shapeDone, done, "main"));
  area.replaceChildren(
    make("strong", first.label),
    make("small", texts.lettering.drag),
    kinds,
    ...sliders.map((s) => s.label),
    check,
    make("small", texts.lettering.aloneText),
    actions,
  );
  area.classList.add("lettering");
  area.hidden = false;
  fill();

  return {
    pin: id,
    shown(pins) {
      if (!waiting && !sliders.some((s) => s.moves())) return pins;
      return pins.map((p) => (p.id === id && p.lettering ? { ...p, lettering: now } : p));
    },
    refresh() {
      const kept = pin();
      if (!kept?.lettering) return done();
      // While something is being changed here, that is newer.
      run(last.then(() => {
        const latest = pin()?.lettering;
        if (!latest || sliders.some((s) => s.input.matches(":active"))) return;
        now = latest;
        fill();
      }));
    },
    end() {
      hold(undefined);
      area.hidden = true;
      area.classList.remove("lettering");
      area.replaceChildren();
    },
  };
}
