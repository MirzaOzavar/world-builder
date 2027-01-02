import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Seen } from "./who";

export type Named = { id: string; name: string };
/** Whether players may see it, whether it is marked "not decided yet", and
 * whether the open campaign says something else than its world. */
export type Marks = { open: boolean; undecided: boolean; differs: boolean; details: Details };
/** What is said about a text, link, name or date besides its content. */
export type Details = {
  truth: "true" | "rumor" | "false";
  believed_by: string;
  from: When["from"];
  to: When["from"];
  note: string;
};
/** Records and links that were read out of files. Templates, categories, fields and
 * relations are named by the keys of the ready ones. */
export type Draft = {
  records: {
    id: string;
    name: string;
    template: string | null;
    category: string | null;
    other_names: string[];
    fields: [string, Content][];
    /** Title and Markdown. */
    sections: [string, string][];
    /** The title of a section, and the tab it stands on. */
    tabs?: [string, string][];
  }[];
  links: { from: string; relation: string; to: string }[];
};
/** How a record stands between a campaign and its world. Nothing is said of what
 * is simply there. */
export type Standing = "from" | "not_yet" | "own" | "differs" | null;
/** `picture` is the file of the first picture on its page. */
export type RecordRow = Named & { standing: Standing; template: string | null; species: string | null; picture: string | null };
/** `key` tells which ready one it was, whatever it is called now. */
export type TemplateRow = Named & { key: string | null };
export type World = Named & { campaigns: Named[]; deleted_campaigns: Named[] };
/** What disappears with a world or campaign, and the records that stay in the world. */
export type GoesWith = Record<"records" | "maps" | "campaigns" | "sessions" | "combats" | "stay", number>;
export type Mode = "keep_differences" | "change_world" | "separate_copy";
export type Progress = "planned" | "happened" | "cancelled";
export type Session = { id: string; number: number; played_on: string | null; progress: Progress };
export type Campaign = {
  world: Named;
  mode: Mode;
  /** The type of link that puts something in a session. */
  session_link: string | null;
  /** The latest first. */
  sessions: (Session & { record: string; name: string; stops: Stop[] })[];
  secrets: Secret[];
  /** The characters of the players. */
  players: Named[];
  /** What only some of them see, with who they are. */
  shown_to: Record<string, string[]>;
};
/** A text that the players do not know at first. `learned_in` is the page of the
 * session in which they learned it. They also know it if it is open to them, or some of them
 * know it if it is open to these. */
export type Secret = { section: string; record: Named; title: string; text: string; open: boolean; players: string[]; learned_in: string | null };
/** What players see of a record besides its name, with the beginning of its texts. */
export type Opened = { record: Named; texts: { section: string; title: string; text: string }[]; pictures: number };
/** Where the party came during a session. `record` is that of the place. */
export type Stop = Named & { record: string };
/** A fight in the list of them. */
export type CombatRow = Named & { round: number; players: number; enemies: number };
export type Condition = { name: string; round: number; level: number | null };
/** `number` is its place among enemies that were added together. */
export type Fighter = Named & {
  part: "player" | "enemy" | "lair";
  record: string | null;
  /** What it is: a ready creature, or one of the user, which may be gone by now. */
  creature: string | null;
  number: number | null;
  initiative: number | null;
  armor: number | null;
  hp: number | null;
  max_hp: number | null;
  temp_hp: number;
  conditions: Condition[];
};
/** `players` are the player characters who are not in it. */
export type Combat = Named & { round: number; turn: string | null; fighters: Fighter[]; players: Named[];
  /** Its record, if it is on the timeline, and whether this step put it there. */
  event: string | null; told: boolean };
/** Something an enemy can be. `text` has a line for each ability or action. */
export type Creature = Named & {
  about: string;
  armor: number | null;
  hp: number | null;
  /** What it adds to its initiative. */
  initiative: number | null;
  challenge: string;
  text: string;
};
/** What an enemy begins with when it is such a creature. */
export type Known = { creature: string; name: string; armor: number | null; hp: number | null };
export type FighterChange =
  | { what: "name" | "add_condition" | "remove_condition"; to: string }
  | { what: "creature"; to: string | null }
  | { what: "initiative" | "armor" | "hp" | "max_hp"; to: number | null }
  | { what: "temp_hp" | "hurt" | "heal"; to: number }
  | { what: "level"; to: [string, number] };
export type CombatStep =
  | { do: "look" | "next_turn" | "previous_turn" | "start_over" }
  | { do: "rename" | "add_lair"; name: string }
  | { do: "add_players"; records: string[] }
  | { do: "add_enemies"; count: number }
  | { do: "add_known"; known: Known; count: number }
  | { do: "change"; fighter: string; change: FighterChange }
  | { do: "move"; fighter: string; after: string | null }
  | { do: "remove" | "bring_back"; fighter: string }
  | { do: "tell" };
/** One of the steps that a session is planned in. `level` is how far it stands under
 * those before it. */
/** `written` is the name with its links to records. */
export type PlanStep = Named & { written: string; text: string; level: number; progress: Progress };
export type CardKind = "person" | "place" | "item" | "encounter" | "clue" | "other";
/** Somebody or something the party may meet in a session. Without a record or combat it
 * is only there. `says` is how the text of its page begins. */
export type PlanCard = Named & {
  /** Without one it is for the whole session. */
  step: string | null;
  what: CardKind;
  about: string;
  record: string | null;
  says: string;
  combat: { id: string; players: number; enemies: number; round: number } | null;
};
/** A line about what happened, and when it was written. */
export type Happening = { id: string; step: string | null; text: string; written: number };
/** `session` is the record of the session. */
export type Plan = { session: string; steps: PlanStep[]; cards: PlanCard[]; happenings: Happening[] };
export type PlanAct =
  | { do: "look" }
  | { do: "add_steps"; after: string | null; steps: [name: string, level: number][] }
  | { do: "change_step"; step: string; change: { what: "name" | "text"; to: string } | { what: "progress"; to: Progress } }
  | { do: "move_step"; step: string; after: string | null }
  | { do: "set_level"; step: string; level: number }
  | { do: "delete_step"; step: string }
  | { do: "add_card"; step: string | null; card: { add: "named"; to: [CardKind, string] } | { add: "record" | "combat"; to: string } }
  | { do: "change_card"; card: string; change: { what: "name" | "about" | "record"; to: string } | { what: "kind"; to: CardKind } | { what: "step"; to: string | null } }
  | { do: "add_happening"; step: string | null; text: string }
  | { do: "change_happening"; happening: string; text: string }
  | { do: "remove"; id: string }
  | { do: "bring_back"; ids: string[] };
/** A record's place on the timeline. */
export type EventView = Marks & { id: string; when: When; progress: Progress; source: Source | null };
/** What wrote an event down, if it was not the user. */
export type Source = { by: "party" | "day" } | { by: "combat"; combat: string } | { by: "line"; happening: string };
/** A line of what happened in a session, which is not on the timeline. */
export type WaitingLine = { id: string; text: string; session: string; session_name: string };
/** In order, those without a date last. `outside` are records with a date that
 * the calendar does not have. */
export type Timeline = {
  events: (EventView & { record: string; name: string; standing: Standing })[];
  outside: Named[];
  waiting: WaitingLine[];
};
/** What does not fit together, as in the core. `dates` and `lives` begin with that of `about`. */
export type Clash =
  | "ends_first" | "two_beginnings" | "two_ends" | "alive_after_end" | "two_ages" | "age_and_birth"
  | "parent_is_younger" | "parent_is_too_young" | "parent_was_gone" | "ages_of_parent"
  | "event_after_end" | "event_before_beginning" | "place_was_gone" | "place_was_not_there"
  | "born_before_place" | "outside_of_whole" | "never_together" | "link_before_beginning" | "link_after_end"
  | "still_leads" | "made_before_maker" | "circle_of_parents" | "circle_of_places"
  | "two_rulers" | "friend_and_enemy" | "three_parents" | "two_birthplaces";
export type Contradiction = {
  clash: Clash;
  about: Named;
  others: Named[];
  dates: { from: When["from"]; to: When["to"]; about: boolean }[];
  years: number[];
  link: string;
  lives: [boolean, boolean];
};
/** With how many records had something to compare, and templates that lack fields for dates. */
export type Compared = {
  found: Contradiction[];
  beginnings: number;
  ends: number;
  events: number;
  ages: number;
  without_fields: string[];
};
/** A date that a text tells and no field has yet. Nothing is written before the user approves it. */
export type Offer = {
  record: Named;
  fact: "begins" | "ends" | "dead" | "happened";
  lives: boolean;
  when: When | null;
  /** The youngest and the oldest age that the date was counted from. */
  ages: [number, number] | null;
  passage: string;
  /** The event whose name says it. */
  read_in: Named | null;
};
export type Offers = { offers: Offer[]; year: number | null; without_year: number; in_world: number };
/** Something the campaign could make part of its world. */
export type Proposal = {
  seal: string;
  record: Named;
  change: "new" | "edit" | "remove";
  kind: Deleted["kind"];
  title: string;
  before: string;
  after: string;
  world_changed_since: boolean;
  also_changes: Named[];
};
/** The name of a pin in large letters over the map. `size` is the height of the letters in
 * ten-thousandths of the longer side of the map. `curve` goes from -100 to 100, a half circle
 * with its ends or its middle up, `turn` is in degrees, and `spacing` in percent of `size`.
 * `dx` and `dy` lead from the place of the pin to the middle of the name. With `alone` the
 * pin itself is not shown. */
export type Lettering = { size: number; curve: number; turn: number; spacing: number; kind: string; dx: number; dy: number; alone: boolean };
/** `from_zoom` is the zoom, in percent of the fitted map, from which it is shown, and
 * `size` how large what stands there is, in percent of the usual size. */
export type Pin = {
  id: string;
  label: string;
  x: number;
  y: number;
  open: boolean;
  record: string | null;
  template: string | null;
  note: string;
  icon: string;
  color: string;
  from_zoom: number;
  size: number;
  style: string | null;
  lettering: Lettering | null;
};
/** A road between two pins. `points` lead from one to the other, and are measured like
 * the place of a pin. An automatic one was made with a whole network, and the user has
 * not named it. A draft is only on the screen. `style` is its own look in 3D, as that of
 * a pin. */
export type Road = { id: string; label: string; from: string; to: string; points: [number, number][]; automatic: boolean; joints?: [number, number][] | null; open: boolean; style?: string | null; draft?: "taken" | "left" };
type RoadPart<K extends keyof Road> = Pick<Road, K>[];
export type RoadChanges = { add?: RoadPart<"from" | "to" | "points">; lead?: RoadPart<"id" | "points">; remove?: string[]; bringBack?: string[] };
export type PinLook = { title: string | null; note: string; icon: string; color: string; from_zoom: number; size: number };
/** `colors` is the file with what is painted, if anything is. */
export type PoliticalView = Named & { colors: string | null; open: boolean };
/** `size` is how wide and high the land on it is, in thousandths of a mile, and
 * `pin_size` how large all of its pins are, in percent of the usual size.
 * `styles` is its own look in 3D, if it has one: see styles.ts. `painted` is the file with
 * the parts of it that look different: see regions.ts.
 * `relief` is the file with its heights, if the user corrected them, and `coast` the
 * one with its land and water, if there is a clean map. `political` are those painted
 * over it. */
export type MapView = Named & { record: string; image: string; relief: string | null; coast: string | null; size: [number, number] | null; pin_size: number; styles: Record<string, string> | null; painted: string | null; political: PoliticalView[]; open: boolean; pins: Pin[]; roads: Road[]; party: PartyView | null };
/** A campaign that sees the maps of its world, and those that both have. */
export type MapPartner = Named & { maps: Named[] };
export type MatchPart = "picture" | "heights" | "forests" | "water" | "roads" | "pins" | "political" | "looks";
/** `mixed` is the file with the heights of one map and the forests of the other, if only one
 * of these is wanted. */
export type MatchWish = { campaign: string; map: string; to_world: boolean; parts: MatchPart[]; mixed: string | null };
/** `accepted` is what the campaign only proposed until then. */
export type Counts = { added: number; changed: number; removed: number; accepted: number };
/** What would become of a map that is made like another one, which is `from`. */
export type Matched = {
  seal: string;
  before: MapView;
  after: MapView;
  from: MapView;
  counts: Partial<Record<MatchPart, Counts>>;
  /** Pins that only the campaign has after all. */
  stay: string[];
  others: Named[];
};
/** Where the party of the open campaign is on a map, measured like the place of a pin, and
 * when it was put there, in milliseconds since 1970. */
export type PartyView = { x: number; y: number; moved: number; hidden: boolean; open: boolean };
/** Which day it was, and the planned events whose day came. */
export type Passed = { before: Today | null; came: string[] };
/** Where the party was, what the days brought, and the record of its arrival. */
export type Travelled = [PartyView | null, Passed, string | null];
/** What to write on the timeline when the party is there. `place` is its record. */
export type Arrival = { name: string; place: string | null };
/** `own` ones are of the open campaign. `records` are those directly in it. `key`
 * tells which category of a new world it was, whatever it is called now.
 * Categories come in the order of the tree. */
export type Category = Named & { key: string | null; parent: string | null; depth: number; own: boolean; records: string[] };
/** Whether the other computers have what was written here. */
export type Sent = { unsent: number; others_have_everything: boolean };
export type Overview = Sent & {
  /** The same as long as nothing was written. */
  revision: string;
  name: string;
  /** Set when a campaign is open and not its world. */
  campaign: Campaign | null;
  records: RecordRow[];
  maps: MapView[];
  categories: Category[];
  templates: TemplateRow[];
  /** The field for the species of a character, unless the user deleted it, and the list. */
  species: { field: string; listed: string[] } | null;
  /** The same for the languages that a character knows. */
  languages: { field: string; listed: string[] } | null;
  misses_languages: boolean;
  /** Types of links; `inverse` is the name from the other side. */
  relations: (Named & { inverse: string })[];
  calendar: Calendar;
  week: Week;
  /** Which day it is in the open world or campaign, if the user said so. */
  today: Today | null;
  /** What is on the timeline today or soon, the nearest first. */
  near: Near[];
  /** How many quick notes wait to be filed. */
  notes: number;
  /** Records with a star. */
  starred: string[];
};
export type Touched = { record: string; name: string };
/** What is touched when a record is gone, in the order of `depends.ts` in the core. */
export type Depends = {
  /** Steps of sessions that are not played yet. Without a step it is the whole session. */
  plans: { session: string; number: number; step: string | null; name: string; under: string; alone: boolean }[];
  /** With their identity and name. */
  fights: [string, string][];
  without: (Touched & { lost: "leader" | "ruler" | "owner" | "headquarters" | "place" | "whole"; members: Touched[] })[];
  residents: Touched[];
  members: Touched[];
  worshippers: Touched[];
  /** `here` is set for what is written on its own page. */
  secrets: (Touched & { section: string; title: string; text: string; here: boolean })[];
  quests: (Touched & { label: string; text: string })[];
  coming: (Touched & { when: When; days: number | null })[];
  close: (Touched & { label: string })[];
  others: (Touched & { label: string })[];
};
/** What a character has one or several of, from a list of the world. */
export type WordList = "species" | "languages";
/** `like` is the one of the list that is probably meant. */
export type ListWord = { name: string; records: Named[]; like: string | null };
/** `written` are on pages but not on the list, and `pages` are about one that is not on it. */
/** A species or a language that a text tells of a character. `read_in` is the page that
 * says it, if it is not the character's own. */
export type WordFind = { record: Named; word: string; listed: boolean; passage: string; read_in: Named | null };
export type WordListPage = { field: string | null; listed: ListWord[]; written: ListWord[]; pages: string[] };
export type Calendar = { name: string; days: number }[];
/** Without names there are no weekdays. `first` is the one of the first day of the year 1. */
export type Week = { days: string[]; first: number };
export type Hour = "morning" | "day" | "evening" | "night";
export type Today = { date: { year: number; month: number; day: number }; hour: Hour | null };
/** `days` is 0 for what is today or going on. */
export type Near = { record: string; name: string; days: number };
/** What players have instead of the categories, whose names can be secrets. */
export type Heading =
  | "player_characters"
  | "characters"
  | "places"
  | "nations"
  | "organizations"
  | "peoples"
  | "nature"
  | "history"
  | "quests"
  | "handouts"
  | "knowledge"
  | "beliefs"
  | "military"
  | "others";
/** Where players find a page. `chosen` was chosen by hand in what is open, `asks` is set when
 * the heading could give something away, and `offered` comes first when it is shown. */
export type FoundUnder = { now: Heading; chosen: Heading | null; asks: boolean; offered: Heading };
/** No heading is empty. They come in the order in which players see them. */
export type ForPlayers = Pick<Overview, "records" | "maps" | "calendar" | "week" | "today" | "near"> & {
  headings: { key: Heading; records: string[] }[];
};
export type FieldKind =
  | { type: "text" | "number" | "yes_no" | "date" }
  | { type: "choice"; options: string[] }
  | { type: "records"; relation: string; inverse: boolean };
export type TemplateField = Named & { expects: FieldKind };
/** `used` counts the records that have it. */
export type Template = Named & { fields: TemplateField[]; used: number };
export type Note = { id: string; text: string; at: number };
export type Gap = { record: string; name: string; undecided: string[]; empty: string[]; only_a_name: boolean };
/** Words to look for. `whole` are not inside a longer word; with `any_case` capital and
 * small letters are the same. */
export type Wanted = { words: string; whole: boolean; any_case: boolean };
/** A place where they stand. `number` is its place in the item, `seen` how that was. */
export type Passage = {
  item: string;
  number: number;
  seen: string;
  kind: Deleted["kind"];
  is_name: boolean;
  page: Named | null;
  title: string;
  campaign: Named | null;
  before: string;
  found: string;
  after: string;
};
export type Deleted = Named & { kind: "campaign" | "record" | "section" | "category" | "pin" | "note" | "template" | "field" | "relation" | "link" | "map" | "political_map" | "road" | "name" | "event" | "picture" | "combat" | "fighter" | "creature" | "step" | "card" | "happening" | "world" | "random_table"; at: number };
/** A list of the user from which one entry is taken by chance, one on each line. What it
 * `gives` is a key of `GIVES` in random/tables.ts, and `people` who has such names. */
export type RandomTable = { id: string; name: string; gives: string; people: string; entries: string };
export type When = {
  from: { year: number; month: number | null; day: number | null } | null;
  to: When["from"];
  certainty: "exact" | "estimated" | "unknown";
  order: number;
  words: string;
  elsewhere: string;
};
export type Content =
  | { type: "text"; value: string }
  | { type: "number"; value: string }
  | { type: "yes_no"; value: boolean }
  | { type: "date"; value: When };
export type OtherName = Marks & { id: string; name: string };
export type Picture = Marks & { id: string; image: string; caption: string };
export type Section = Marks & { id: string; tab: string; title: string; content: Content };
/** An earlier text. `here` means it was written on this computer. */
export type Version = { section: string; title: string; content: Content; at: number; here: boolean };
/** The copy that was made for a player. */
export type ForPlayer = {
  /** Opens the copy. */
  key: string;
  records: number;
  maps: number;
  pictures: number;
  /** Files that are not on this computer. */
  missing: number;
  /** Hidden pages whose names stand in texts that are open. */
  named: string[];
  /** An address of this computer, or a file. */
  at: string;
};
export type Backup = { name: string; kind: "full" | "this_computer" | "other_computer" | "before_return"; at: number };
/** What was taken back or done again. `name` is how it is called now. */
export type Moved = {
  id: string;
  kind: Deleted["kind"] | "calendar" | "session" | "stop" | "secret" | "shown_to" | "heading" | "membership" | "star" | "party" | "today" | "difference";
  name: string;
  /** Whether it is in the trash now, or came from there. */
  deleted: boolean;
  came_back: boolean;
  /** How many of the same kind went with it. */
  others: number;
  /** Not if all of it was changed elsewhere since, and some of it may stay for that. */
  done: boolean;
  some_stays: boolean;
};
/** Whether a record is in a category, or shall be. */
export type Filed = { record: string; category: string; member: boolean };
export type LinkRow = Named & Marks & { label: string; record: string };
export type Field = Named & {
  expects: { type: "text" | "number" | "yes_no" | "date" | "records" } | { type: "choice"; options: string[] };
  values: (Marks & { id: string; content: Content })[];
  links: LinkRow[];
};
/** Something that is written on a map. Its middle is measured like the place of a pin,
 * its size in millionths of the height of the picture. `sure` is from 0 to 1. */
export type Written = { text: string; sure: number; x: number; y: number; length: number; height: number };
/** Where something is written on a map, in parts of its width and height. `length` and
 * `height` are parts of its height, and `along` is the direction of reading. */
export type Writing = { x: number; y: number; along: [number, number]; length: number; height: number };
export type Page = Named & {
  standing: Standing;
  /** Its places in campaigns. */
  roles: string[];
  /** Whether it may be put in categories of the world from here. */
  in_world_categories: boolean;
  session: Session | null;
  event: EventView | null;
  template: string | null;
  /** Players get neither template nor categories. */
  categories: string[];
  heading: FoundUnder;
  names: OtherName[];
  pictures: Picture[];
  fields: Field[];
  sections: Section[];
  links: LinkRow[];
  linked_from: Named[];
  /** Set when it is the page of a place, which has tabs. */
  place: PlaceTabs | null;
};
/** What a place has beside its main tab. `notes` and `secrets` are sections. */
export type PlaceTabs = {
  parents: Named[];
  people: LinkRow[];
  places: LinkRow[];
  events: Timeline["events"];
  notes: string[];
  secrets: string[];
  maps: Named[];
};
/** A link as a line of the network. `name` is what `from` says of it, and `inverse` what
 * `to` does. `key` tells which ready type it is of, whatever that is called now. */
export type Tie = { id: string; from: string; to: string; key: string | null; name: string; inverse: string; details: Details };
/** What the random generator has to know about the characters and texts of a world. */
export type Folk = { species: [record: string, name: string][]; women: string[]; men: string[]; dead: string[]; known: boolean[] };
/** Something that the search found. */
export type Found = {
  kind: "record" | "combat" | "creature" | "category" | "campaign" | "note" | "step" | "random_table";
  id: string;
  name: string;
  /** The part of a page that fits best, with its title. */
  item: string | null;
  title: string;
  text: string;
  /** The words that were found, as they are written. */
  words: string[];
  /** What has the words that are not on the page itself. */
  through: { by: "category" | "linked" | "says"; name: string }[];
  /** Typed words that it does not have. Only when nothing has them all. */
  missing: string[];
  /** The campaign it is in, if that is not the open one. */
  campaign: Named | null;
};
export type Side = { device_name: string; last_update: number; changed_items: number };
export type Question = { this: Side; other: Side; changed_on_both: string[] };
export type Account = { registered: boolean; signed_in: boolean; name: string };
export type Phase =
  | "not_connected"
  | "working"
  | "done"
  | "offline"
  | "sign_in"
  | "ask"
  | "wait_for_others"
  | "update_required"
  | "cloud_full"
  | "problem";
export type Sync = {
  phase: Phase;
  detail: string;
  last_done: number | null;
  question: Question | null;
  received: number;
  /** Why there has been no full backup for days, or empty. */
  backup_failed: string;
};
export type Start = { worlds: World[]; deleted_worlds: Named[]; google: Account; sync: Sync; self_test: boolean; version: string; recovered: { backup: number | null; kept_in: string } | null };
export type Check =
  | "current"
  | "no_access"
  | "access_refused"
  | { found: string }
  | { failed: { version: string; why: string } }
  | { offline: string };
export type Opens = { record: string } | { choose: Named[] } | "nothing";
export type Choice = "this" | "other" | "merge";

/** The world or campaign that is open. */
let place = "";
export const inPlace = (id: string) => {
  place = id;
};

const call = <T>(command: string, args: object = {}) => invoke<T>(command, { place, ...args });

export const backend = {
  openPlace: () => place,
  start: () => invoke<Start>("start"),
  checkForUpdate: () => invoke<Check>("check_for_update"),
  installUpdate: (again: boolean) => invoke<void>("install_update", { again }),
  openInstaller: () => invoke<void>("open_installer"),
  onUpdateProgress: (tell: (percent: number) => void) =>
    listen<number>("update-progress", (event) => tell(event.payload)),
  /** In percent. The window decides how much of it has room. */
  setZoom: (percent: number) => invoke<void>("set_zoom", { percent }),
  openTokenPage: () => invoke<void>("open_token_page"),
  saveUpdateToken: (token: string) => invoke<Check>("save_update_token", { token }),
  createWorld: (name: string) => invoke<string>("create_world", { name }),
  /** Gives back the world that was in the file. */
  addWorldFromFile: (file: ArrayBuffer) => invoke<string>("add_world_from_file", file),
  addCampaignFromFile: (file: ArrayBuffer) => invoke<string>("add_campaign_from_file", file),
  /** Adds maps with their pins to a world. Gives back the first of them. */
  addMapsFromFile: (world: string, file: ArrayBuffer) =>
    invoke<string>("add_maps_from_file", file, { headers: { world } }),
  /** Adds records to a world or campaign, or to a new world, and gives back which. */
  addDraft: (place: string | null, name: string, draft: Draft) => invoke<string>("add_draft", { place, name, draft }),
  /** Reads what is written on the picture of a map, and tells how much is done. */
  readMapNames: async (image: string, tell: (part: number) => void) => {
    const end = await listen<number>("reading-names", (event) => tell(event.payload));
    return invoke<Written[]>("read_map_names", { image }).finally(end);
  },
  mapWriting: (image: string) => invoke<Writing[]>("map_writing", { image }),
  otherNames: () => call<[record: string, name: string][]>("other_names"),
  stopReadingNames: () => invoke<void>("stop_reading_names"),
  /** Gives back the pins. The records of the draft are new. */
  addPins: (map: string, draft: Draft, pins: { record: string; x: number; y: number }[]) => call<string[]>("add_pins", { map, draft, pins }),
  deleteRecords: (records: string[]) => invoke<void>("delete_records", { records }),
  /** Deletes a world or campaign. */
  deletePlace: (id: string) => invoke<void>("delete_place", { id }),
  goesWith: (id: string) => invoke<GoesWith>("goes_with", { id }),
  renameWorld: (id: string, name: string) => invoke<void>("rename_world", { id, name }),
  createCampaign: (world: string, name: string, mode: Mode) =>
    invoke<string>("create_campaign", { world, name, mode }),
  renameCampaign: (id: string, name: string) => invoke<void>("rename_campaign", { id, name }),
  signIn: (file: string | null) => invoke<Account>("sign_in", { file }),
  cancelSignIn: () => invoke<void>("cancel_sign_in"),
  signOut: () => invoke<Account>("sign_out"),

  /** Nothing if it is still the one that was seen. */
  overview: (seen?: string) => call<Overview | null>("overview", { seen: seen ?? null }),
  sent: () => invoke<Sent>("sent"),
  /** For players it is what all of them see, or what `player` sees. */
  page: (record: string, forPlayers = false, player?: string) => call<Page>("page", { record, forPlayers, player: player ?? null }),
  forPlayers: (player?: string) => call<ForPlayers>("for_players", { player: player ?? null }),
  setOpen: (item: string, open: boolean, withPins = false) => call<void>("set_open", { item, open, withPins }),
  /** All or none. `under` also changes where players find the record. */
  showParts: (parts: [id: string, to: Seen][], under?: { record: string; heading: Heading | null }) =>
    call<void>("show_parts", { parts, under: under ?? null }),
  /** Makes a page the character of a player of the open campaign. */
  addPlayer: (record: string) => call<void>("add_player", { record }),
  /** Gives back the text that the passage is in now, and what it said before, if it was there. */
  tellPlayers: (record: string, passage: string, to: Seen) =>
    call<[section: string, before: string | null]>("tell_players", { record, passage, to }),
  setUndecided: (section: string, undecided: boolean) => call<void>("set_undecided", { section, undecided }),
  setDetails: (item: string, details: Details) => call<void>("set_details", { item, details }),
  followWorld: (item: string) => call<void>("follow_world", { item }),
  proposals: () => call<Proposal[]>("proposals"),
  approve: (seals: string[], keep: string[]) => call<void>("approve", { seals, keep }),
  addSession: (name: string) => call<string>("add_session", { name }),
  saveSession: (session: string, played: string | null, state: Progress) =>
    call<void>("save_session", { session, played, state }),
  /** Adds a place to the end of the party's way in a session. */
  addStop: (session: string, record: string) => call<string>("add_stop", { session, record }),
  /** Players see it if they know it. They can know it without having learned it in a session. */
  setSecret: (section: string, knownTo: Seen, learnedIn: string | null) => call<void>("set_secret", { section, knownTo, learnedIn }),
  opened: () => call<Opened[]>("opened"),
  setStar: (record: string, on: boolean) => call<void>("set_star", { record, on }),
  forgetSecret: (section: string) => call<void>("forget_secret", { section }),
  /** Does one thing in the plan of a session and gives back what it is like then, with
   * what was added or deleted. A step leads to the plan it is in. */
  actInSession: (session: string, act: PlanAct) => call<{ plan: Plan; ids: string[] }>("act_in_session", { session, act }),
  combats: () => call<CombatRow[]>("combats"),
  addCombat: (name: string) => call<string>("add_combat", { name }),
  deleteCombat: (combat: string) => call<void>("delete_combat", { combat }),
  /** Does one step in a fight and gives back what it is like then. With `tells` it goes on
   * the timeline when the last enemy falls. */
  stepCombat: (combat: string, step: CombatStep, tells = false) => call<Combat>("step_combat", { combat, step, tells }),
  /** Those the user wrote in this world. */
  creatures: () => call<Creature[]>("creatures"),
  /** What a page says of a creature. It opens in a window of its own for that time. */
  readPage: (address: string) => invoke<{ heading: string; text: string }>("read_page", { address }),
  stopReadingPage: () => invoke<void>("stop_reading_page"),
  /** Only in the self-test: a page on this computer. */
  pageForTest: (html: string) => invoke<string>("page_for_test", { html }),
  /** Without `id` it is a new one. */
  saveCreature: (id: string | null, creature: Omit<Creature, "id">) => call<string>("save_creature", { id, creature }),
  deleteCreature: (id: string) => call<void>("delete_creature", { id }),
  network: () => call<Tie[]>("network"),
  timeline: () => call<Timeline>("timeline"),
  addEvent: (name: string, when: When) => call<string>("add_event", { name, when }),
  saveEvent: (record: string, event: string | null, when: When, state: Progress) =>
    call<string>("save_event", { record, event, when, state }),
  removeEvent: (event: string) => call<void>("remove_event", { event }),
  /** Orders events whose dates are the same. */
  moveEvent: (event: string, after: string | null) => call<void>("move_event", { event, after }),
  setCalendar: (world: string, months: Calendar, week: Week) => invoke<void>("set_calendar", { world, months, week }),
  /** Both give back what it was before, for `setToday` to undo it. */
  setToday: (to: Today | null, events = false) => call<Passed>("set_today", { to, events }),
  passDays: (days: number, events = false) => call<Passed>("pass_days", { days, events }),
  /** Undoes both. */
  dayBack: (before: Passed) => call<void>("day_back", { before }),
  /** Puts lines of sessions on the timeline, and gives back their records. */
  takeLines: (lines: { id: string; name: string; date: NonNullable<When["from"]> }[]) => call<string[]>("take_lines", { lines }),
  /** Leaves them out of it, or asks about them again. */
  leaveLines: (lines: string[], leave: boolean) => call<void>("leave_lines", { lines, leave }),
  templates: () => call<Template[]>("templates"),
  addTemplate: (name: string) => call<string>("add_template", { name }),
  renameTemplate: (template: string, name: string) => invoke<void>("rename_template", { template, name }),
  addField: (template: string, name: string, expects: FieldKind) =>
    invoke<string>("add_field", { template, name, expects }),
  changeField: (field: string, name: string, options: string[] | null) =>
    invoke<void>("change_field", { field, name, options }),
  moveField: (field: string, after: string | null) => invoke<void>("move_field", { field, after }),
  saveRelation: (relation: string | null, name: string, inverse: string) =>
    call<void>("save_relation", { relation, name, inverse }),
  deleteKind: (id: string) => invoke<void>("delete_kind", { id }),
  notes: () => call<Note[]>("notes"),
  addNote: (text: string) => call<string>("add_note", { text }),
  fileNote: (note: string, record: string, title: string) =>
    call<string>("file_note", { note, record, title }),
  deleteNote: (note: string) => invoke<void>("delete_note", { note }),
  dependsOn: (record: string) => call<Depends>("depends_on", { record }),
  gaps: () => call<Gap[]>("gaps"),
  contradictions: () => call<Compared>("contradictions"),
  told: (year: number | null) => call<Offers>("told", { year }),
  /** Says how many of them were written. */
  writeTold: (approved: { record: string; fact: Offer["fact"]; when: When | null }[]) => call<number>("write_told", { approved }),
  /** `ready` are words that are known without being on the list. */
  toldWords: (list: WordList, ready: string[]) => call<{ offers: WordFind[]; in_world: number }>("told_words", { list, ready }),
  writeFoundWords: (list: WordList, approved: [string, string][]) => call<number>("write_found_words", { list, approved }),
  wordListPage: (list: WordList) => call<WordListPage>("word_list_page", { list }),
  /** `changes` are what characters have now, and what instead. Says how many changed. */
  changeWordList: (list: WordList, add: string[], remove: string[] = [], changes: [string, string][] = []) =>
    call<number>("change_word_list", { list, add, remove, changes }),
  addLanguages: (record: string, names: string[]) => call<void>("add_languages", { record, names }),
  addLanguagesField: () => call<void>("add_languages_field"),
  addDateFields: () => call<void>("add_date_fields"),
  similar: () => call<[Named, Named][]>("similar"),
  joinRecords: (keep: string, gone: string) => call<void>("join_records", { keep, gone }),
  findWords: (wanted: Wanted) => call<{ passages: Passage[]; more: boolean }>("find_words", { wanted }),
  replaceWords: (wanted: Wanted, to: string, chosen: { item: string; seen: string; numbers: number[] }[]) =>
    invoke<void>("replace_words", { wanted, to, chosen }),
  putWordsBack: () => invoke<void>("put_words_back"),
  separateRecords: () => call<void>("separate_records"),
  saveText: (section: string, text: string) => call<void>("save_text", { section, text }),
  addRecord: (name: string, template: string | null = null, category: string | null = null) =>
    call<string>("add_record", { name, template, category }),
  saveValue: (record: string, field: string, value: string | null, content: Content) =>
    call<string>("save_value", { record, field, value, content }),
  setTemplate: (record: string, template: string | null) => call<void>("set_template", { record, template }),
  linkInField: (record: string, field: string, to: string) => call<void>("link_in_field", { record, field, to }),
  addLink: (record: string, relation: string, inverse: boolean, to: string) =>
    call<string>("add_link", { record, relation, inverse, to }),
  addSection: (record: string, title: string) => call<string>("add_section", { record, title }),
  renameSection: (section: string, title: string) => call<void>("rename_section", { section, title }),
  setTab: (section: string, tab: string) => call<void>("set_tab", { section, tab }),
  movePart: (part: string, after: string | null) => call<void>("move_part", { part, after }),
  deletePart: (part: string) => call<void>("delete_part", { part }),
  saveName: (record: string, id: string | null, name: string, details: Details) =>
    call<void>("save_name", { record, id, name, details }),
  addPicture: (record: string, caption: string, image: ArrayBuffer) =>
    invoke<string>("add_picture", image, { headers: { place, record, name: encodeURIComponent(caption) } }),
  setCaption: (picture: string, caption: string) => call<void>("set_caption", { picture, caption }),
  versions: (record: string) => call<Version[]>("versions", { record }),
  useVersion: (section: string, content: Content) => call<void>("use_version", { section, content }),
  backups: () => invoke<Backup[]>("backups"),
  backUpNow: () => invoke<void>("back_up_now"),
  returnToBackup: (name: string) => invoke<void>("return_to_backup", { name }),
  /** Gives back the folder it made. */
  /** Opens the page of a player in the browser of this computer, or the one that asks for a saved copy. */
  openPlayerPage: (player?: string) => call<ForPlayer | null>("open_player_page", { player: player ?? null }),
  savePlayerCopy: (player: string, time: string) => call<ForPlayer>("save_player_copy", { player, time }),
  /** What is laid out for paper, see `print.ts`. Gives back where the file is. */
  savePdf: (title: string) => invoke<string>("save_pdf", { title }),
  printPaper: () => invoke<void>("print_paper"),
  export: (time: string) => invoke<string>("export", { time }),
  removeLink: (link: string) => call<void>("remove_link", { link }),
  setCategory: (record: string, category: string, member: boolean) =>
    call<void>("set_category", { record, category, member }),
  addCategory: (parent: string | null, name: string) => call<string>("add_category", { parent, name }),
  renameCategory: (category: string, name: string) => call<void>("rename_category", { category, name }),
  moveCategory: (category: string, after: string | null) => call<void>("move_category", { category, after }),
  deleteCategory: (category: string) => call<void>("delete_category", { category }),
  renameRecord: (record: string, name: string) => call<void>("rename_record", { record, name }),
  /** The answer is what to send to have it as before. */
  fileRecords: (wanted: Filed[]) => call<Filed[]>("file_records", { wanted }),
  /** Out of the open world or campaign, all or none. */
  removeRecords: (records: string[]) => call<void>("remove_records", { records }),
  bringBackRecords: (records: string[]) => call<void>("bring_back_records", { records }),
  copyRecord: (record: string, name: string, links: string[], pictures: boolean) =>
    call<string>("copy_record", { record, name, links, pictures }),
  deleteRecord: (record: string) => call<void>("delete_record", { record }),
  /** `known` tells which of the pieces stand in a text of the world already. */
  randomWorld: (pieces: string[]) => call<Folk>("random_world", { pieces }),
  randomTables: () => call<RandomTable[]>("random_tables"),
  /** Gives back its id. Without one it is new. */
  saveRandomTable: (id: string | null, table: Omit<RandomTable, "id">) => call<string>("save_random_table", { id, table }),
  deleteRandomTable: (id: string) => call<void>("delete_random_table", { id }),
  trash: () => call<Deleted[]>("trash"),
  search: (query: string, forPlayers = false, player?: string) => call<Found[]>("search", { query, forPlayers, player: player ?? null }),

  addMap: (name: string, image: ArrayBuffer) =>
    invoke<string>("add_map", image, { headers: { place, name: encodeURIComponent(name) } }),
  saveRelief: (map: string, heights: ArrayBuffer) => invoke<string>("save_relief", heights, { headers: { place, map } }),
  setPinSize: (map: string, percent: number) => call<void>("set_pin_size", { map, percent }),
  /** Nothing gives it the look of all maps again. */
  setStyles: (map: string, styles: Record<string, string> | null) => call<void>("set_styles", { map, styles }),
  /** Gives back the name of the file. An empty one lets all of the map look the same. */
  savePainted: (map: string, looks: ArrayBuffer) => invoke<string | null>("save_painted", looks, { headers: { place, map } }),
  /** The look of a single road or pin. Nothing lets it look like the others. */
  setStyle: (item: string, style: string | null) => call<void>("set_style", { item, style }),
  setMapSize: (map: string, size: [number, number]) => call<void>("set_map_size", { map, size }),
  forgetRelief: (map: string) => call<null>("forget_relief", { map }),
  saveCoast: (map: string, kinds: ArrayBuffer) => invoke<string>("save_coast", kinds, { headers: { place, map } }),
  addPoliticalMap: (map: string, name: string) => call<string>("add_political_map", { map, name }),
  renamePoliticalMap: (political: string, name: string) => call<void>("rename_political_map", { political, name }),
  saveColors: (political: string, points: ArrayBuffer) => invoke<string>("save_colors", points, { headers: { place, political } }),
  mapPartners: () => call<MapPartner[]>("map_partners"),
  /** Changes nothing. */
  previewMatch: (wish: MatchWish) => invoke<Matched>("preview_match", { wish }),
  matchMaps: (wish: MatchWish, seal: string) => invoke<void>("match_maps", { wish, seal }),
  keepMixed: (heights: ArrayBuffer) => invoke<string>("keep_mixed", heights),
  /** The heights or the coast of a map, or the colors over it. */
  mapFile: (name: string) => invoke<ArrayBuffer>("map_file", { name }),
  addPin: (map: string, title: string, x: number, y: number) =>
    call<{ pin: string; opens: Opens }>("add_pin", { map, title, x, y }),
  openPin: (pin: string) => call<Opens>("open_pin", { pin }),
  /** Without a record it stands alone again. */
  connectPin: (pin: string, record: string | null) => call<void>("connect_pin", { pin, record }),
  createRecordForPin: (pin: string) => call<string>("create_record_for_pin", { pin }),
  movePin: (pin: string, x: number, y: number) => call<void>("move_pin", { pin, x, y }),
  /** Gives back where it was, for `setParty` to undo it. */
  moveParty: (map: string, x: number, y: number) => call<PartyView | null>("move_party", { map, x, y }),
  /** The same when days pass on the way. `travelBack` undoes it. */
  travel: (map: string, journey: { to: [number, number]; days: number; events: boolean; arrival: Arrival | null }) => call<Travelled>("travel", { map, journey }),
  travelBack: (map: string, before: Travelled) => call<void>("travel_back", { map, before }),
  setParty: (map: string, to: PartyView | null) => call<void>("set_party", { map, to }),
  changePin: (pin: string, look: PinLook) => call<void>("change_pin", { pin, look }),
  /** Writes the name of a pin over the map, or takes it away again. */
  setLettering: (pin: string, to: Lettering | null) => call<void>("set_lettering", { pin, to }),
  removePin: (pin: string) => call<void>("remove_pin", { pin }),
  /** With `joints` it is one that the user shapes. */
  addRoad: (map: string, from: string, to: string, points: Road["points"], joints: Road["points"] | null = null) =>
    call<string>("add_road", { map, from, to, points, joints }),
  moveRoad: (road: string, points: Road["points"], joints: Road["points"] | null = null) => call<void>("move_road", { road, points, joints }),
  /** All of it in one step. Gives back the new roads. */
  changeRoads: (map: string, { add = [], lead = [], remove = [], bringBack = [] }: RoadChanges) =>
    call<string[]>("change_roads", { map, add, lead, remove, bringBack }),
  renameRoad: (road: string, name: string) => call<void>("rename_road", { road, name }),
  bringBack: (id: string) => call<void>("bring_back", { id }),

  /** Takes back what was changed last in the open world, or does it again. */
  takeBack: (again: boolean) => call<Moved | null>("take_back", { again }),
  /** See `undo.ts` for these three. */
  stepsNow: () => invoke<number>("steps_now"),
  joinSteps: (from: number, kinds: string[]) => invoke<void>("join_steps", { from, kinds }),
  stepsTakenBack: (from: number) => invoke<void>("steps_taken_back", { from }),

  syncNow: () => invoke<void>("sync_now"),
  answer: (choice: Choice) => invoke<void>("answer", { choice }),
  onSync: (tell: (sync: Sync) => void) => listen<Sync>("sync", (event) => tell(event.payload)),
  onClosing: (save: () => Promise<void>) =>
    listen("closing", () => void save().finally(() => invoke("finish"))),

  /** Another computer, in the self-test only. Gives back the text it has. */
  otherComputer: (record: string, text?: string, place?: string) =>
    invoke<string>("other_computer", {
      does: { record, text: text ?? null, delete: place ?? null },
    }),
  /** In the self-test only. */
  largeWorld: (name: string, records: number, image: string) =>
    invoke<string>("large_world", { name, records, image }),
  finishSelfTest: (report: string, passed: boolean) =>
    invoke<void>("finish_self_test", { report, passed }),
};

export const imageUrl = (name: string) => convertFileSrc(name, "image");
/** For lists, where many are seen at once. */
export const smallImageUrl = (name: string) => imageUrl(`small-${name}`);
