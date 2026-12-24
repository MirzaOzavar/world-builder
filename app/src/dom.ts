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
