// The panel that plants forests over a part of the land. The draft on the map follows
// what is chosen, and nothing is kept before it is added.
import { countryAt } from "./automize";
import { backend, type MapView } from "./backend";
import { kindsOf } from "./coast-map";
import { fromFile, type Colors } from "./colors";
import { button, make } from "./dom";
import { middleOf, plantForests, roomOf, type Forests, type Patches } from "./forests";
import { colorButtons, politicalChoice } from "./land-choice";
import { placeOf } from "./lines";
import { signOf } from "./pins";
import type { ReliefMap } from "./relief";
import { choice } from "./strokes";
import { texts } from "./texts";
import { distanceInWords } from "./travel";

type Window = {
  /** The map that is shown, as it is known now. */
  view: () => MapView | undefined;
  /** The political map that lies over it. */
  political: () => string | undefined;
  /** Keeps what was changed on the map, and reads everything again. */
  refresh: () => Promise<void>;
  run: (work: Promise<unknown>) => void;
  /** Puts the panel away. With forests that were made it says so and offers to undo it. */
  done: (made?: { text: string; undo: () => Promise<void> }) => void;
};

export type Forester = {
  /** Pins, roads or the land may have changed. */
  refresh: () => void;
  end: () => void;
};

/** Chosen last, for the next time. The distance is in thousandths of the longer side. */
const last = { percent: 30, patches: "medium" as Patches, distance: 10 };
const FARTHEST = 60;

const percentOf = (share: number) => Math.round(share * 100);

/** A slider with its value beside its name. */
function slider(name: string, most: number, now: number, words: (value: number) => string, change: (to: number) => void) {
  const input = make("input");
  Object.assign(input, { type: "range", min: "0", max: String(most), value: String(now) });
  const shown = make("output", words(now));
  const title = make("div", name);
  title.append(shown);
  input.oninput = () => {
    shown.textContent = words(Number(input.value));
    change(Number(input.value));
  };
  const label = make("label", "", "valued");
  label.append(title, input);
  return label;
}

export function showForester(area: HTMLElement, map: ReliefMap, window: Window): Forester {
  const id = window.view()!.id;
  const chosen = new Set<number>();
  /** The political map that is looked at, and the number of the color of each cell. */
  let painted: { id: string; colors: Colors; countries: Uint8Array } | undefined;
  let seed = 1 + Math.floor(Math.random() * 1e6);
  let now: Forests | undefined;
  let waiting = 0;
  let ended = false;

  const view = () => {
    const shown = window.view();
    return shown?.id === id ? shown : undefined;
  };

  const about = make("span");
  about.setAttribute("role", "status");
  const limit = make("small");
  const add = button(texts.addForests, () => window.run(save()), "main");

  const draw = () => {
    cancelAnimationFrame(waiting);
    waiting = 0;
    const shown = view();
    if (ended || !shown) return;
    const { relief, grows } = map.soil;
    const inside = painted && chosen.size ? painted.countries : undefined;
    now = plantForests({
      relief,
      grows,
      share: last.percent / 100,
      patches: last.patches,
      seed,
      places: shown.pins.flatMap((pin) => {
        const room = roomOf(signOf(pin));
        return room ? [{ at: placeOf(pin), room }] : [];
      }),
      distance: last.distance / 1000,
      within: inside && ((cell) => chosen.has(inside[cell])),
    });
    map.sketch(now.forest);
    const [share, kept, most] = [now.share, now.kept, now.most].map(percentOf);
    about.textContent = texts.forestDraft(share, kept, !!inside);
    limit.textContent = last.percent > most ? texts.forestMost(most) : last.percent < kept ? texts.forestKept(kept) : texts.forestReach(most);
    limit.classList.toggle("warning", last.percent > most || last.percent < kept);
    add.disabled = now.forest.every((cell, i) => cell === relief.forest[i]);
  };
  /** Once for each picture, however fast a slider moves. */
  const soon = () => (waiting ||= requestAnimationFrame(draw));

  const colors = make("div", "", "colors");
  const help = make("small");
  const showColors = () => {
    colors.hidden = !painted;
    colors.replaceChildren(...(painted ? colorButtons(painted.colors.palette, new Set(painted.countries), chosen, soon) : []));
    const none = !view()?.political.length || (painted && !colors.children.length);
    help.textContent = none ? texts.noForestColors : painted ? texts.forestColorsHelp : texts.forestWholeHelp;
  };
  const openPolitical = async (wanted: string | undefined) => {
    const file = view()?.political.find((p) => p.id === wanted)?.colors;
    const found = file ? await fromFile(await backend.mapFile(file)) : undefined;
    const kinds = found && (map.clean?.kinds ?? (await kindsOf(view()!)));
    if (ended || political.value !== (wanted ?? "")) return;
    const { relief } = map.soil;
    painted = found && kinds && { id: wanted!, colors: found, countries: relief.forest.map((_, cell) => countryAt(found, kinds, middleOf(relief, cell))) };
    chosen.clear();
    showColors();
    draw();
  };
  const political = politicalChoice(view(), (to) => window.run(openPolitical(to)));

  const around = (value: number) => {
    const size = view()?.size;
    if (!size) return texts.forestDistance(value / 10);
    return distanceInWords((value / 1_000_000) * Math.max(...size));
  };

  const save = async () => {
    if (!now) return;
    const { forest, share } = now;
    const inside = chosen.size > 0;
    const takeBack = map.forest(forest);
    await window.refresh();
    const undo = async () => {
      takeBack();
      await window.refresh();
    };
    window.done({ text: texts.forestsMade(percentOf(share), inside), undo });
  };

  const actions = make("div", "", "actions");
  const another = button(texts.anotherForest, () => {
    seed++;
    draw();
  });
  another.title = texts.anotherForestHelp;
  actions.append(button(texts.cancel, () => window.done()), add);
  area.replaceChildren(
    slider(texts.forestShare, 100, last.percent, (n) => `${n}%`, (to) => {
      last.percent = to;
      soon();
    }),
    limit,
    make("h3", texts.forestSize),
    choice(Object.entries(texts.forestSizes) as [Patches, string][], last.patches, (to) => {
      last.patches = to;
      draw();
    }),
    slider(texts.forestRoom, FARTHEST, last.distance, around, (to) => {
      last.distance = to;
      soon();
    }),
    make("small", texts.forestRoomHelp(!!view()?.size)),
    make("h3", texts.automizeWhere),
    political,
    colors,
    help,
    about,
    another,
    make("small", texts.forestSlow, "warning"),
    actions,
  );
  area.classList.add("automizer");
  area.hidden = false;
  showColors();
  draw();
  const over = window.political();
  if (over) {
    political.value = over;
    window.run(openPolitical(over));
  }

  return {
    refresh: draw,
    end: () => {
      ended = true;
      cancelAnimationFrame(waiting);
      area.classList.remove("automizer");
      area.hidden = true;
      area.replaceChildren();
      map.sketch(undefined);
    },
  };
}
