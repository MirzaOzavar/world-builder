import { backend, type Account } from "./backend";
import { $, button, make } from "./dom";
import { texts } from "./texts";

/** The window for connecting this computer to the user's Google Drive. */
export function showDrive(account: Account, changed: (account: Account) => void) {
  const dialog = $<HTMLDialogElement>("google");
  const message = make("p", "", "message");
  message.setAttribute("role", "alert");
  const buttons = make("div", "", "buttons");
  const close = button(texts.close, () => dialog.close());
  const done = (now: Account) => {
    changed(now);
    showDrive(now, changed);
  };
  const fail = (error: unknown) => {
    message.textContent = String(error);
  };

  if (account.signed_in) {
    const out = button(texts.signOut, () => void backend.signOut().then(done, fail));
    buttons.append(close, out);
    dialog.replaceChildren(
      make("h2", texts.drive),
      make("p", texts.connectedAs(account.name)),
      make("p", texts.driveText),
      make("p", texts.signOutText),
      message,
      buttons,
    );
    if (!dialog.open) dialog.showModal();
    return;
  }

  const file = make("input");
  file.type = "file";
  file.accept = ".json,application/json";
  file.setAttribute("aria-label", texts.chooseFile);
  const signIn = button(texts.signIn, () => void start(), "main");
  const ready = () => {
    signIn.disabled = !account.registered && !file.files?.length;
  };
  file.onchange = ready;
  ready();
  const waiting = make("p");
  let running = false;
  const start = async () => {
    running = true;
    message.textContent = "";
    waiting.textContent = texts.waitingForBrowser;
    signIn.disabled = true;
    try {
      done(await backend.signIn((await file.files?.[0]?.text()) ?? null));
    } catch (error) {
      fail(error);
      ready();
    }
    running = false;
    waiting.textContent = "";
  };
  dialog.onclose = () => {
    if (running) void backend.cancelSignIn();
  };
  buttons.append(signIn, close);
  dialog.replaceChildren(
    make("h2", texts.connect),
    make("p", texts.driveText),
    make("p", account.registered ? texts.fileKnown : texts.chooseFile),
    file,
    make("p", texts.thenBrowser),
    waiting,
    message,
    buttons,
  );
  if (!dialog.open) dialog.showModal();
}
