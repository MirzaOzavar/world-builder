// The window in which a pin gets its name, note, sign, color and size. Apart from the
// look of pins, because the page for the players has no use for it.
import type { Pin, PinLook } from "./backend";
import { $, ask, button, labelled, make } from "./dom";
import { ownSign, percentOf, signTiles, sizeSlider } from "./pins";
import { PlainArea } from "./plain-area";
import { texts } from "./texts";

export function askPinLook(pin: Pin, save: (look: PinLook) => void) {
  const dialog = $<HTMLDialogElement>("ask");
  const form = make("form");
  const title = make("input");
  title.value = pin.label;
  const note = new PlainArea(pin.note, texts.pinNote, { lines: 2 });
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
    make("div", texts.pinNote, "label"),
    note.element,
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
