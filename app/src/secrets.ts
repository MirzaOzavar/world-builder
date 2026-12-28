// What the players of a campaign know: its secrets and clues, and the sessions in
// which they were learned.
import { backend, type Overview, type Secret } from "./backend";
import { $, ask, button, make } from "./dom";
import type { FieldsOptions } from "./fields";
import { plainText } from "./history";
import { icon, lookOf, paint } from "./look";
import { eye, mark, type MarkOptions } from "./marks";
import { leads } from "./preview";
import { texts } from "./texts";

type Session = NonNullable<Overview["campaign"]>["sessions"][number];

const secretsOf = (overview: Overview) => overview.campaign?.secrets ?? [];
/** Those that were not played may still be where something will be learned. */
const sessionsOf = (overview: Overview) => (overview.campaign?.sessions ?? []).filter((s) => s.progress !== "cancelled");
/** Its session can be in the trash. */
const learnedIn = (overview: Overview, record: string) => {
  const session = overview.campaign?.sessions.find((s) => s.record === record);
  return session ? texts.learnedIn(session.number) : texts.learnedOnce;
};

/** Says beside a text of a campaign whether the players know it. A click on one that
 * was not marked makes it a secret; later ones ask when it was learned. */
export function secretMark(name: string, section: string, { overview, change }: MarkOptions): HTMLElement[] {
  const now = overview();
  if (!now.campaign) return [];
  const secret = secretsOf(now).find((s) => s.section === section);
  const label = !secret
    ? texts.makeSecret(name)
    : `${name}: ${secret.learned_in ? learnedIn(now, secret.learned_in) : texts.notLearned}`;
  const element = mark(label, !!secret, icon("key"), () => {
    if (!secret) return change(() => backend.setSecret(section, null));
    askLearned(name, secret, now, change);
  });
  element.classList.add("secret");
  element.classList.toggle("learned", !!secret?.learned_in);
  return [element];
}

/** Asks in which session the players learned it. */
function askLearned(name: string, secret: Secret, overview: Overview, change: MarkOptions["change"]) {
  const dialog = $<HTMLDialogElement>("ask");
  const then = (work: () => Promise<unknown>) => () => {
    dialog.close();
    change(work);
  };
  const choice = (text: string, session: string | null) => {
    const element = button(text, then(() => backend.setSecret(secret.section, session)));
    element.setAttribute("aria-pressed", String(secret.learned_in === session));
    return element;
  };
  const list = make("div", "", "learned-in");
  list.append(
    choice(texts.notLearned, null),
    ...sessionsOf(overview).map((s) => choice(`${texts.session(s.number)}: ${s.name}`, s.record)),
  );
  ask(texts.whenLearned(name), "", [
    list,
    button(texts.noSecret, then(() => backend.forgetSecret(secret.section))),
    button(texts.cancel, () => dialog.close()),
  ]);
}

// ---- lists --------------------------------------------------------------------------------

type ListOptions = MarkOptions & { openRecord: (id: string) => void };

/** One secret or clue, with what it says. `action` is what is done with it here. */
function row(secret: Secret, options: ListOptions, ...action: HTMLElement[]): HTMLElement {
  const { record, section, title, text, open } = secret;
  const item = paint(make("li"), lookOf(record.id));
  const head = make("div", "", "head");
  const name = leads(record.id, button("", () => options.openRecord(record.id), "name"));
  name.append(make("strong", record.name), ...(title ? [make("span", title)] : []));
  const seen = eye(title || record.name, open, (to) => options.change(() => backend.setOpen(section, to)));
  head.append(name, ...action, seen);
  const said = plainText(text);
  item.append(head, ...(said ? [make("p", said)] : []));
  return item;
}

const listOf = (rows: HTMLElement[]) => {
  const list = make("ul", "", "secrets");
  list.append(...rows);
  return list;
};

function learnedButton(secret: Secret, options: ListOptions) {
  const name = secret.title || secret.record.name;
  const text = secret.learned_in ? texts.change : texts.learnedWhen;
  return button(text, () => askLearned(name, secret, options.overview(), options.change));
}

/** All of them: first what the players do not know yet, then what they learned, the
 * latest session first. */
export function secretsPage(overview: Overview, options: ListOptions): HTMLElement[] {
  const secrets = secretsOf(overview);
  const title = make("h1", texts.playersKnow);
  if (!secrets.length) return [title, make("p", texts.noSecrets)];
  const group = (heading: string, of: Secret[], open?: Session) => {
    if (!of.length) return [];
    const head = make("h2");
    head.append(open ? leads(open.record, button(heading, () => options.openRecord(open.record))) : heading);
    return [head, listOf(of.map((s) => row(s, options, learnedButton(s, options))))];
  };
  const waiting = secrets.filter((s) => !s.learned_in);
  const sessions = overview.campaign?.sessions ?? [];
  const lost = secrets.filter((s) => s.learned_in && !sessions.some((n) => n.record === s.learned_in));
  return [
    title,
    make("p", texts.playersKnowText),
    ...(waiting.length ? group(texts.notYetLearned(waiting.length), waiting) : [make("p", texts.allLearned)]),
    ...sessions.flatMap((s) =>
      group(`${texts.session(s.number)}: ${s.name}`, secrets.filter((x) => x.learned_in === s.record), s),
    ),
    ...group(texts.learnedOnce, lost),
  ];
}

/** On the page of a session: what the players learned in it, and what they could still
 * learn. What is about somebody or something in the session comes first. */
export function secretsOfSession(record: string, inSession: string[], options: FieldsOptions): HTMLElement[] {
  const overview = options.overview();
  const session = overview.campaign?.sessions.find((s) => s.record === record);
  const secrets = secretsOf(overview);
  if (!session || !secrets.length) return [];
  const set = (secret: Secret, to: string | null, text: string) =>
    button(text, () => options.change(() => backend.setSecret(secret.section, to)));
  const learned = secrets.filter((s) => s.learned_in === record);
  const waiting = secrets.filter((s) => !s.learned_in);
  const about = new Set([...inSession, ...session.stops.map((s) => s.record)]);
  const [near, others] = [waiting.filter((s) => about.has(s.record.id)), waiting.filter((s) => !about.has(s.record.id))];
  const rows = (of: Secret[]) => listOf(of.map((s) => row(s, options, set(s, record, texts.learnedHere))));
  const area = make("section", "", "journey knowledge");
  const head = make("div", "", "head");
  head.append(make("h2", texts.playersKnow));
  area.append(head);
  if (learned.length) {
    area.append(make("h3", texts.learnedNow), listOf(learned.map((s) => row(s, options, set(s, null, texts.notHere)))));
  }
  if (near.length) area.append(make("h3", texts.couldLearn), rows(near));
  if (others.length) {
    const more = make("details");
    more.append(make("summary", texts.otherSecrets(others.length)), rows(others));
    area.append(more);
  }
  if (!waiting.length) area.append(make("p", texts.allLearned));
  return [area];
}
