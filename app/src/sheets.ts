// The lists of a world, of its campaigns and of a session stand on sheets of paper. When
// the other one is opened they change places: the upper sheet is drawn out to
// the side, over the map, and pushed back in under the other one. On the way back
// it is the lower one that is drawn out, and laid on top.
import { $ } from "./dom";
import { calm } from "./screens";

/** In milliseconds. */
const TAKES = 680;
/** The part of the way at which the sheet is out, and changes its level. */
const OUT = 0.5;

const behind = () => getComputedStyle($("sheets")).getPropertyValue("--behind");
const DRAWN_OUT = "translate(105%, -8px) rotate(4deg)";
const ASIDE = "translate(-3px, 2px) rotate(-0.8deg)";
const FLAT = "translate(0, 0) rotate(0deg)";

/** Puts everything in its place at once. */
let end = () => {};

/** `forward` is towards the campaigns and their sessions.
 * Keeps the sheet as it is now, before the other list is written on it. What this
 * gives back then lets the two change places. The rows are moved and not copied,
 * so that a long list costs nothing. */
export function changeSheets(forward: boolean): () => void {
  end();
  const nav = document.querySelector("nav")!;
  // A window this low scrolls the whole column, and nothing could pass over it.
  if (calm() || nav.scrollHeight > nav.clientHeight) return () => {};
  const sheet = $("sheet");
  const rows = $("records");
  const top = rows.scrollTop;
  const old = sheet.cloneNode(false) as HTMLElement;
  for (const part of sheet.children) old.append(part.cloneNode(part !== rows));
  old.lastElementChild!.append(...rows.childNodes);
  for (const part of [old, ...old.querySelectorAll("[id]")]) part.removeAttribute("id");
  old.inert = true;
  old.setAttribute("aria-hidden", "true");

  return () => {
    nav.classList.add("changing");
    $("sheets").append(old);
    old.lastElementChild!.scrollTop = top;
    const [moving, waiting] = forward ? [old, sheet] : [sheet, old];
    const [low, high] = [{ zIndex: 1 }, { zIndex: 3 }];
    const [first, last] = forward ? [high, low] : [low, high];
    const [from, to] = forward ? [FLAT, behind()] : [behind(), FLAT];
    const options = { duration: TAKES, fill: "both" } as const;
    // The levels are apart from the movement, which so needs no work of the page.
    const animations = [
      moving.animate(
        [
          { transform: from, easing: "cubic-bezier(0.45, 0, 0.35, 1)" },
          { transform: DRAWN_OUT, offset: OUT, easing: "cubic-bezier(0.5, 0, 0.2, 1)" },
          { transform: to },
        ],
        options,
      ),
      waiting.animate(
        [
          { transform: to, easing: "ease-in-out" },
          { transform: ASIDE, offset: OUT, easing: "ease-in-out" },
          { transform: from },
        ],
        options,
      ),
      moving.animate([first, { ...first, offset: OUT }, { ...last, offset: OUT }, last], options),
      waiting.animate([{ zIndex: 2 }, { zIndex: 2 }], options),
    ];
    end = () => {
      end = () => {};
      animations.forEach((a) => a.cancel());
      old.remove();
      nav.classList.remove("changing");
    };
    const ours = end;
    // Cancelled ones are already in their place.
    animations[0].finished.then(() => end === ours && end()).catch(() => {});
  };
}
