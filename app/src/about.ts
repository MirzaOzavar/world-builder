// What a page is: its template, its categories and other names. It takes one line under
// the name, and opens for changing. Whether it is open is remembered for all pages.
import type { Page } from "./backend";
import { button, make } from "./dom";
import { categoriesAndTemplate, type FieldsOptions } from "./fields";
import { icon, lookOfCategory, paint } from "./look";
import { namesLine } from "./names";
import { texts } from "./texts";

const OPEN = "page details open";
const isOpen = () => localStorage.getItem(OPEN) === "yes";

export function aboutLine(page: Page, options: FieldsOptions): HTMLElement {
  const area = make("div", "", "meta");
  const parts = make("div", "", "meta-parts");
  parts.id = "about-parts";
  parts.append(categoriesAndTemplate(page, options), namesLine(page, options));
  const line = button("", () => {
    localStorage.setItem(OPEN, isOpen() ? "no" : "yes");
    draw();
  }, "meta-line");
  line.id = "about-line";
  line.setAttribute("aria-controls", parts.id);
  const draw = () => {
    const open = isOpen();
    parts.hidden = !open;
    line.setAttribute("aria-expanded", String(open));
    line.title = open ? texts.aboutClose : texts.aboutOpen;
    line.replaceChildren(icon("forward"), ...(open ? [make("span", texts.aboutParts)] : inShort(page, options)));
  };
  draw();
  area.append(line, parts);
  return area;
}

/** What is chosen, or what could be. */
function inShort(page: Page, options: FieldsOptions): HTMLElement[] {
  const { categories, templates } = options.overview();
  const template = templates.find((t) => t.id === page.template);
  const chosen = page.categories.flatMap((id) => {
    const category = categories.find((c) => c.id === id);
    if (!category) return [];
    const look = lookOfCategory(id);
    const element = paint(make("span", "", "in"), look);
    element.append(icon(look.sign), make("span", category.name));
    return [element];
  });
  const names = page.names.map((n) => n.name).join(", ");
  const all = [
    ...(template ? [make("span", template.name)] : []),
    ...chosen,
    ...(names ? [make("span", `${texts.alsoCalled} ${names}`, "called")] : []),
  ];
  return all.length ? all : [make("span", texts.aboutNothing)];
}
