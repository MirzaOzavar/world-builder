// Going back: to an earlier text of a page, or to a backup of everything.
import { backend, type Overview, type Page } from "./backend";
import { $, ask, button, make } from "./dom";
import { asText } from "./fields";
import { withoutTables } from "./plain-tables";
import { texts } from "./texts";

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });
const close = () => $<HTMLDialogElement>("ask").close();

/** Text without the marks of the stored form. */
export const plainText = (text: string) => withoutTables(text).replace(/\]\(record:[^)]*\)|[[*#]/g, "");

export async function showHistory(
  page: Page,
  overview: Overview,
  change: (work: () => Promise<unknown>) => void,
) {
  const versions = await backend.versions(page.id);
  const rows = versions.map((version) => {
    const row = make("div", "", "row version");
    const what = make("div", "", "what");
    const where = version.here ? texts.thisComputer : texts.otherComputer;
    what.append(
      make("strong", version.title),
      make("small", `${date.format(version.at)}, ${where}`),
      make("p", plainText(asText(version.content, overview))),
    );
    const back = button(texts.goBack, () => {
      close();
      change(() => backend.useVersion(version.section, version.content));
    });
    row.append(what, back);
    return row;
  });
  ask(texts.history, rows.length ? texts.historyText : texts.historyEmpty, [...rows, button(texts.close, close)]);
}

/** Says that the data was damaged, and what is there now. */
export function showRecovered({ backup, kept_in }: { backup: number | null; kept_in: string }) {
  const what = backup === null ? texts.recoveredEmpty : texts.recoveredFrom(date.format(backup));
  ask(texts.recovered, what, [
    make("p", texts.recoveredRest),
    make("p", texts.recoveredKept(kept_in)),
    button(texts.close, close),
  ]);
}

/** The time here, in words that every system takes for the name of a file. */
export function timeForFiles(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString();
  return local.slice(0, 19).replace("T", " ").replaceAll(":", ".");
}

/** Saves everything as files, and tells where. */
export async function saveAsFiles() {
  ask(texts.exporting, "", []);
  try {
    const folder = await backend.export(timeForFiles());
    ask(texts.exported, folder, [button(texts.close, close)]);
  } catch (error) {
    close();
    throw error;
  }
}

/** `run` shows errors, `returned` shows what is there after going back. */
export async function showBackups(run: (work: Promise<unknown>) => void, returned: () => Promise<void>) {
  const backups = await backend.backups();
  const rows = backups.map((backup) => {
    const row = make("div", "", "row");
    const what = make("span", texts.backupKinds[backup.kind]);
    what.append(make("small", date.format(backup.at)));
    const back = async () => {
      // Stays until it is done, so that nobody writes into what is replaced.
      ask(texts.returning, "", []);
      try {
        await backend.returnToBackup(backup.name);
        await returned();
      } finally {
        close();
      }
    };
    const confirm = () =>
      ask(texts.returnTitle(date.format(backup.at)), texts.returnText, [
        button(texts.goBack, () => run(back())),
        button(texts.cancel, () => run(showBackups(run, returned))),
      ]);
    row.append(what, button(texts.goBack, confirm));
    return row;
  });
  const now = button(texts.backUpNow, () => run(backend.backUpNow().then(() => showBackups(run, returned))));
  const files = make("p", texts.exportText);
  ask(texts.backups, rows.length ? texts.backupsText : texts.backupsEmpty, [
    ...rows,
    now,
    files,
    button(texts.exportNow, () => run(saveAsFiles())),
    button(texts.close, close),
  ]);
}
