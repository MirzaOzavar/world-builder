// The list of icons above the map: click pins, then the icon that they should get.
import type { Pin } from "./backend";
import { button, make } from "./dom";
import { signTiles } from "./pins";
import { texts } from "./texts";

export type PinIcons = {
  /** The pins that get the next icon. */
  readonly chosen: string[];
  /** A pin was clicked on the map. */
  click: (pin: string) => void;
  end: () => void;
};

type Actions = {
  pinOf: (id: string) => Pin | undefined;
  /** Shows on the map which pins are chosen. */
  mark: (pins: string[]) => void;
  /** Gives each pin its icon. */
  change: (icons: Map<string, string>) => Promise<void>;
  run: (work: Promise<unknown>) => void;
  done: () => void;
};

/** Fills `area` with the list. `first` are the pins that are chosen already. */
export function showPinIcons(area: HTMLElement, first: string[], { pinOf, mark, change, run, done }: Actions): PinIcons {
  let chosen = first.filter(pinOf);
  /** The next click starts anew, so that no pin is changed by surprise. */
  let finished = false;
  const undos: Map<string, string>[] = [];
  const help = make("small");
  help.setAttribute("role", "status");
  const undo = button(texts.undo, () => {
    const last = undos.pop();
    if (last) run(change(last).then(show));
  });
  const give = async (icon: string) => {
    const pins = chosen.map(pinOf).filter((p) => p !== undefined);
    if (!pins.length) return show();
    undos.push(new Map(pins.map((p) => [p.id, p.icon])));
    await change(new Map(pins.map((p) => [p.id, icon])));
    finished = true;
    show();
  };
  const tiles = signTiles("pin-icon", "page", (icon) => run(give(icon)));
  const show = () => {
    // Some may be gone meanwhile.
    chosen = chosen.filter(pinOf);
    const pins = chosen.map((id) => pinOf(id)!);
    const icons = new Set(pins.map((p) => p.icon));
    tiles.choose(icons.size === 1 ? pins[0].icon : undefined);
    undo.disabled = !undos.length;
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
  actions.append(undo, button(texts.shapeDone, done, "main"));
  area.replaceChildren(help, tiles.area, actions);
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
