// A page of their own for each player, made from an encrypted copy of what that player
// knows. For now it opens on this computer only, or from a file.
import { backend, type ForPlayer, type Named } from "./backend";
import { $, ask, button, labelled, make } from "./dom";
import { timeForFiles } from "./history";
import { icon } from "./look";
import { texts } from "./texts";

const words = texts.playerPages;

/** What is in the copy, and what the owner should know before it is given away. */
function about({ records, maps, pictures, missing, named }: ForPlayer): HTMLElement[] {
  return [
    make("p", words.holds(records, maps, pictures)),
    ...(missing ? [make("p", words.missing(missing), "warning")] : []),
    ...(named.length ? [make("p", words.named(named.join(", ")), "warning")] : []),
  ];
}

function codeOf(key: string): HTMLElement {
  const code = make("input");
  code.readOnly = true;
  code.value = key;
  code.onfocus = () => code.select();
  const copied = make("small");
  copied.setAttribute("role", "status");
  const copy = button(words.copy, async () => {
    try {
      await navigator.clipboard.writeText(key);
      copied.textContent = words.copied;
    } catch {
      // Then the keyboard can still do it.
      code.focus();
      copied.textContent = words.copyYourself;
    }
  });
  const line = make("div", "", "code");
  line.append(labelled(words.code, code), copy, copied);
  return line;
}

export function showPlayerPages(players: Named[]) {
  const row = (player: Named) => {
    const box = make("div", "", "player-page");
    const said = make("div", "", "said");
    said.setAttribute("role", "status");
    const name = make("strong", player.name);
    name.prepend(icon("people"));
    // One after the other: each of them reads the whole campaign.
    const doing = (work: () => Promise<HTMLElement[]>) => async () => {
      const all = $("ask").querySelectorAll<HTMLButtonElement>(".player-page > button");
      for (const b of all) b.disabled = true;
      said.replaceChildren(make("p", words.making));
      try {
        said.replaceChildren(...(await work()));
      } catch (error) {
        said.replaceChildren(make("p", String(error), "warning"));
      } finally {
        for (const b of all) b.disabled = false;
      }
    };
    const open = doing(async () => {
      const made = await backend.openPlayerPage(player.id);
      return [make("p", words.opened), ...about(made!)];
    });
    const save = doing(async () => {
      const made = await backend.savePlayerCopy(player.id, timeForFiles());
      return [make("p", words.saved(made.at)), codeOf(made.key), make("p", words.careful), ...about(made)];
    });
    box.append(name, button(words.open, open), button(words.save, save), said);
    return box;
  };
  const wrong = make("p", "", "warning");
  wrong.hidden = true;
  const openSaved = () =>
    void backend.openPlayerPage().catch((error) => {
      wrong.hidden = false;
      wrong.textContent = String(error);
    });
  ask(words.title, words.text, [
    ...(players.length ? players.map(row) : [make("p", words.none, "warning")]),
    wrong,
    button(words.openSaved, openSaved),
    button(texts.close, () => $<HTMLDialogElement>("ask").close()),
  ]);
}
