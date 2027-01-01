// The list of icons above the map: click pins, then the icon or the size that they
// should get. The size of all pins of the map is set there too.
import type { Pin } from "./backend";
import { button, make } from "./dom";
import { allPercentOf, percentOf, signOf, signTiles, sizeSlider } from "./pins";
import { texts } from "./texts";
import { takesStroke, takingBack } from "./undo";

export type PinIcons = {
  /** The pins that get the next icon. */
  readonly chosen: string[];
  /** A pin was clicked on the map. */
  click: (pin: string) => void;
  end: () => void;
};

export type IconAndSize = Pick<Pin, "icon" | "size">;

type Actions = {
  pinOf: (id: string) => Pin | undefined;
  /** The pins of the map that is shown. */
  all: () => Pin[];
  /** Shows on the map which pins are chosen. */
  mark: (pins: string[]) => void;
  /** Gives each pin its icon and size. */
  change: (looks: Map<string, IconAndSize>) => Promise<void>;
  /** Shows a size on the map while the slider moves. */
  grow: (pins: string[], percent: number) => void;
  /** The size of all pins of the map: what it is, showing another one, and keeping it. */
  sizeOfAll: { now: () => number; show: (percent: number) => void; keep: (percent: number) => Promise<void> };
  run: (work: Promise<unknown>) => void;
  done: () => void;
};

/** Fills `area` with the list. `first` are the pins that are chosen already. */
export function showPinIcons(area: HTMLElement, first: string[], { pinOf, all, mark, change, grow, sizeOfAll, run, done }: Actions): PinIcons {
  let chosen = first.filter(pinOf);
  /** The next click starts anew, so that no pin is changed by surprise. */
  let finished = false;
  /** What takes the last changes back. */
  const undos: (() => Promise<void>)[] = [];
  const help = make("small");
  help.setAttribute("role", "status");
  /** One change after the other, so that each knows what was there before it. */
  let last: Promise<unknown> = Promise.resolve();
  const next = (work: () => Promise<void>) => {
    const now = last.then(work);
    last = now.catch(() => {});
    run(now);
  };
  const undo = takesStroke(button(texts.undo, () =>
    next(async () => {
      const last = undos.pop();
      if (last) await takingBack(last);
      show();
    }),
  ));
  const give = (look: Partial<IconAndSize>) => {
    const ids = chosen;
    next(async () => {
      const pins = ids.map(pinOf).filter((p) => p !== undefined);
      if (!pins.length) return show();
      const before = new Map(pins.map((p) => [p.id, { icon: p.icon, size: p.size }]));
      undos.push(() => change(before));
      await change(new Map(pins.map((p) => [p.id, { icon: p.icon, size: p.size, ...look }])));
      finished = true;
      show();
    });
  };
  const tiles = signTiles("pin-icon", "page", (icon) => give({ icon }));
  const size = sizeSlider(
    (percent) => give({ size: percent }),
    (percent) => grow(chosen, percent),
  );
  const every = sizeSlider(
    (percent) =>
      next(async () => {
        const before = sizeOfAll.now();
        if (percent === before) return;
        undos.push(() => sizeOfAll.keep(before));
        await sizeOfAll.keep(percent);
        show();
      }),
    sizeOfAll.show,
    true,
  );
  const same = button(texts.sameIcon, () => {
    const signs = new Set(chosen.map((id) => signOf(pinOf(id)!)));
    chosen = all().filter((p) => signs.has(signOf(p))).map((p) => p.id);
    finished = false;
    show();
  });
  same.title = texts.sameIconHelp;
  const show = () => {
    // Some may be gone meanwhile.
    chosen = chosen.filter(pinOf);
    const pins = chosen.map((id) => pinOf(id)!);
    const icons = new Set(pins.map((p) => p.icon));
    tiles.choose(icons.size === 1 ? pins[0].icon : undefined);
    size.show(percentOf(pins[0]?.size ?? 100), new Set(pins.map((p) => p.size)).size > 1);
    size.disabled = !pins.length;
    every.show(allPercentOf(sizeOfAll.now()));
    every.disabled = !all().length;
    undo.disabled = !undos.length;
    same.disabled = !pins.length;
    help.textContent = !pins.length
      ? texts.pinIconsNone
      : finished
        ? texts.pinIconsDone
        : pins.length === 1
          ? texts.pinIconsOne(pins[0].label)
          : texts.pinIconsMany(pins.length);
    mark(chosen);
  };
  const actions = make("div", "", "actions");
  actions.append(undo, same, button(texts.shapeDone, done, "main"));
  area.replaceChildren(every.area, help, size.area, tiles.area, actions);
  area.classList.add("icons");
  area.hidden = false;
  show();
  return {
    get chosen() {
      return chosen;
    },
    click(pin) {
      if (finished) chosen = [];
      finished = false;
      chosen = chosen.includes(pin) ? chosen.filter((c) => c !== pin) : [...chosen, pin];
      show();
    },
    end() {
      area.hidden = true;
      area.classList.remove("icons");
      area.replaceChildren();
    },
  };
}
