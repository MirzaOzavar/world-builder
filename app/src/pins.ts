// How pins look, and which of them are shown.
import type { Named, Pin, PinLook } from "./backend";
import { $, ask, button, labelled, make } from "./dom";
import { texts } from "./texts";

type Sign = keyof typeof texts.signs;

/** Lines in a square of 16. */
const SIGNS: Record<Sign, string> = {
  settlement: "M2 14V7l3-2.500L8 7v7M8 14V4l3-2 3 2v10M1 14h14M4.500 10h1M10.500 6.500h1M10.500 10h1",
  village: "M3 14V8l5-5 5 5v6zM6.500 14v-4h3v4",
  castle: "M3 14V3h2v2h2V3h2v2h2V3h2v11zM6.500 14v-3a1.500 1.500 0 0 1 3 0v3",
  anchor: "M8 5v9M5 7.500h6M2.500 9.500c.5 3 2.500 4.500 5.500 4.500s5-1.500 5.500-4.500M8 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3",
  temple: "M2 6l6-4 6 4zM3 14h10M4 6v8M8 6v8M12 6v8",
  ruin: "M2 14h12M4 14V5l2-1v10M10 14V8l1.500 1L13 7v7",
  cave: "M2 14C2 6 5 3 8 3s6 3 6 11zM6 14c0-3 .8-4.500 2-4.500s2 1.500 2 4.500",
  mountain: "M1 14 6 4l3 6 2-3 4 7zM4.500 7 6 8l1.500-1",
  forest: "M8 14v-3M8 2 4 7h2l-3 4h10l-3-4h2z",
  battle: "M3 3l9 9M13 3l-9 9M9.500 13.500l3-3M3.500 10.500l3 3",
  person: "M8 8a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M3 14c.5-3 2.500-4.500 5-4.500s4.500 1.500 5 4.500",
  star: "M8 2l1.800 3.900 4.200.5-3.100 2.900.8 4.200L8 11.400l-3.700 2.100.8-4.200L2 6.400l4.200-.5z",
};

export function pinSign(sign: string): SVGElement | undefined {
  if (!Object.hasOwn(SIGNS, sign)) return undefined;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", SIGNS[sign as Sign]);
  svg.append(path);
  return svg;
}

/** Only a color, never another style. */
export const pinColor = (color: string) => (/^#[0-9a-f]{6}$/i.test(color) ? color : undefined);

/** A choice by what the pins are: the template of their record, or their sign. */
export function filterOptions(pins: Pin[], templates: Named[]): { value: string; text: string }[] {
  const used = templates.filter((t) => pins.some((p) => p.template === t.id));
  const signs = (Object.entries(texts.signs) as [Sign, string][]).filter(([sign]) => pins.some((p) => p.icon === sign));
  return [
    { value: "", text: texts.allPins },
    ...used.map((t) => ({ value: `template ${t.id}`, text: t.name })),
    ...signs.map(([sign, text]) => ({ value: `sign ${sign}`, text: `${texts.pinSign}: ${text}` })),
  ];
}

export const passes = (pin: Pin, filter: string) =>
  !filter || filter === `template ${pin.template}` || filter === `sign ${pin.icon}`;

export function askPinLook(pin: Pin, save: (look: PinLook) => void) {
  const dialog = $<HTMLDialogElement>("ask");
  const form = make("form");
  const title = make("input");
  title.value = pin.label;
  const note = make("textarea");
  note.rows = 2;
  note.value = pin.note;
  const choices = (id: string, all: [string, string][], now: string, unknown: (now: string) => string) => {
    const select = make("select");
    select.id = id;
    // Something that another version wrote is kept until another one is chosen.
    const known = all.some(([value]) => value === now) ? all : [[now, unknown(now)] as [string, string], ...all];
    select.append(...known.map(([value, text]) => new Option(text, value, false, value === now)));
    return select;
  };
  const same = (now: string) => now;
  const sign = choices("pin-sign", [["", texts.noSign], ...Object.entries(texts.signs)], pin.icon, same);
  const color = choices("pin-color", Object.entries(texts.colors), pin.color, same);
  const zoom = choices("pin-zoom", Object.entries(texts.zooms), String(pin.from_zoom), (now) =>
    texts.pinPercent(Number(now)),
  );
  const buttons = make("div", "", "buttons");
  buttons.append(make("button", texts.save, "main"), button(texts.cancel, () => dialog.close()));
  form.append(
    // With a record it shows the name of that.
    ...(pin.record ? [] : [labelled(texts.pinTitle, title)]),
    labelled(texts.pinSign, sign),
    labelled(texts.pinColor, color),
    labelled(texts.pinShown, zoom),
    labelled(texts.pinNote, note),
    make("small", texts.pinNoteText),
    buttons,
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    dialog.close();
    save({
      title: pin.record ? null : title.value.trim() || pin.label,
      note: note.value.trim(),
      icon: sign.value,
      color: color.value,
      from_zoom: Number(zoom.value),
    });
  };
  ask(texts.pinLook(pin.label), "", [form]);
}
