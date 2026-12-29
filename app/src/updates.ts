// Looking for a new version when the application opens, and installing it.
import { backend, type Check } from "./backend";
import { $, ask, button, make } from "./dom";
import { texts } from "./texts";

/** A quick answer needs no screen of its own. */
const SOON = 400;

let version = "";
let last: Check = "current";

/** Looks for a new version before anything else is shown, and installs it. Goes
 * on if there is none, or if it does not work: opening never depends on it. */
export async function updateFirst(own: string): Promise<void> {
  version = own;
  $("version").onclick = showUpdates;
  const screen = $("updating");
  const slow = setTimeout(() => {
    screen.replaceChildren(make("p", texts.lookingForUpdate));
    screen.hidden = false;
  }, SOON);
  last = await backend.checkForUpdate();
  clearTimeout(slow);
  if (typeof last === "object" && "found" in last) await install(last.found, false);
  screen.hidden = true;
  showVersion();
}

/** Does not come back when it works, because the application then ends. */
const install = (newer: string, again: boolean) =>
  leave(newer, texts.updating(newer), texts.updatingText, () => backend.installUpdate(again));

async function leave(newer: string, title: string, text: string, work: () => Promise<void>) {
  const screen = $("updating");
  const bar = make("progress");
  bar.max = 100;
  screen.replaceChildren(make("h1", title), bar, make("p", text));
  screen.hidden = false;
  const stop = await backend.onUpdateProgress((percent) => (bar.value = percent));
  try {
    await work();
    // The application is about to end.
    await new Promise((later) => setTimeout(later, 15_000));
    last = { failed: { version: newer, why: "" } };
  } catch (error) {
    last = { failed: { version: newer, why: String(error) } };
  }
  stop();
  screen.hidden = true;
}

function showVersion() {
  const failed = typeof last === "object" && "failed" in last;
  const missing = last === "no_access" || last === "access_refused";
  const text = failed ? texts.versionFailed : missing ? texts.versionSetUp : texts.version;
  $("version").textContent = text(version);
}

/** Asks again, for the case that a version came out since the start. */
export async function lookForUpdates() {
  ask(texts.updates, texts.lookingForUpdate, []);
  last = await backend.checkForUpdate();
  showVersion();
  showUpdates();
}

function showUpdates() {
  const dialog = $<HTMLDialogElement>("ask");
  const close = button(texts.close, () => dialog.close());
  const now = last;
  if (now === "no_access" || now === "access_refused") return askForToken();
  if (now === "current") return ask(texts.updates, texts.upToDate, [close]);
  const [text, again] =
    "found" in now
      ? [texts.updateReady(now.found), now.found]
      : "failed" in now
        ? [texts.updateFailed(now.failed.version, now.failed.why), now.failed.version]
        : [texts.updateOffline(now.offline), ""];
  const retry = async () => {
    dialog.close();
    if (again) await install(again, true);
    else last = await backend.checkForUpdate();
    if (typeof last === "object" && "found" in last) await install(last.found, true);
    showVersion();
    showUpdates();
  };
  const first = button("found" in now ? texts.updateNow : texts.tryAgain, () => void retry(), "main");
  if (!("failed" in now)) return ask(texts.updates, text, [first, close]);
  const byHand = async () => {
    dialog.close();
    await leave(again, texts.openingInstaller, "", backend.openInstaller);
    showVersion();
    showUpdates();
  };
  const help = navigator.userAgent.includes("Mac") ? texts.installerHelpMac : texts.installerHelp;
  ask(texts.updates, text, [make("p", help), button(texts.openInstaller, () => void byHand(), "main"), button(texts.tryAgain, () => void retry()), close]);
}

function askForToken() {
  const dialog = $<HTMLDialogElement>("ask");
  const message = make("p", last === "access_refused" ? texts.accessRefused : "", "message");
  const steps = make("ol");
  steps.append(...texts.accessSteps.map((step) => make("li", step)));
  steps.firstElementChild!.append(
    " ",
    button(texts.openTokenPage, () => void backend.openTokenPage().catch((e) => (message.textContent = String(e)))),
  );
  const form = make("form");
  const input = make("input");
  input.type = "password";
  input.autocomplete = "off";
  input.placeholder = texts.token;
  input.setAttribute("aria-label", texts.token);
  form.append(input, make("button", texts.saveToken, "main"));
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!input.value.trim()) return;
    try {
      const check = await backend.saveUpdateToken(input.value);
      if (check === "access_refused") message.textContent = texts.accessRefused;
      else if (typeof check === "object" && "offline" in check) message.textContent = texts.updateOffline(check.offline);
      else {
        last = check;
        input.value = "";
        showVersion();
        showUpdates();
      }
    } catch (error) {
      message.textContent = String(error);
    }
  };
  ask(texts.updates, texts.accessText, [steps, form, message, button(texts.close, () => dialog.close())]);
}
