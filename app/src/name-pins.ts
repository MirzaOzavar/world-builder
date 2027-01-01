// The panel that reads the names on a map and drafts a pin for each. Nothing is added
// before the user agrees.
import { backend, type MapView, type Pin } from "./backend";
import { button, make } from "./dom";
import { about } from "./import-kinds";
import { findPlaces, type Found, type Place } from "./name-pins-find";
import { texts } from "./texts";

const t = texts.namePins;

type Window = {
  view: () => MapView | undefined;
  /** Records that can stand on a map. `likely` ones are places by their template. */
  places: () => Promise<(Place & { likely: boolean })[]>;
  /** The names of the world and the campaign. */
  titles: () => string[];
  aspect: () => number;
  /** Whether it is a campaign, whose places are in a category of its own. */
  inCampaign: () => boolean;
  /** Draws the pins of the map again, as `shown` gives them. */
  draw: () => void;
  mark: (...pins: string[]) => void;
  refresh: () => Promise<void>;
  run: (work: Promise<unknown>) => void;
  done: (made?: { text: string; undo: () => Promise<void> }) => void;
};

export type NamePins = {
  /** A pin was clicked on the map. */
  pick: (pin: string) => true;
  /** The map was clicked where there is nothing. */
  putAt: (x: number, y: number) => true;
  /** Whether it was a pin of the draft that was dragged. */
  move: (pin: string, x: number, y: number) => boolean;
  /** The pins as they would be with the draft. */
  shown: (pins: Pin[]) => Pin[];
  end: () => void;
};

type Drafted = Found & { id: string; on: boolean; byHand?: boolean };

const [BLUE, ORANGE, GREY] = ["#6db6ff", "#f0b45c", "#6b7690"];

const line = (...parts: HTMLElement[]) => {
  const element = make("div", "", "actions");
  element.append(...parts);
  return element;
};

export function showNamePins(area: HTMLElement, window: Window): NamePins {
  const map = window.view()!.id;
  let draft: Drafted[] | undefined;
  /** The record whose place on the map is clicked next. */
  let putting: string | undefined;
  let ended = false;
  let count = 0;
  let places: (Place & { likely: boolean })[] = [];

  const view = () => {
    const now = window.view();
    return now?.id === map ? now : undefined;
  };

  const read = async () => {
    const bar = make("progress");
    area.replaceChildren(make("span", t.reading), bar, line(button(texts.cancel, () => window.done())));
    try {
      places = await window.places();
      const written = await backend.readMapNames(view()!.image, (part) => (bar.value = part));
      const now = view();
      if (ended || !now) return;
      const pinned = new Set(now.pins.map((p) => p.record));
      const found = findPlaces(written, places, [now.name, ...window.titles()], window.aspect());
      draft = found.filter((f) => !f.record || !pinned.has(f.record)).map((f) => ({ ...f, id: `draft ${count++}`, on: f.sure }));
      show();
    } catch (error) {
      if (!ended) window.done();
      throw error;
    }
  };

  const change = (pin: Drafted, on: boolean) => {
    pin.on = on;
    show();
    window.mark(pin.id);
  };

  const row = (pin: Drafted) => {
    const input = make("input");
    input.type = "checkbox";
    input.checked = pin.on;
    input.onchange = () => change(pin, input.checked);
    const said = make("span", pin.name);
    if (!pin.byHand && pin.text !== pin.name && pin.record) said.append(make("small", t.reads(pin.text)));
    const label = make("label", "", `check ${pin.sure ? "sure" : "doubtful"}`);
    label.append(input, said);
    label.onmouseenter = () => window.mark(pin.id);
    return label;
  };

  const list = (...rows: HTMLElement[]) => {
    const element = make("div", "", "drafted");
    element.append(...rows);
    return element;
  };

  const show = () => {
    const now = draft!;
    const tops = [...area.querySelectorAll(".drafted")].map((e) => e.scrollTop);
    const top = area.scrollTop;
    window.draw();
    const taken = now.filter((p) => p.on);
    const all = make("input");
    all.type = "checkbox";
    all.checked = now.length > 0 && taken.length === now.length;
    all.indeterminate = taken.length > 0 && !all.checked;
    all.onchange = () => {
      for (const pin of now) pin.on = all.checked;
      show();
    };
    const everything = make("label", "", "check all");
    everything.append(all, t.selectAll);
    const [records, others] = [now.filter((p) => p.record), now.filter((p) => !p.record)];
    const there = new Set([...(view()?.pins ?? []).map((p) => p.record), ...now.map((p) => p.record)]);
    const missing = places.filter((p) => p.likely && !there.has(p.id));
    const about = make("span", now.length ? t.found(now.length) : t.nothing);
    about.setAttribute("role", "status");
    const add = button(t.add(taken.length), () => window.run(save()), "main");
    add.disabled = !taken.length;
    area.replaceChildren(
      about,
      ...(now.length ? [make("small", t.how), everything] : []),
      make("h3", t.records),
      records.length ? list(...records.map(row)) : make("small", t.noRecords),
      ...(others.length ? [make("h3", t.others), make("small", t.othersHelp), list(...others.map(row))] : []),
      ...(missing.length ? [make("h3", t.missing), make("small", putting ? t.putNow(missing.find((p) => p.id === putting)?.names[0] ?? "") : t.missingHelp), list(...missing.map(toPut))] : []),
      line(button(texts.cancel, () => window.done()), add),
    );
    area.scrollTop = top;
    area.querySelectorAll(".drafted").forEach((e, i) => (e.scrollTop = tops[i] ?? 0));
  };

  const toPut = (place: Place) => {
    const one = button(place.names[0], () => {
      putting = putting === place.id ? undefined : place.id;
      show();
    }, "put");
    one.setAttribute("aria-pressed", String(putting === place.id));
    return one;
  };

  const save = async () => {
    const taken = draft!.filter((p) => p.on);
    const { template, category, campaign } = about("place");
    const records = taken.filter((p) => !p.record).map((p) => ({
      id: crypto.randomUUID() as string,
      name: p.name,
      template: template ?? null,
      category: (window.inCampaign() ? campaign : category) ?? null,
      other_names: [],
      fields: [],
      sections: [],
    }));
    let next = 0;
    const pins = taken.map(({ record, x, y }) => ({ record: record ?? records[next++].id, x, y }));
    const added = await backend.addPins(map, { records, links: [] }, pins);
    draft = undefined;
    await window.refresh();
    const undo = async () => {
      await backend.deleteRecords([...added, ...records.map((r) => r.id)]);
      await window.refresh();
    };
    window.done({ text: t.added(added.length, records.length), undo });
  };

  area.classList.add("automizer", "name-pins");
  area.hidden = false;
  window.run(read());

  return {
    pick: (id) => {
      const pin = draft?.find((p) => p.id === id);
      if (pin) change(pin, !pin.on);
      return true;
    },
    putAt: (x, y) => {
      const place = putting && places.find((p) => p.id === putting);
      putting = undefined;
      if (place && draft) {
        draft.push({ id: `draft ${count++}`, record: place.id, name: place.names[0], text: "", sure: true, on: true, byHand: true, x, y });
        show();
      }
      return true;
    },
    move: (id, x, y) => {
      const pin = draft?.find((p) => p.id === id);
      if (pin) Object.assign(pin, { x, y });
      if (pin && !pin.on) change(pin, true);
      else if (pin) window.draw();
      return !!pin;
    },
    shown: (pins) => {
      const looks = { open: false, template: null, note: "", icon: "", from_zoom: 0, size: 100, style: null, lettering: null };
      return [
        ...pins,
        ...(draft ?? []).map((p): Pin => ({ ...looks, id: p.id, label: p.name, x: p.x, y: p.y, record: p.record ?? null, color: !p.on ? GREY : p.sure ? BLUE : ORANGE })),
      ];
    },
    end: () => {
      ended = true;
      const drawn = !!draft;
      if (!draft) void backend.stopReadingNames();
      draft = undefined;
      area.classList.remove("automizer", "name-pins");
      area.hidden = true;
      area.replaceChildren();
      window.mark();
      if (drawn) window.draw();
    },
  };
}
