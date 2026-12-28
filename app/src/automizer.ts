// The panel that makes a whole network of roads: which places, on which land, how many
// roads, and then a draft that can be changed before it is added.
import { backend, type MapView, type Pin, type Road } from "./backend";
import { countryAt, findNet, type Much, type Net } from "./automize";
import type { Kinds } from "./coast";
import { kindsOf } from "./coast-map";
import { fromFile, toHex, type Colors } from "./colors";
import { button, make, withIcon } from "./dom";
import { groundOf } from "./ground";
import { pathOf, placeOf } from "./lines";
import { isSign } from "./look";
import { signOf } from "./pins";
import { choice } from "./strokes";
import { texts } from "./texts";

type Window = {
  /** The map that is shown, as it is known now. */
  view: () => MapView | undefined;
  /** The political map that lies over it. */
  political: () => string | undefined;
  /** Shows on the map which pins are chosen. */
  mark: (...pins: string[]) => void;
  /** Shows which road is meant. */
  markRoad: (road: string | undefined) => void;
  /** Draws the roads of the map again, as `shown` gives them. */
  pave: () => void;
  /** Keeps what was changed on the map, and reads everything again. */
  refresh: () => Promise<void>;
  run: (work: Promise<unknown>) => void;
  /** Puts the panel away. With roads that were made it says so and offers to undo it. */
  done: (made?: { text: string; undo: () => Promise<void> }) => void;
};

export type Automizer = {
  /** A pin was clicked on the map. While the panel is open, that is always meant for it. */
  pick: (pin: string) => true;
  /** The same for a road. */
  toggle: (road: string) => true;
  /** The roads as they would be with the draft. */
  shown: (roads: Road[]) => Road[];
  end: () => void;
};

/** A road of the draft. `was` is an earlier one between the same places. */
type Draft = { id: string; from: string; to: string; points: Road["points"]; was?: string; taken: boolean };
type Drafted = { drafts: Draft[]; replaced: string[]; groups: string[][] };

/** Pins whose icon says nothing about what they are. */
const OTHER = "other";
type Kind = keyof typeof texts.signs | typeof OTHER;
const kindOf = (pin: Pin): Kind => {
  const sign = signOf(pin);
  return sign && sign in texts.signs ? (sign as Kind) : OTHER;
};

/** Chosen last, for the next time. */
const last = { kinds: new Set<Kind>(), much: "normal" as Much };

const tick = (checked: boolean, change: (to: boolean) => void, ...content: (Node | string)[]) => {
  const input = make("input");
  input.type = "checkbox";
  input.checked = checked;
  input.onchange = () => change(input.checked);
  const label = make("label", "", "check");
  label.append(input, ...content);
  return { input, label };
};

const line = (...parts: HTMLElement[]) => {
  const element = make("div", "", "actions");
  element.append(...parts);
  return element;
};

export function showAutomizer(area: HTMLElement, window: Window): Automizer {
  const map = window.view()!.id;
  /** Pins that were clicked: added to the chosen kinds, or taken away. */
  const single = new Map<string, boolean>();
  /** The numbers of the colors in the political map that is looked at. */
  const chosenColors = new Set<number>();
  let painted: { id: string; colors: Colors; countries: Map<string, number> } | undefined;
  let kinds: Kinds | undefined;
  let much = last.much;
  let redraw = false;
  let mineToo = false;
  let crosses = false;
  let search: { stop: () => void } | undefined;
  let draft: Drafted | undefined;
  let ended = false;

  const view = () => {
    const now = window.view();
    return now?.id === map ? now : undefined;
  };
  const pins = () => view()?.pins ?? [];
  const label = (id: string) => pins().find((p) => p.id === id)?.label ?? "";
  const country = (pin: Pin) => {
    if (!painted || !kinds) return 0;
    const known = painted.countries.get(pin.id);
    if (known !== undefined) return known;
    const now = countryAt(painted.colors, kinds, placeOf(pin));
    painted.countries.set(pin.id, now);
    return now;
  };
  const onLand = (pin: Pin) => !chosenColors.size || chosenColors.has(country(pin));
  const chosen = () => pins().filter((p) => single.get(p.id) ?? (last.kinds.has(kindOf(p)) && onLand(p)));

  // ---- what to join ----------------------------------------------------------------------

  const kindList = make("div", "", "kinds-of-pins");
  const count = make("small");
  count.setAttribute("role", "status");
  const go = button(texts.automize, () => window.run(automize()), "main");
  const showChosen = () => {
    const now = chosen();
    count.textContent = now.length < 2 ? texts.automizeNeedsTwo(now.length) : texts.automizePlaces(now.length);
    go.disabled = now.length < 2;
    window.mark(...now.map((p) => p.id));
  };
  const showKinds = () => {
    const numbers = new Map<Kind, number>();
    for (const pin of pins()) if (onLand(pin)) numbers.set(kindOf(pin), (numbers.get(kindOf(pin)) ?? 0) + 1);
    const order = [...Object.keys(texts.signs), OTHER] as Kind[];
    // One that is chosen stays in sight, also where the chosen land has none.
    kindList.replaceChildren(
      ...order.filter((k) => numbers.has(k) || (last.kinds.has(k) && pins().some((p) => kindOf(p) === k))).map((kind) => {
        const change = (to: boolean) => {
          if (to) last.kinds.add(kind);
          else last.kinds.delete(kind);
          // What was clicked before belongs to the choice that was there before.
          for (const p of pins()) if (kindOf(p) === kind) single.delete(p.id);
          showChosen();
        };
        const text = make("span");
        withIcon(text, isSign(kind) ? kind : "page", kind === OTHER ? texts.otherPins : texts.signs[kind]);
        return tick(last.kinds.has(kind), change, text, make("small", String(numbers.get(kind) ?? 0))).label;
      }),
    );
    showChosen();
  };

  // ---- on which land ---------------------------------------------------------------------

  const political = make("select");
  const colors = make("div", "", "colors");
  const border = tick(crosses, (to) => {
    crosses = to;
    showColors();
  }, texts.crossBorders);
  const whole = make("small", texts.wholeLandHelp);
  const showColors = () => {
    colors.hidden = border.label.hidden = !painted;
    whole.textContent = !political.options.length || political.options.length === 1 ? texts.noColorsHelp : painted ? (crosses ? texts.colorsJoinedHelp : texts.colorsHelp) : texts.wholeLandHelp;
    if (!painted) return colors.replaceChildren();
    const used = new Set(pins().map(country));
    colors.replaceChildren(
      ...painted.colors.palette.flatMap((color, i) => {
        if (!used.has(i + 1)) return [];
        const hex = toHex(color);
        const one = button("", () => {
          if (!chosenColors.delete(i + 1)) chosenColors.add(i + 1);
          one.setAttribute("aria-pressed", String(chosenColors.has(i + 1)));
          showKinds();
        });
        one.dataset.color = hex;
        one.style.setProperty("--swatch", hex);
        one.title = (texts.realmColors as Record<string, string>)[hex] ?? hex;
        one.setAttribute("aria-label", one.title);
        one.setAttribute("aria-pressed", String(chosenColors.has(i + 1)));
        return [one];
      }),
    );
    if (!colors.children.length) whole.textContent = texts.noColorsHelp;
  };
  const openPolitical = async (id: string | undefined) => {
    const found = view()?.political.find((p) => p.id === id);
    const now = found?.colors ? await fromFile(await backend.mapFile(found.colors)) : undefined;
    if (now) kinds ??= await kindsOf(view()!);
    if (ended || political.value !== (id ?? "")) return;
    chosenColors.clear();
    painted = now && { id: id!, colors: now, countries: new Map() };
    showColors();
    showKinds();
  };
  political.setAttribute("aria-label", texts.automizeWhere);
  political.append(new Option(texts.wholeLand, ""), ...(view()?.political ?? []).map((p) => new Option(p.name, p.id)));
  political.onchange = () => window.run(openPolitical(political.value || undefined));

  // ---- how ---------------------------------------------------------------------------------

  const amounts = choice(Object.entries(texts.howManyRoads) as [Much, string][], much, (to) => (much = last.much = to));
  const mine = tick(mineToo, (to) => (mineToo = to), texts.redrawMine);
  mine.label.hidden = true;
  const redrawHelp = make("small", texts.keepRoadsHelp);
  const there = choice([[false, texts.keepRoads], [true, texts.redrawRoads]], redraw, (to) => {
    redraw = to;
    mine.label.hidden = !to;
    redrawHelp.textContent = to ? texts.redrawRoadsHelp : texts.keepRoadsHelp;
  });
  there.classList.add("two");

  const choosing = [
    make("h3", texts.automizeWhat),
    kindList,
    count,
    make("h3", texts.automizeWhere),
    political,
    colors,
    whole,
    border.label,
    make("h3", texts.automizeMuch),
    amounts,
    make("h3", texts.automizeThere),
    there,
    redrawHelp,
    mine.label,
    line(button(texts.cancel, () => window.done()), go),
  ];

  // ---- finding them ------------------------------------------------------------------------

  const automize = async () => {
    const bar = make("progress");
    area.replaceChildren(make("span", texts.automizing), bar, line(button(texts.cancel, () => stop())));
    let given = false;
    const stop = () => {
      given = true;
      search?.stop();
      search = undefined;
      showChoosing();
    };
    try {
      const wanted = chosen().map((p) => p.id);
      // What was painted or corrected a moment ago counts too.
      await window.refresh();
      const now = view();
      if (given || ended || !now) return;
      if (painted) {
        const file = now.political.find((p) => p.id === painted!.id)?.colors;
        if (file) painted = { ...painted, colors: await fromFile(await backend.mapFile(file)), countries: new Map() };
      }
      kinds = await kindsOf(now);
      const relief = await groundOf(now, kinds);
      const places = now.pins.filter((p) => wanted.includes(p.id));
      const isPlace = (id: string) => places.some((p) => p.id === id);
      const old = redraw ? now.roads.filter((r) => isPlace(r.from) && isPlace(r.to) && (mineToo || r.automatic)) : [];
      if (given || ended) return;
      const closed = !!painted && !crosses;
      const found = findNet(
        {
          relief,
          places: places.map((p) => ({ at: placeOf(p), country: closed ? country(p) : 0 })),
          roads: now.roads.filter((r) => !old.includes(r)).map((r) => pathOf(r, now.pins)),
          much,
          colors: closed ? painted!.colors : undefined,
        },
        (done, all) => Object.assign(bar, { value: done, max: all }),
      );
      search = found;
      const net = await found.net;
      if (given || ended) return;
      search = undefined;
      draft = drafted(net, places, old);
      window.pave();
      showDraft();
    } catch (error) {
      if (!ended) showChoosing();
      throw error;
    }
  };

  const drafted = ({ found, groups }: Net, places: Pin[], old: Road[]): Drafted => {
    const reused = new Set<string>();
    const drafts = found.map(({ from: a, to: b, way }, i): Draft => {
      const [one, other] = [places[a].id, places[b].id];
      const was = old.find((r) => !reused.has(r.id) && [r.from, r.to].every((end) => end === one || end === other));
      if (was) reused.add(was.id);
      const back = was && was.from !== one;
      return { id: `draft ${i}`, from: back ? other : one, to: back ? one : other, points: back ? way.reverse() : way, was: was?.id, taken: true };
    });
    return { drafts, replaced: old.map((r) => r.id), groups: groups.map((g) => g.map((i) => places[i].id)) };
  };

  // ---- the draft -------------------------------------------------------------------------

  /** Earlier roads that go: replaced ones, unless the new one in their place is not taken. */
  const going = ({ drafts, replaced }: Drafted) => {
    const kept = drafts.filter((d) => !d.taken).map((d) => d.was);
    return replaced.filter((id) => !kept.includes(id));
  };
  const roadOf = (d: Draft): Road => ({
    id: d.id,
    label: `${label(d.from)} – ${label(d.to)}`,
    from: d.from,
    to: d.to,
    points: d.points,
    automatic: true,
    open: false,
    draft: d.taken ? "taken" : "left",
  });
  /** Meanwhile a pin may have been removed. */
  const hasPins = (d: Draft) => [d.from, d.to].every((id) => pins().some((p) => p.id === id));

  let showTaken = () => {};
  const showDraft = () => {
    const { drafts, groups } = draft!;
    const list = make("div", "", "drafted");
    const inputs = drafts.map((d) => {
      const change = (to: boolean) => {
        d.taken = to;
        window.pave();
        window.markRoad(d.id);
        showTaken();
      };
      const one = tick(d.taken, change, make("span", roadOf(d).label));
      one.label.onmouseenter = () => window.markRoad(d.id);
      list.append(one.label);
      return one.input;
    });
    const add = button("", () => window.run(save()), "main");
    const about = make("span");
    about.setAttribute("role", "status");
    showTaken = () => {
      const taken = drafts.filter((d) => d.taken).length;
      drafts.forEach((d, i) => (inputs[i].checked = d.taken));
      add.textContent = texts.addRoads(taken);
      add.disabled = !taken && !going(draft!).length;
    };
    about.textContent = drafts.length ? texts.roadsDrafted(drafts.length) : texts.noRoadsNeeded;
    const alone = groups.filter((g) => g.length === 1).map(([id]) => label(id));
    const nets = groups.filter((g) => g.length > 1).length;
    const closed = !!painted && !crosses;
    area.replaceChildren(
      about,
      ...(draft!.replaced.length ? [make("small", texts.roadsReplaced(draft!.replaced.length))] : []),
      ...(nets > 1 ? [make("small", texts.severalNets(nets, closed))] : []),
      ...(alone.length ? [make("small", texts.notReached(alone, closed), "warning")] : []),
      ...(drafts.length ? [list, make("small", texts.draftHelp)] : []),
      line(button(texts.changeChoice, () => showChoosing()), button(texts.cancel, () => window.done()), add),
    );
    showTaken();
  };

  const save = async () => {
    const now = draft!;
    const known = new Map(view()?.roads.map((r) => [r.id, r]));
    const taken = now.drafts.filter((d) => d.taken && hasPins(d));
    const isLed = (d: Draft) => !!d.was && known.has(d.was);
    const led = taken.filter(isLed).map((d) => ({ id: d.was!, points: d.points }));
    const remove = going(now).filter((id) => known.has(id) && !led.some((l) => l.id === id));
    const before = led.map(({ id }) => ({ id, points: known.get(id)!.points }));
    const add = taken.filter((d) => !isLed(d)).map(({ from, to, points }) => ({ from, to, points }));
    const added = await backend.changeRoads(map, { add, lead: led, remove });
    draft = undefined;
    await window.refresh();
    const undo = async () => {
      await backend.changeRoads(map, { remove: added, lead: before, bringBack: remove });
      await window.refresh();
    };
    window.done({ text: texts.roadsMade(added.length, led.length, remove.length), undo });
  };

  const showChoosing = () => {
    if (draft) {
      draft = undefined;
      window.pave();
    }
    area.replaceChildren(...choosing);
    showKinds();
  };

  area.classList.add("automizer");
  area.hidden = false;
  showColors();
  showChoosing();
  const over = window.political();
  if (over) {
    political.value = over;
    window.run(openPolitical(over));
  }

  return {
    pick: (id) => {
      const pin = pins().find((p) => p.id === id);
      if (pin && !draft && !search) {
        single.set(id, !chosen().includes(pin));
        showChosen();
      }
      return true;
    },
    toggle: (id) => {
      const road = draft?.drafts.find((d) => d.id === id);
      if (road) {
        road.taken = !road.taken;
        window.pave();
        window.markRoad(id);
        showTaken();
      }
      return true;
    },
    shown: (roads) => {
      if (!draft) return roads;
      const gone = going(draft);
      return [...roads.filter((r) => !gone.includes(r.id)), ...draft.drafts.filter(hasPins).map(roadOf)];
    },
    end: () => {
      ended = true;
      search?.stop();
      const paved = !!draft;
      draft = undefined;
      area.classList.remove("automizer");
      area.hidden = true;
      area.replaceChildren();
      window.mark();
      if (paved) window.pave();
    },
  };
}
