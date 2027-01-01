// Which of the players see something: all of them, or some that are chosen one by one.
// Only a campaign has players. They are the pages in its category “Player Characters”.
import type { Named, Overview } from "./backend";
import { $, ask, button, make } from "./dom";
import { texts } from "./texts";

/** `players` counts only while it is not open to all. */
export type Seen = { open: boolean; players: string[] };
export const EVERYONE: Seen = { open: true, players: [] };
export const NOBODY: Seen = { open: false, players: [] };

export const isSeen = ({ open, players }: Seen) => open || players.length > 0;
export const isSame = (a: Seen, b: Seen) =>
  a.open === b.open && (a.open || (a.players.length === b.players.length && a.players.every((p) => b.players.includes(p))));

export const playersOf = (overview: Overview): Named[] => overview.campaign?.players ?? [];
export const audienceOf = ({ campaign }: Overview, { id, open }: { id: string; open: boolean }): Seen => ({
  open,
  players: open ? [] : (campaign?.shown_to[id] ?? []),
});
/** Nothing if all see it, or nobody. */
export function namesOf(seen: Seen, players: Named[]): string {
  if (seen.open) return "";
  return players.filter((p) => seen.players.includes(p.id)).map((p) => p.name).join(", ");
}

/** All players, and under them each one. Without `start` what is there is seen by
 * different players, and the first click decides for all of it. */
export function whoList(players: Named[], start: Seen | undefined, changed: (to: Seen) => void) {
  const element = make("fieldset", "", "who");
  element.append(make("legend", texts.who.legend));
  let now = start;
  const row = (name: string, of: string) => {
    const label = make("label", "", of);
    const box = make("input");
    box.type = "checkbox";
    label.append(box, make("span", name));
    element.append(label);
    return box;
  };
  const all = row(texts.who.all, "all");
  const boxes = players.map((p) => row(p.name, "one"));
  const draw = () => {
    const some = !now || (!now.open && now.players.length > 0);
    all.checked = !!now?.open;
    all.indeterminate = some;
    hint.textContent = now ? texts.who.later : texts.who.mixed;
    boxes.forEach((box, n) => {
      box.checked = !!now && (now.open || now.players.includes(players[n].id));
      box.indeterminate = !now;
    });
  };
  const set = (to: Seen) => {
    now = to;
    draw();
    changed(to);
  };
  all.onchange = () => set(all.checked ? EVERYONE : NOBODY);
  boxes.forEach((box, n) => {
    box.onchange = () => {
      const id = players[n].id;
      const before = !now ? [] : now.open ? players.map((p) => p.id) : now.players;
      // Ticking them all one by one leaves out who joins later, so it is not “all”.
      set({ open: false, players: box.checked ? [...before.filter((p) => p !== id), id] : before.filter((p) => p !== id) });
    };
  });
  const hint = make("small");
  element.append(hint);
  draw();
  return {
    element,
    show: (to: Seen | undefined) => {
      now = to;
      draw();
    },
  };
}

/** Asks who sees one thing. */
export function askWho(title: string, text: string, players: Named[], start: Seen, then: (to: Seen) => void, canBeNobody = true) {
  const dialog = $<HTMLDialogElement>("ask");
  let to = start;
  const save = make("button", texts.save, "main");
  const list = whoList(players, start, (now) => {
    to = now;
    save.disabled = !canBeNobody && !isSeen(to);
  });
  const buttons = make("div", "", "buttons");
  buttons.append(save, button(texts.cancel, () => dialog.close()));
  const form = make("form");
  form.append(list.element, buttons);
  form.onsubmit = (event) => {
    event.preventDefault();
    dialog.close();
    then(to);
  };
  ask(title, text, [form]);
}
