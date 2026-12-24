import { convertFileSrc, invoke } from "@tauri-apps/api/core";

export type Named = { id: string; name: string };
export type Pin = { id: string; title: string; record: string | null; x: number; y: number };
export type MapView = { id: string; name: string; image: string; pins: Pin[] };
export type Overview = {
  device_name: string;
  world_name: string;
  records: Named[];
  map: MapView | null;
  unsent: number;
  others_have_everything: boolean;
};
export type Section = { id: string; title: string; text: string };
export type Page = Named & { sections: Section[]; linked_from: Named[] };
export type Found = { record: string; record_name: string; text: string };
export type Side = { device_name: string; last_update: number; changed_items: number };
export type Question = { this: Side; other: Side; changed_on_both: string[] };

/** The computer the user acts as: 0 is the Windows PC, 1 the MacBook. */
let device = 0;
export const currentDevice = () => device;
export const actAs = (n: number) => {
  device = n;
};

const call = <T>(command: string, args: object = {}) => invoke<T>(command, { device, ...args });

export const backend = {
  overview: () => call<Overview>("overview"),
  page: (record: string) => call<Page>("page", { record }),
  saveText: (forDevice: number, section: string, text: string) =>
    invoke<void>("save_text", { device: forDevice, section, text }),
  addRecord: (name: string) => call<string>("add_record", { name }),
  addPin: (map: string, title: string, x: number, y: number) =>
    call<string>("add_pin", { map, title, x, y }),
  movePin: (pin: string, x: number, y: number) => call<void>("move_pin", { pin, x, y }),
  search: (query: string) => call<Found[]>("search", { query }),
  sync: () => call<Question | null>("sync"),
  answer: (choice: "this" | "other" | "merge") => call<Question | null>("answer", { choice }),
  isSelfTest: () => invoke<boolean>("is_self_test"),
  finishSelfTest: (report: string, passed: boolean) =>
    invoke<void>("finish_self_test", { report, passed }),
};

export const imageUrl = (name: string) => convertFileSrc(name, "image");
