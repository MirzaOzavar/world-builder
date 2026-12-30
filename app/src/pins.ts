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

/** How large what stands at a pin can be, in percent of the usual size. */
const [SMALLEST, LARGEST, USUAL_SIZE] = [25, 400, 100];
/** The same for all pins of a map together. */
const LARGEST_OF_ALL = 300;
export const allPercentOf = (size: number) => Math.min(LARGEST_OF_ALL, Math.max(SMALLEST, size));
/** Another version may have written another size. */
export const percentOf = (size: number) => Math.min(LARGEST, Math.max(SMALLEST, size));

/** A slider for the size of pins, and a button back to the usual one. `move` is told each
 * size while it moves, and `done` the one that it was left at. With `all` it is for all
 * pins of a map. */
export function sizeSlider(done: (percent: number) => void = () => {}, move: (percent: number) => void = () => {}, all = false) {
  const input = make("input");
  Object.assign(input, { type: "range", min: String(SMALLEST), max: String(all ? LARGEST_OF_ALL : LARGEST), step: "5" });
  const shown = make("output");
  const usual = button(texts.usualSize, () => {
    show(USUAL_SIZE);
    move(USUAL_SIZE);
    done(USUAL_SIZE);
  });
  const show = (percent: number, several = false) => {
    input.value = String(percent);
    shown.textContent = several ? texts.severalSizes : `${input.value}%`;
    usual.disabled = !several && Number(input.value) === USUAL_SIZE;
  };
  input.oninput = () => {
    show(Number(input.value));
    move(Number(input.value));
  };
  input.onchange = () => done(Number(input.value));
  const label = make("label");
  const title = make("div", all ? texts.allPinSize : texts.pinSize);
  title.append(shown);
  label.append(title, input);
  const area = make("div", "", all ? "pin-size all-pins" : "pin-size");
  area.append(label, usual);
  return {
    area,
    show,
    set disabled(to: boolean) {
      input.disabled = to;
      if (to) usual.disabled = true;
    },
    get value() {
      return Number(input.value);
    },
  };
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

/** Stands above the place where the party is. */
export const partyToken = () => {
  const token = make("div", "", "party-token");
  token.append(icon("banner"));
  return token;
};

/** The party itself, on a pole whose foot is at its place, so that a pin there stays free. */
export function partySign(title: string) {
  const sign = make("div", "", "party-sign");
  sign.append(icon("people"));
  sign.title = title;
  return sign;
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

/** The signs as pictures, in groups. Where a building stands in 3D, that is shown too.
 * `automatic` is the sign of a pin for which none is chosen. */
export function signTiles(name: string, automatic: Sign | undefined, pick?: (sign: string) => void) {
  const area = make("div", "", "signs");
  const tiles = make("div", "", "tiles");
  const pictures: { kind: Building; place: HTMLElement }[] = [];
  const tile = (value: string, text: string, sign: Sign | undefined, help = "") => {
    const label = make("label");
    label.title = help || text;
    const input = make("input");
    Object.assign(input, { type: "radio", name, value });
    if (pick) input.onclick = () => pick(value);
    const picture = make("div", "", "picture");
    picture.append(sign ? icon(sign) : make("i"));
    const kind = buildingOf(sign);
    if (kind) pictures.push({ kind, place: picture });
    label.append(input, picture, make("span", text));
    return label;
  };
  tiles.append(tile("", texts.noSign, automatic, texts.noSignHelp));
  for (const [title, signs] of Object.values(texts.signGroups)) {
    tiles.append(make("h3", title));
    for (const [value, text] of Object.entries(signs)) tiles.append(tile(value, text, isSign(value) ? value : undefined));
  }
  const find = make("input");
  find.type = "search";
  find.placeholder = texts.findSign;
  find.setAttribute("aria-label", texts.findSign);
  find.oninput = () => {
    const wanted = find.value.trim().toLowerCase();
    let title: HTMLElement | undefined;
    for (const one of tiles.children as HTMLCollectionOf<HTMLElement>) {
      if (one.tagName === "H3") {
        title = one;
        title.hidden = true;
        continue;
      }
      one.hidden = !one.textContent!.toLowerCase().includes(wanted);
      if (title && !one.hidden) title.hidden = false;
    }
  };
  // Not the button of the form around it.
  find.onkeydown = (event) => void (event.key === "Enter" && event.preventDefault());
  area.append(find, tiles);
  const draw = async () => {
    const { modelPictures } = await import("./model-pictures");
    const all = await modelPictures();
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
  const inputs = () => [...tiles.querySelectorAll("input")];
  return {
    area,
    get value() {
      return inputs().find((i) => i.checked)?.value;
    },
    /** Shows which one is chosen, if there is one. */
    choose(sign: string | undefined) {
      // Something that another version wrote is kept until another one is chosen.
      if (sign && !inputs().some((i) => i.value === sign)) tiles.prepend(tile(sign, sign, undefined));
      for (const input of inputs()) input.checked = input.value === sign;
      const now = inputs().find((i) => i.checked)?.parentElement;
      // Only the list moves, not the window around it.
      if (now) tiles.scrollTop = now.offsetTop - tiles.offsetTop - (tiles.clientHeight - now.offsetHeight) / 2;
    },
    focus: () => inputs().find((i) => i.checked)?.focus({ preventScroll: true }),
  };
}

/** The sign that a pin has when none is chosen for it. */
export const ownSign = (pin: Pin) => (pin.record ? plainLookOf(pin.record).sign : undefined);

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
  const sign = signTiles("pin-sign", ownSign(pin));
  const signs = make("fieldset");
  signs.id = "pin-sign";
  signs.append(make("legend", texts.pinSign), sign.area, make("small", texts.pinSignText));
  const color = choices("pin-color", Object.entries(texts.colors), pin.color, same);
  const zoom = choices("pin-zoom", Object.entries(texts.zooms), String(pin.from_zoom), (now) =>
    texts.pinPercent(Number(now)),
  );
  const size = sizeSlider();
  size.show(percentOf(pin.size));
  const buttons = make("div", "", "buttons");
  buttons.append(make("button", texts.save, "main"), button(texts.cancel, () => dialog.close()));
  form.append(
    // With a record it shows the name of that.
    ...(pin.record ? [] : [labelled(texts.pinTitle, title)]),
    signs,
    size.area,
    make("small", texts.pinSizeText),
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
      icon: sign.value ?? pin.icon,
      color: color.value,
      from_zoom: Number(zoom.value),
      // One of another version stays while nobody moves it.
      size: size.value === percentOf(pin.size) ? pin.size : size.value,
    });
  };
  ask(texts.pinLook(pin.label), "", [form]);
  sign.choose(pin.icon);
  sign.focus();
}
