// Runs in the page that is being read. Gives the description of a creature, or null
// while there is none. It changes nothing there. While the site asks whether somebody is
// there, only the user can answer, and it says "asked".
(() => {
  const armor = /(?:\bAC|Armor Class)\W{0,4}\d/i;
  const points = /(?:\bHP|Hit Points)\W{0,4}\d/i;
  const abilities = /(?:STR|Strength)[\s\S]{1,400}(?:CHA|Charisma)/i;
  const whole = (text) => armor.test(text) && points.test(text) && abilities.test(text);
  const unseen = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "NAV", "IFRAME"]);
  const says = (element) => element.innerText ?? "";
  if (/^(just a moment|attention required)/i.test(document.title)) return "asked";
  if (!document.body || document.readyState === "loading" || !whole(says(document.body))) return null;

  // The smallest part of the page that has all of it.
  let part = document.body;
  for (;;) {
    const smaller = [...part.children].find((e) => !unseen.has(e.tagName) && whole(says(e)));
    if (!smaller) break;
    part = smaller;
  }
  // What it can do may stand beside its numbers, and its name above them.
  const kind = /^\W*(?:tiny|small|medium|large|huge|gargantuan)\b.{3,}/im;
  const complete = (text) => /^\W*actions\W*$/im.test(text) && kind.test(text);
  const near = part;
  while (!complete(says(part)) && part.parentElement && part !== document.body) part = part.parentElement;
  if (!complete(says(part))) part = near;
  const title = (e) => says(e).trim() && !/^\W*(actions|traits|abilities|statistics)/i.test(says(e));
  const heading = [...part.querySelectorAll("h1, h2, h3, h4")].find(title) ?? document.querySelector("h1");
  return { heading: (heading && says(heading).trim()) || document.title, text: says(part).slice(0, 50000) };
})()
