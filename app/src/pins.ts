// How pins look, and which of them are shown.
import type { Named, Pin, PinLook } from "./backend";
import { $, ask, button, labelled, make } from "./dom";
import { icon, isSign, lookOf, plainLookOf, topic, type Sign } from "./look";
import { buildingOf, type Building } from "./buildings";
import { texts } from "./texts";

type PinSign = keyof typeof texts.signs;

/** Chosen for a pin that should have no sign, although its record has one. */
const DOT: PinSign = "dot";

/** What the user chose, or else the sign of its record. */
export function signOf(pin: Pin): Sign | undefined {
  if (pin.icon === DOT) return;
  if (isSign(pin.icon)) return pin.icon;
  return pin.record ? lookOf(pin.record).sign : undefined;
}

/** Only a color, never another style. */
const pinColor = (color: string) => (/^#[0-9a-f]{6}$/i.test(color) ? color : undefined);

/** What a pin shows, in 2D and in 3D: its sign, if there is one, and its name. */
export function pinInside(pin: Pin): HTMLElement {
  const inside = make("div");
  const sign = signOf(pin);
  inside.append(...(sign ? [icon(sign)] : []), make("span", pin.label));
  return inside;
}

/** Gives a pin its color, or that of its topic. */
export function dress(element: HTMLElement, pin: Pin, marked: boolean) {
  const color = pinColor(pin.color);
  element.style.setProperty("--topic", color ?? topic(lookOf(pin.record)));
  element.classList.toggle("own-color", !!color);
  element.classList.toggle("marked", marked);
}

/** A choice by what the pins are: the template of their record, or their sign. */
export function filterOptions(pins: Pin[], templates: Named[]): { value: string; text: string }[] {
  const used = templates.filter((t) => pins.some((p) => p.template === t.id));
  const signs = (Object.entries(texts.signs) as [PinSign, string][]).filter(([sign]) => pins.some((p) => p.icon === sign));
  return [
    { value: "", text: texts.allPins },
    ...used.map((t) => ({ value: `template ${t.id}`, text: t.name })),
    ...signs.map(([sign, text]) => ({ value: `sign ${sign}`, text: `${texts.pinSign}: ${text}` })),
  ];
}

export const passes = (pin: Pin, filter: string) =>
  !filter || filter === `template ${pin.template}` || filter === `sign ${pin.icon}`;

/** The signs as pictures. Where a building stands in 3D, that is shown too. */
function signChoice(pin: Pin) {
  const area = make("fieldset", "", "signs");
  area.id = "pin-sign";
  area.append(make("legend", texts.pinSign));
  const tiles = make("div");
  const pictures: { kind: Building; place: HTMLElement }[] = [];
  const tile = (value: string, text: string, sign: Sign | undefined, help = "") => {
    const label = make("label");
    label.title = help;
    const input = make("input");
    Object.assign(input, { type: "radio", name: "pin-sign", value, checked: value === pin.icon });
    const picture = make("div", "", "picture");
    picture.append(sign ? icon(sign) : make("i"));
    const kind = buildingOf(sign);
    if (kind) pictures.push({ kind, place: picture });
    label.append(input, picture, make("span", text));
    tiles.append(label);
  };
  // Something that another version wrote is kept until another one is chosen.
  if (pin.icon && !Object.hasOwn(texts.signs, pin.icon)) tile(pin.icon, pin.icon, signOf(pin));
  tile("", texts.noSign, pin.record ? plainLookOf(pin.record).sign : undefined, pin.record ? texts.noSignHelp : "");
  for (const [value, text] of Object.entries(texts.signs)) tile(value, text, isSign(value) ? value : undefined);
  area.append(tiles, make("small", texts.pinSignText));
  const draw = async () => {
    const { modelPictures } = await import("./model-pictures");
    const all = modelPictures();
    for (const { kind, place } of pictures) {
      const image = make("img");
      image.src = all.get(kind)!;
      image.alt = "";
      place.prepend(image);
      place.classList.add("with-model");
    }
  };
  // Without 3D graphics there are only the signs.
  draw().catch(console.warn);
  return {
    area,
    get value() {
      return area.querySelector<HTMLInputElement>("input:checked")?.value ?? pin.icon;
    },
    show() {
      const now = area.querySelector<HTMLInputElement>("input:checked");
      now?.focus({ preventScroll: true });
      now?.parentElement!.scrollIntoView({ block: "center" });
    },
  };
}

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
  const sign = signChoice(pin);
  const color = choices("pin-color", Object.entries(texts.colors), pin.color, same);
  const zoom = choices("pin-zoom", Object.entries(texts.zooms), String(pin.from_zoom), (now) =>
    texts.pinPercent(Number(now)),
  );
  const buttons = make("div", "", "buttons");
  buttons.append(make("button", texts.save, "main"), button(texts.cancel, () => dialog.close()));
  form.append(
    // With a record it shows the name of that.
    ...(pin.record ? [] : [labelled(texts.pinTitle, title)]),
    sign.area,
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
  sign.show();
}
