import { icon, type Sign } from "./look";
import { texts } from "./texts";

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", className = "") => {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
};

export const button = (text: string, onclick: () => void, className = "") => {
  const element = make("button", text, className);
  element.type = "button";
  element.onclick = onclick;
  return element;
};

export const labelled = (text: string, element: HTMLElement) => {
  const label = make("label", text);
  label.append(element);
  return label;
};

/** Gives an element a sign before its text. */
export function withIcon<T extends HTMLElement>(element: T, sign: Sign, text: string): T {
  element.replaceChildren(icon(sign), make("span", text));
  return element;
}

/** A small trash can. It always stands in sight, beside what it deletes. */
export function bin(label: string, onclick: () => void): HTMLButtonElement {
  const element = button("", onclick, "bin");
  element.append(icon("trash"));
  element.title = label;
  element.setAttribute("aria-label", label);
  return element;
}

/** What is needed now and then waits behind one button. A click anywhere closes it. */
export function menu(entries: HTMLElement[], look: { sign: Sign; name: string } = { sign: "more", name: texts.more }): HTMLElement {
  const area = make("div", "", "menu");
  const list = make("div");
  list.append(...entries);
  list.hidden = true;
  const opens = button("", () => {
    if (!list.hidden) return;
    list.hidden = false;
    opens.setAttribute("aria-expanded", "true");
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      list.hidden = true;
      opens.setAttribute("aria-expanded", "false");
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
    // Not the click that opens it.
    setTimeout(() => {
      document.addEventListener("click", close);
      document.addEventListener("keydown", close);
    });
  });
  opens.append(icon(look.sign));
  opens.title = look.name;
  opens.setAttribute("aria-label", look.name);
  opens.setAttribute("aria-expanded", "false");
  area.append(opens, list);
  return area;
}

/** Asks in the window for small questions. */
export function ask(title: string, text: string, content: HTMLElement[]) {
  const dialog = $<HTMLDialogElement>("ask");
  dialog.replaceChildren(make("h2", title), ...(text ? [make("p", text)] : []), ...content);
  if (!dialog.open) dialog.showModal();
}

/** Asks for one name. Nothing happens when it stays the same. Gives back the field. */
export function askName(title: string, submit: string, now: string, onName: (name: string) => void): HTMLInputElement {
  const dialog = $<HTMLDialogElement>("ask");
  const { form, input } = nameForm(title, submit, (name) => {
    dialog.close();
    if (name !== now) onName(name);
  });
  input.value = now;
  form.append(button(texts.cancel, () => dialog.close()));
  ask(title, "", [form]);
  input.select();
  return input;
}

/** A form that asks for one name. */
export function nameForm(label: string, submit: string, onName: (name: string) => void) {
  const form = make("form");
  const input = make("input");
  input.setAttribute("aria-label", label);
  input.placeholder = label;
  form.append(input, make("button", submit, "main"));
  form.onsubmit = (event) => {
    event.preventDefault();
    const name = input.value.trim();
    if (name) onName(name);
  };
  return { form, input };
}
