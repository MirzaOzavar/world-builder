// Folding the sections of a long page. What is folded is remembered on this computer
// and is no part of the world.
import { button } from "./dom";
import { icon } from "./look";
import { texts } from "./texts";

const FOLDED = "folded sections";
const folded = () => new Set<string>(JSON.parse(localStorage.getItem(FOLDED) ?? "[]"));

/** Gives a section the arrow beside its title. */
export function foldable(id: string, title: string, article: HTMLElement) {
  article.dataset.section = id;
  const arrow = button("", () => fold(article, !isFolded(article)), "fold");
  arrow.append(icon("forward"));
  arrow.dataset.title = title;
  article.prepend(arrow);
  draw(article, folded().has(id));
}

export const isFolded = (article: HTMLElement) => article.hasAttribute("data-folded");

export function fold(article: HTMLElement, to: boolean) {
  const { section } = article.dataset;
  if (!section || isFolded(article) === to) return;
  const all = folded();
  if (to) all.add(section);
  else all.delete(section);
  localStorage.setItem(FOLDED, JSON.stringify([...all]));
  draw(article, to);
}

function draw(article: HTMLElement, to: boolean) {
  article.toggleAttribute("data-folded", to);
  const arrow = article.querySelector<HTMLElement>(":scope > .fold")!;
  arrow.setAttribute("aria-expanded", String(!to));
  arrow.title = (to ? texts.unfold : texts.fold)(arrow.dataset.title!);
  arrow.setAttribute("aria-label", arrow.title);
}

/** For the menu of a page. One section alone has its arrow. */
export function foldAll(elements: Iterable<HTMLElement>): HTMLElement[] {
  const all = [...elements].filter((e) => e.dataset.section);
  if (all.length < 2) return [];
  const each = (to: boolean) => () => all.forEach((e) => fold(e, to));
  return [button(texts.foldAll, each(true)), button(texts.unfoldAll, each(false))];
}
