// Opens the copy that Eä wrote for one player (core/src/player_copy.rs says how it is
// written). Everything in it is decrypted here, on the device of the player.
import type { Calendar, Heading, Today, Week, When } from "../src/backend";

type Day = When["from"];
export type Said = { rumor: boolean; from: Day; to: Day; note: string };
export type Moment = Omit<When, "order"> & { rumor: boolean };
export type Value =
  | { type: "text" | "number"; value: string }
  | { type: "yes_no"; value: boolean }
  | { type: "date"; value: Moment };
/** `some` is set when not every player sees it. */
export type Text = { title: string; value: Value; said: Said; some: boolean };
export type Link = { label: string; record: string; said: Said };
export type Picture = { file: string; caption: string; some: boolean };
export type Record = {
  id: string;
  name: string;
  heading: Heading;
  small: string | null;
  names: { name: string; said: Said }[];
  when: Moment | null;
  fields: { name: string; values: Text[]; links: Link[] }[];
  sections: Text[];
  links: Link[];
  pictures: Picture[];
};
export type Pin = { id: string; record: string | null; label: string; note: string; x: number; y: number; icon: string; color: string; from_zoom: number; size: number; style: string | null };
export type Road = { id: string; label: string; from: string; to: string; points: [number, number][]; joints: [number, number][] | null; style: string | null };
export type PlayerMap = {
  id: string;
  record: string;
  name: string;
  image: string;
  relief: string | null;
  coast: string | null;
  size: [number, number] | null;
  pin_size: number;
  styles: { [part: string]: string } | null;
  painted: string | null;
  political: { id: string; name: string; colors: string | null }[];
  pins: Pin[];
  roads: Road[];
  party: [number, number] | null;
};
export type Contents = {
  campaign: string;
  player: { id: string; name: string };
  made: number;
  calendar: Calendar;
  week: Week;
  today: Today | null;
  records: Record[];
  maps: PlayerMap[];
  files: { [name: string]: [from: number, length: number] };
};

const SIGN = "ea-copy1";
const CONTENTS = "contents";
/** In front of what is encrypted stand bytes that are never used twice. */
const ONCE = 12;
/** What no one can open: another file, a damaged one, or one of another key. */
export class Wrong extends Error {}

const fromBase64 = (text: string) => {
  try {
    return Uint8Array.from(atob(text.trim().replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
  } catch {
    throw new Wrong("this is not a code");
  }
};

/** A browser shows a picture only if it knows what kind it is. */
function kindOf(bytes: Uint8Array): string {
  if (bytes[0] === 0xff) return "image/jpeg";
  return bytes[0] === 0x89 ? "image/png" : "image/webp";
}

export class Copy {
  private readonly urls = new Map<string, Promise<string>>();

  private constructor(
    private readonly file: Blob,
    private readonly key: CryptoKey,
    readonly contents: Contents,
  ) {}

  static async open(file: Blob, code: string): Promise<Copy> {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    if (new TextDecoder().decode(head.subarray(0, 8)) !== SIGN || head.length < 16) throw new Wrong("this is not a copy for a player");
    const raw = fromBase64(code);
    if (raw.length !== 32) throw new Wrong("this is not a code");
    const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
    const start = Number(new DataView(head.buffer).getBigUint64(8, true));
    const contents = await decrypt(key, CONTENTS, file.slice(start));
    return new Copy(file, key, JSON.parse(new TextDecoder().decode(contents)));
  }

  /** Reads and decrypts one file, and no other. */
  async bytes(name: string): Promise<ArrayBuffer> {
    const place = this.contents.files[name];
    if (!place) throw new Error("there is no such file");
    return decrypt(this.key, name, this.file.slice(place[0], place[0] + place[1]));
  }

  /** An address of a picture, which only this page can use. */
  url(name: string): Promise<string> {
    let url = this.urls.get(name);
    if (!url) {
      url = this.bytes(name).then((bytes) => URL.createObjectURL(new Blob([bytes], { type: kindOf(new Uint8Array(bytes)) })));
      this.urls.set(name, url);
    }
    return url;
  }
}

async function decrypt(key: CryptoKey, name: string, part: Blob): Promise<ArrayBuffer> {
  const closed = new Uint8Array(await part.arrayBuffer());
  try {
    return await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: closed.subarray(0, ONCE), additionalData: new TextEncoder().encode(name) },
      key,
      closed.subarray(ONCE),
    );
  } catch {
    throw new Wrong("the code does not fit this file");
  }
}
