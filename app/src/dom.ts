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

/** Asks in the window for small questions. */
export function ask(title: string, text: string, content: HTMLElement[]) {
  const dialog = $<HTMLDialogElement>("ask");
  dialog.replaceChildren(make("h2", title), ...(text ? [make("p", text)] : []), ...content);
  if (!dialog.open) dialog.showModal();
}

/** Asks for one name. Nothing happens when it stays the same. */
export function askName(title: string, submit: string, now: string, onName: (name: string) => void) {
  const dialog = $<HTMLDialogElement>("ask");
  const { form, input } = nameForm(title, submit, (name) => {
    dialog.close();
    if (name !== now) onName(name);
  });
  input.value = now;
  form.append(button(texts.cancel, () => dialog.close()));
  ask(title, "", [form]);
  input.select();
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
