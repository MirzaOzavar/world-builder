// What the players of a campaign know: its secrets and clues, and the sessions in
// which they were learned.
import { backend, type Opened, type Overview, type Secret } from "./backend";
import { $, ask, button, make } from "./dom";
import type { FieldsOptions } from "./fields";
import { byHeading, filterLine, type Filter } from "./filter";
import { plainText } from "./history";
import { isKnown } from "./known";
import { icon, lookOf, paint } from "./look";
import { eyeOf, mark, type MarkOptions } from "./marks";
import { leads } from "./preview";
import { texts } from "./texts";
import { offerUndo } from "./undo";
import { EVERYONE, isSeen, namesOf, NOBODY, playersOf, audienceOf, whoList, type Seen } from "./who";

type Session = NonNullable<Overview["campaign"]>["sessions"][number];

const secretsOf = (overview: Overview) => overview.campaign?.secrets ?? [];
/** Those that were not played may still be where something will be learned. */
const sessionsOf = (overview: Overview) => (overview.campaign?.sessions ?? []).filter((s) => s.progress !== "cancelled");
/** Its session can be in the trash. */
const learnedIn = (overview: Overview, record: string) => {
  const session = overview.campaign?.sessions.find((s) => s.record === record);
  return session ? texts.learnedIn(session.number) : texts.learnedOnce;
};

/** Says that the players know a text or do not, and offers to undo it. `before` is the
 * secret as it was, or only whether the text was open. */
function tell(
  name: string,
  section: string,
  before: Secret | (Seen & { learned_in?: undefined }),
  [known, session]: [known: Seen, session: string | null],
  change: MarkOptions["change"],
) {
  const undo = async () => {
    if (before.learned_in === undefined) await backend.forgetSecret(section);
    else await backend.setSecret(section, isKnown(before) ? EVERYONE : NOBODY, before.learned_in);
    await backend.showParts([[section, { open: before.open, players: before.players }]]);
  };
  change(async () => {
    await backend.setSecret(section, known, session);
    offerUndo(isSeen(known) ? texts.nowKnown(name) : texts.nowUnknown(name), () => change(undo));
  });
}

/** Says beside a text of a campaign whether the players know it. A click on one that
 * was not marked makes it a secret; later ones ask when it was learned. */
export function secretMark(name: string, item: { id: string; open: boolean }, { overview, change }: MarkOptions): HTMLElement[] {
  const now = overview();
  if (!now.campaign) return [];
  const section = item.id;
  const secret = secretsOf(now).find((s) => s.section === section);
  const label = !secret
    ? texts.makeSecret(name)
    : `${name}: ${secret.learned_in ? learnedIn(now, secret.learned_in) : isKnown(secret) ? texts.known : texts.notLearned}`;
  const element = mark(label, !!secret, icon("key"), () => {
    if (!secret) return tell(name, section, audienceOf(now, item), [NOBODY, null], change);
    askLearned(name, secret, now, change);
  });
  element.classList.add("secret");
  element.classList.toggle("learned", !!secret && isKnown(secret));
  return [element];
}

/** Asks in which session the players learned it. */
function askLearned(name: string, secret: Secret, overview: Overview, change: MarkOptions["change"]) {
  const dialog = $<HTMLDialogElement>("ask");
  const then = (work: () => Promise<unknown>) => () => {
    dialog.close();
    change(work);
  };
  const now = isKnown(secret);
  const players = playersOf(overview);
  let to = isSeen(secret) ? { open: secret.open, players: secret.players } : EVERYONE;
  const later: HTMLButtonElement[] = [];
  const choice = (text: string, known: boolean, session: string | null) => {
    const element = button(text, () => {
      dialog.close();
      tell(name, secret.section, secret, [known ? to : NOBODY, session], change);
    });
    if (known) later.push(element);
    element.setAttribute("aria-pressed", String(now === known && secret.learned_in === session));
    return element;
  };
  const list = make("div", "", "learned-in");
  list.append(
    choice(texts.notLearned, false, null),
    choice(texts.known, true, null),
    ...sessionsOf(overview).map((s) => choice(`${texts.session(s.number)}: ${s.name}`, true, s.record)),
  );
  // Who it is comes first, since a click on the session ends the question.
  const who = whoList(players ?? [], to, (chosen) => {
    to = chosen;
    later.forEach((b) => (b.disabled = !isSeen(to)));
  });
  ask(texts.whenLearned(name), texts.whenLearnedText, [
    ...(players ? [who.element] : []),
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
  const some = namesOf(secret, playersOf(options.overview()));
  const item = paint(make("li"), lookOf(record.id));
  const head = make("div", "", "head");
  const name = leads(record.id, button("", () => options.openRecord(record.id), "name"));
  name.append(make("strong", record.name), ...(title ? [make("span", title)] : []), ...(some ? [make("small", texts.who.only(some))] : []));
  const seen = eyeOf(title || record.name, { id: section, open }, options);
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
  const text = isKnown(secret) ? texts.change : texts.learnedWhen;
  return button(text, () => askLearned(name, secret, options.overview(), options.change));
}

/** What is open to the players besides the secrets, to be changed from here. */
function openedList(opened: Opened[], secrets: Secret[], { openRecord, show, overview }: PageOptions): HTMLElement[] {
  const marked = new Set(secrets.map((s) => s.section));
  const all = opened.map((o) => ({ ...o, others: o.texts.filter((t) => !marked.has(t.section)) }));
  const leadTo = ({ id, name }: Opened["record"]) => leads(id, button(name, () => openRecord(id)));
  const onlyFor = (section: string) => {
    const some = namesOf({ open: false, players: overview().campaign?.shown_to[section] ?? [] }, playersOf(overview()));
    return some && ` (${texts.who.only(some)})`;
  };
  const rows = all
    .filter((o) => o.others.length || o.pictures)
    .map(({ record, others, pictures }) => {
      const item = paint(make("li"), lookOf(record.id));
      const head = make("div", "", "head");
      const name = leadTo({ ...record, name: "" });
      name.className = "name";
      const what = [...others.map((t) => `${t.title}${onlyFor(t.section)}`), ...(pictures ? [texts.openPictures(pictures)] : [])];
      name.append(make("strong", record.name), make("span", what.filter(Boolean).join(", ")));
      head.append(name, button(texts.change, () => show(record.id)));
      const said = plainText(others[0]?.text ?? "");
      item.append(head, ...(said ? [make("p", said)] : []));
      return item;
    });
  // A pin or another name is enough for that.
  const named = all.filter((o) => !o.texts.length && !o.pictures);
  const only = make("details", "", "only-names");
  const names = make("div");
  names.append(...named.map(({ record }) => paint(leadTo(record), lookOf(record.id))));
  only.append(make("summary", texts.onlyNames(named.length)), names);
  return [...(rows.length ? [make("h2", texts.openToPlayers(rows.length)), listOf(rows)] : []), ...(named.length ? [only] : [])];
}

type PageOptions = ListOptions & { /** Asks what players see of a record. */ show: (record: string) => void };

/** First what the players do not know yet, then what they learned, the latest session
 * first, then what else is open to them. */
export function secretsPage(overview: Overview, allOpened: Opened[], filter: Filter, options: PageOptions): HTMLElement[] {
  const all = secretsOf(overview);
  const about = new Set([...all.map((s) => s.record.id), ...allOpened.map((o) => o.record.id)]);
  filter.show(backend.openPlace() ?? "", [byHeading(overview, [...about].map((id) => [id, id]))]);
  const secrets = all.filter((s) => filter.passes(s.record.id));
  const opened = allOpened.filter((o) => filter.passes(o.record.id));
  const title = make("h1", texts.playersKnow);
  const others = openedList(opened, secrets, options);
  if (!all.length) return [title, make("p", texts.noSecrets), filterLine(filter), ...others];
  if (!secrets.length) return [title, make("p", texts.playersKnowText), filterLine(filter), ...(others.length ? others : [make("p", texts.filter.nothing)])];
  const group = (heading: string, of: Secret[], open?: Session) => {
    if (!of.length) return [];
    const head = make("h2");
    head.append(open ? leads(open.record, button(heading, () => options.openRecord(open.record))) : heading);
    return [head, listOf(of.map((s) => row(s, options, learnedButton(s, options))))];
  };
  const waiting = secrets.filter((s) => !isKnown(s));
  const sessions = overview.campaign?.sessions ?? [];
  const lost = secrets.filter((s) => s.learned_in && !sessions.some((n) => n.record === s.learned_in));
  return [
    title,
    make("p", texts.playersKnowText),
    filterLine(filter),
    ...(waiting.length ? group(texts.notYetLearned(waiting.length), waiting) : [make("p", texts.allLearned)]),
    ...sessions.flatMap((s) =>
      group(`${texts.session(s.number)}: ${s.name}`, secrets.filter((x) => x.learned_in === s.record), s),
    ),
    ...group(texts.knownAnyway, secrets.filter((s) => isKnown(s) && !s.learned_in)),
    ...group(texts.learnedOnce, lost),
    ...others,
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
    button(text, () => tell(secret.title || secret.record.name, secret.section, secret, [to !== null ? EVERYONE : NOBODY, to], options.change));
  const learned = secrets.filter((s) => s.learned_in === record);
  const waiting = secrets.filter((s) => !isKnown(s));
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
