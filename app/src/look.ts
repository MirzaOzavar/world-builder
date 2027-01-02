// The color and sign of what something is about: of categories, records, pins and
// links. The colors themselves are in `theme.css`.
import type { Category, ForPlayers, Heading, Overview, RecordRow } from "./backend";

/** Lines in a square of 16. */
const SIGNS = {
  // Signs of pins, which the user can choose.
  settlement: "M2 14V7l3-2.500L8 7v7M8 14V4l3-2 3 2v10M1 14h14M4.500 10h1M10.500 6.500h1M10.500 10h1",
  village: "M3 14V8l5-5 5 5v6zM6.500 14v-4h3v4",
  castle: "M3 14V3h2v2h2V3h2v2h2V3h2v11zM6.500 14v-3a1.500 1.500 0 0 1 3 0v3",
  anchor: "M8 5v9M5 7.500h6M2.500 9.500c.5 3 2.500 4.500 5.500 4.500s5-1.500 5.500-4.500M8 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3",
  temple: "M2 6l6-4 6 4zM3 14h10M4 6v8M8 6v8M12 6v8",
  ruin: "M2 14h12M4 14V5l2-1v10M10 14V8l1.500 1L13 7v7",
  cave: "M2 14C2 6 5 3 8 3s6 3 6 11zM6 14c0-3 .8-4.500 2-4.500s2 1.500 2 4.500",
  mountain: "M1 14 6 4l3 6 2-3 4 7zM4.500 7 6 8l1.500-1",
  forest: "M8 14v-3M8 2 4 7h2l-3 4h10l-3-4h2z",
  battle: "M3 3l9 9M13 3l-9 9M9.500 13.500l3-3M3.500 10.500l3 3",
  person: "M8 8a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M3 14c.5-3 2.500-4.500 5-4.500s4.500 1.500 5 4.500",
  city: "M1.500 14V8h3v6M11.500 14V8h3v6M4.500 14V5H7V2.500h2V5h2.500v9M1 14h14M7 14v-2.500h2V14",
  tower: "M5.500 14V6.500h5V14M4.500 6.500V3h1.800v1.500h.9V3h1.600v1.500h.9V3h1.800v3.500zM3.500 14h9M8 9v2",
  lighthouse: "M6 14l.6-8h2.800l.6 8M6.500 6V3.500L8 2l1.500 1.500V6M5 6h6M4 14h8M1.500 3.200l2.500.8M14.500 3.200 12 4",
  farm: "M6 14l.7-6h2.600l.7 6M4.500 14h7M4 2l8 8M12 2l-8 8",
  camp: "M1.500 14 8 3l6.500 11zM8 3l1-1.500M8 3 7 1.500M6 14l2-4.500 2 4.500",
  army: "M4 14 8 6l4 8M8 6V1.500l3.500 1.200L8 4M1 14l2.500-5 1.600 3M15 14l-2.500-5-1.600 3M1 14h14M7 14l1-2.500L9 14",
  mine: "M3 13.500 10.500 6M5.500 3.500c4-1 7.500 2 7 7-1.500-3-3.500-5.500-7-7z",
  bridge: "M1 6h14M1.500 13V6M14.500 13V6M4 13c0-5 8-5 8 0M1.500 13H4M12 13h2.500",
  stones: "M2.500 14V6.500H5V14M11 14V6.500h2.500V14M1.500 6.500V4h13v2.500zM7 14v-3h2v3M1 14h14",
  tree: "M8 14V8M8 10.500l-2-2M5 11a2.800 2.800 0 0 1-.5-5.500 3.500 3.500 0 0 1 7 0A2.800 2.800 0 0 1 11 11zM5.500 14h5",
  ship: "M2 10.500h12L12 14H4zM8 10.500V2M8 3c3 1 4 3.500 4 5.500H8M8 4.500C6 5.500 5 7 4.500 8.500H8",
  portal: "M3.500 14V8a4.500 4.500 0 0 1 9 0v6M6 14V8a2 2 0 0 1 4 0v6M2 14h12",
  grave: "M4.500 14V6a3.500 3.500 0 0 1 7 0v8M3 14h10M8 5.500v5M6.300 7.200h3.400",
  palace: "M1.500 14V8.500h4V14M10.500 14V8.500h4V14M5.500 14V7h5v7M5.500 7a2.500 2.500 0 0 1 5 0M8 4.500V2M1 14h14M7.200 14v-3h1.600v3",
  fort: "M2 14V6l1-1.500L4 6v8M12 14V6l1-1.500L14 6v8M4 14V8l1.300-1.500L6.700 8 8 6.500 9.300 8l1.400-1.500L12 8v6M4 11h8",
  cabin: "M3.500 14V7.500M12.500 14V7.500M1.500 9 8 3l6.500 6M2.500 14h11M6.500 14v-3.500h3V14M11 5.500V3h1.500v3.800",
  inn: "M3.500 5.500h7V14h-7zM10.500 7.500H12A1.500 1.500 0 0 1 13.500 9v1.500A1.500 1.500 0 0 1 12 12h-1.500M3.500 5.500a1.600 1.600 0 0 1 1.700-2.600 2 2 0 0 1 3.500 0 1.500 1.500 0 0 1 1.800 2.600M5.800 8v3.500M8.200 8v3.500",
  market: "M2 6.500 3.500 3h9L14 6.500M2 6.500a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0M3 8.500V14h10V8.500M3 11h10",
  mage: "M5.500 14l.6-7h3.800l.6 7M5 7h6L8 1.500zM4 14h8M12.800 2.500v2.400M11.600 3.700H14",
  library: "M2 14h12M2.500 5.500h11L8 2zM4 5.500V14M12 5.500V14M6 8.500c.8-.4 1.500-.3 2 .2.500-.5 1.200-.6 2-.2V12c-.8-.4-1.500-.3-2 .2-.5-.5-1.200-.6-2-.2z",
  arena: "M1.500 7c0-1.700 3-3 6.500-3s6.500 1.300 6.500 3v4c0 1.700-3 3-6.500 3s-6.500-1.300-6.500-3zM1.500 7c0 1.700 3 3 6.500 3s6.500-1.300 6.500-3M5 9.700v3.700M11 9.700v3.700",
  smithy: "M4 5h10c0 2-2 3.500-4 3.500V11h2v2.500H5V11h2V8.500C4.500 8.500 2.500 7.500 2 5z",
  gate: "M2 14V4h2v1.500h2V4h4v1.500h2V4h2v10M5 14v-3a3 3 0 0 1 6 0v3M1 14h14M8 8v6",
  church: "M4.500 14V8.500L8 5.500l3.500 3V14M8 5.500v-4M6.500 3h3M1.500 14v-3.500l3-1.500M14.500 14v-3.500l-3-1.500M1 14h14M7 14v-2.500h2V14",
  pagoda: "M2 8.500c2 0 3-1 3.500-2h5c.5 1 1.500 2 3.500 2M3.500 4.500C5 4.500 6 3.500 8 1.500c2 2 3 3 4.500 3M5.500 4.500v2M10.500 4.500v2M4 8.500V14h8V8.500M7 14v-3h2v3",
  shrine: "M1.500 3.500c4 1 9 1 13 0M3 6.500h10M4.500 4.200V14M11.500 4.200V14M8 4.300v2.200",
  pyramid: "M8 3 1 14h14zM8 3l2.500 11M4.200 9h5.200",
  obelisk: "M6.500 12 7 4l1-2 1 2 .5 8M4.500 12h7v2h-7z",
  statue: "M8 4.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3M6 10V7a2 2 0 0 1 4 0v3M4.500 10h7v1.500h-1V14h-5v-2.500h-1z",
  crystal: "M8 1.500 5.500 5v7L8 14l2.500-2V5zM5.500 5 8 6.500 10.500 5M8 6.500V14M5.500 8l-3 1.500 1 3.500 2-.5M10.500 8l3 1.500-1 3.500-2-.5",
  volcano: "M1 14 5.500 6.500h5L15 14zM5.500 6.500 7 8l1-1 1 1 1.500-1.500M8 4V1.500M5.500 4l-1-1.500M10.500 4l1-1.500",
  oasis: "M8.500 14c0-3 0-5-1-7.500C5.500 4 3.500 4.500 2 6.500M7.500 6.500C7 4 8 2.500 10 2M7.500 6.500c2.500-2 5-1 6 1.500M7.500 6.500C5 7 4 8.500 4 10.500M4 14h9",
  mushroom: "M2 8.500c0-3.500 2.500-6 6-6s6 2.500 6 6zM6.500 8.500 6 14h4l-.5-5.500M6 5.500h.01M10 6h.01",
  bones: "M1.500 5h13M4 5c-1.500 3-1 6 1 8M7.500 5c-1 3-.7 6 .5 8.500M11 5c1 3 .7 6-.5 8M13 5c1.500 2 1.500 4 .5 6",
  spring: "M2 11.500a6 2.500 0 0 0 12 0 6 2.500 0 0 0-12 0M5 7c-1-1.500 1-2.500 0-4M8 7c-1-1.500 1-2.500 0-4M11 7c-1-1.500 1-2.500 0-4",
  wreck: "M2 10l11-3-1 5c-3 2-7 2-9.500 1.500zM7 8.500l-2-6M5.800 5l4-1.500M1 14.500h14",
  airship: "M1.500 6.500C1.500 4.300 4.500 3 8 3s6.500 1.300 6.500 3.500S11.500 10 8 10 1.500 8.700 1.500 6.500M5.500 12h5l-.7 2H6.200zM6 10v2M10 10v2",
  wagon: "M2 9.500V6c0-3 10-3 10 0v3.500zM12 8.500h2.500M5 13a1.700 1.700 0 1 0 0-3.400A1.700 1.700 0 0 0 5 13M10 13a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400",
  lair: "M4 2c1 4 .5 8-1.500 12M8.500 2c1 4 .5 8-1.500 12M13 2c1 4 .5 8-1.500 12",
  treasure: "M2 7c0-2.500 1-3.500 2.500-3.500h7C13 3.500 14 4.500 14 7v6H2zM2 7.500h12M7 7.500V10h2V7.500",
  banner: "M4 14.500v-13h8.500V11l-2-1.500L8.300 11 6 9.500 4 11",
  skull: "M4.500 11c-1.500-1-2-2.500-2-4a5.500 5 0 0 1 11 0c0 1.500-.5 3-2 4v2.500h-7zM6 8h.01M10 8h.01M6.800 13.500V12M9.200 13.500V12",
  quest: "M8 14.500a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13M8 4.500V9M8 11.500v.1",
  skyline: "M1.500 14V7H5v7M5 14V2.500h4.500V14M9.500 5.500h5V14M1 14h14M7.200 5v.1M7.200 8v.1M12 8.500v.1M12 11v.1",
  factory: "M2 14V8l4 2.500V8l4 2.500V3h2.500v11zM1 14h14",
  rocket: "M8 1.500c2.500 2 3 5 2.500 8.500h-5C5 6.500 5.500 3.500 8 1.500M5.500 7.500l-2 2.500v2.500L5.800 10M10.500 7.500l2 2.500v2.500L10.200 10M8 12v2.500M8 5.500v.1",
  dome: "M1.500 13a6.500 6.500 0 0 1 13 0zM8 6.500V13M4.500 7.500C5.500 9 5.800 11 5.800 13M11.500 7.500c-1 1.500-1.300 3.500-1.300 5.500",
  antenna: "M8 6v8M5 14l3-8 3 8M6 11.500h4M5.500 3.500a3.500 3.500 0 0 0 0 4M10.500 3.500a3.500 3.500 0 0 1 0 4M3.500 2a6 6 0 0 0 0 7M12.500 2a6 6 0 0 1 0 7",
  star: "M8 2l1.800 3.900 4.200.5-3.100 2.900.8 4.200L8 11.400l-3.700 2.100.8-4.200L2 6.400l4.200-.5z",
  // Of categories.
  globe: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12M2 8h12M8 2c-4 4-4 8 0 12M8 2c4 4 4 8 0 12",
  map: "M2 4l4-1.500 4 1.500 4-1.500v9.500L10 13.500 6 12l-4 1.500zM6 2.500V12M10 4v9.500",
  crown: "M2.500 12.500h11M2.500 12.500 2 5l3.500 3L8 3.500 10.500 8 14 5l-.5 7.500",
  clock: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12M8 4.500V8l2.500 1.500",
  people:
    "M6 7.500a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400M1.500 13.500c.4-2.800 2-4.200 4.500-4.200s4.100 1.400 4.500 4.200M10.500 3.300a2.200 2.200 0 0 1 0 4M12 9.700c1.500.6 2.300 1.900 2.500 3.800",
  cup: "M4 2.500h8v3a4 4 0 0 1-8 0zM8 9.500v4M5.500 13.500h5",
  bolt: "M9 1.500 3.500 9H8l-1 5.500L12.500 7H8z",
  coin: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12M8 5v6M10 6H7.300a1 1 0 0 0 0 2h1.400a1 1 0 0 1 0 2H6",
  flag: "M4 14V2.500M4 3h8.500l-2 3 2 3H4",
  leaf: "M3 13C2 6 7 3 13.500 3 13.500 10 9 13.500 3 13zM3 13l6-6",
  box: "M2.500 3h11v3.500h-11zM3.500 6.500V13h9V6.500M6.500 9h3",
  book: "M8 4C6.500 3 4.500 2.700 2 3v9.500c2.500-.3 4.500 0 6 1 1.500-1 3.500-1.300 6-1V3c-2.500-.3-4.500 0-6 1zM8 4v9.500",
  filter: "M2 3h12L9.500 8.500V13.500l-3-1.500V8.500z",
  search: "M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10M10.700 10.700 14 14",
  folder: "M2 4.500V13h12V5H8L6.500 3H2z",
  // Of buttons.
  palette: "M8 14A6 6 0 1 1 14 8c0 1.700-1.200 2.300-2.500 2.300H10a1.300 1.300 0 0 0-.9 2.200c.5.6.1 1.500-1.100 1.500M5 8.500h.01M6.300 5.300h.01M9.700 5.300h.01",
  redo: "M10.500 3l3 3-3 3M13.500 6H6a3.500 3.500 0 0 0 0 7h4",
  undo: "M5.500 3 2.500 6l3 3M2.500 6H10a3.500 3.500 0 0 1 0 7H6",
  calendar: "M2.500 3.500h11V14h-11zM2.500 6.500h11M5.500 2v3M10.500 2v3M5.500 9h.01M8 9h.01M10.500 9h.01M5.500 11.500h.01M8 11.500h.01",
  sunrise: "M1.500 13.500h13M4.500 11a3.500 3.500 0 0 1 7 0M8 2v3.500M6.300 3.600 8 2l1.700 1.600M2.800 6.800l1 .8M13.200 6.800l-1 .8M1.500 11h1M13.500 11h1",
  sun: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M8 1.500V3M8 13v1.500M1.500 8H3M13 8h1.500M3.400 3.400l1 1M11.600 11.600l1 1M3.400 12.600l1-1M11.600 4.400l1-1",
  sunset: "M1.500 13.500h13M4.500 11a3.500 3.500 0 0 1 7 0M8 2v3.500M6.300 3.900 8 5.500l1.700-1.600M2.800 6.800l1 .8M13.200 6.800l-1 .8M1.500 11h1M13.500 11h1",
  moon: "M13.500 9.800A6 6 0 0 1 6.200 2.500a6 6 0 1 0 7.300 7.300z",
  hourglass: "M4 2h8M4 14h8M5 2v2.500c0 1.500 3 2.500 3 3.500s-3 2-3 3.500V14M11 2v2.500c0 1.500-3 2.500-3 3.500s3 2 3 3.500V14M6.800 12.500h2.400",
  swords: "M2.500 2.500l9 9M13.500 2.500l-9 9M9 13.500l4.500-4.500M2.500 9 7 13.500M12 12l2 2M4 12l-2 2",
  key: "M10 9.500a3.500 3.500 0 1 0-3.300-2.300L2 12v2h2.500v-1.700h1.700v-1.700l1.300-1.300c.7.200 1.600.2 2.500.2M11 5v.1",
  table: "M2 3h12v10H2zM2 6.500h12M2 9.750h12M6 3v10M10 3v10",
  print: "M4.500 6V2h7v4M4.500 11.500H2V6h12v5.500h-2.500M4.500 9.500h7V14h-7z",
  page: "M4 2h5.500L12.500 5v9H4zM9.500 2v3h3",
  note: "M3 2.500h10v8L9.500 14H3zM5.500 6h5M5.500 8.500h3",
  timeline: "M2 8h12M5 5.500v5M9 5.500v5M13 6.500 14.500 8 13 9.500",
  template: "M2.500 2.500h11v11h-11zM2.500 6h11M6.500 6v7.500",
  network: "M8 6.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4M3.500 13.500a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600M12.500 13.500a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600M7 6.200 4.500 10.200M9 6.200l2.500 4M5.300 11.700h5.400",
  same: "M6 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8M10 5a4 4 0 1 1-4 4",
  replace: "M2.500 5.500h10M10 3l2.500 2.500L10 8M13.500 10.500h-10M6 8l-2.500 2.500L6 13",
  unequal: "M3 6h10M3 10h10M11 2.500l-6 11",
  die: "M2.500 2.500h11v11h-11zM5.500 5.500h.01M10.500 5.500h.01M8 8h.01M5.500 10.500h.01M10.500 10.500h.01",
  gap: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12M8 9V8.200c1.800-.7 1.500-3-.1-3-1 0-1.600.6-1.700 1.400M8 11.200v.1",
  trash: "M3 4.500h10M6.500 4.500v-2h3v2M4.500 4.500l.5 9h6l.5-9",
  eye: "M1.500 8S4 3.500 8 3.500 14.500 8 14.500 8 12 12.500 8 12.500 1.500 8 1.500 8Z M8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
  sync: "M13 6.500A5.300 5.300 0 0 0 3.500 5M3 2.500V5.500h3M3 9.500A5.300 5.300 0 0 0 12.500 11M13 13.500v-3h-3",
  cloud: "M4.500 12.500a3 3 0 0 1-.2-6 4 4 0 0 1 7.600 1 2.500 2.500 0 0 1-.4 5z",
  plus: "M8 3v10M3 8h10",
  picture: "M2.500 3h11v10h-11zM2.500 11l3.500-3.500 3 3 2-2 2.500 2.500",
  link: "M6.500 9.500l3-3M7.500 4.500l1.300-1.300a2.600 2.600 0 0 1 3.900 3.900L11.500 8.500M8.500 11.500l-1.300 1.300a2.600 2.600 0 0 1-3.900-3.900L4.500 7.500",
  text: "M3 4h10M3 8h10M3 12h6",
  close: "M3.500 3.500l9 9M12.500 3.500l-9 9",
  keyboard: "M1.500 4h13v8h-13zM4 6.500h.01M6.700 6.500h.01M9.300 6.500h.01M12 6.500h.01M4 9.500h.01M6.500 9.500h3M12 9.500h.01",
  options: "M8 10.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400M6.900 1.800h2.200l.4 1.700 1.300.7 1.700-.5 1.100 1.900-1.300 1.200v1.400l1.300 1.200-1.100 1.900-1.700-.5-1.300.7-.4 1.700H6.900l-.4-1.700-1.300-.7-1.700.5-1.100-1.900 1.300-1.200V7.300L2.400 6.100l1.100-1.900 1.700.5 1.300-.7z",
  back: "M10 3 5 8l5 5",
  forward: "M6 3l5 5-5 5",
  pencil: "M2.5 13.5l.8-3L11 2.800l2.200 2.200-7.700 7.700zM9.300 4.500l2.200 2.200",
  road: "M5.800 2 2.500 14M10.200 2l3.300 12M8 3v2M8 7.200v2M8 11.500v2",
  pin: "M8 14.500C5 11.500 3.500 9.200 3.500 6.500a4.500 4.500 0 0 1 9 0c0 2.700-1.500 5-4.500 8M8 8a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3",
  check: "M3 8.500l3.500 3.500L13 4.500",
  down: "M8 2.500v10M3.500 8 8 12.500 12.500 8",
  tick: "M2.500 2.500h11v11h-11zM5 8l2.200 2.200L11 6",
  columns: "M2 2.500h5v11H2zM9 2.500h5v11H9z",
  swap: "M2.500 5.500h11L10.500 2.500M13.500 10.500h-11l3 3",
  up: "M8 13.500v-10M3.500 8 8 3.500 12.500 8",
  list: "M2.500 4h.01M2.500 8h.01M2.500 12h.01M5.500 4h8M5.500 8h8M5.500 12h8",
  boxes: "M2.500 2.500h4.500v4.500H2.500zM9 2.500h4.500v4.500H9zM2.500 9h4.500v4.500H2.500zM9 9h4.500v4.500H9z",
  focus: "M2.500 5.500v-3h3M10.500 2.500h3v3M13.500 10.500v3h-3M5.500 13.500h-3v-3M8 6.800a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400",
  camera: "M1.500 5h3l1.300-2h4.400l1.300 2h3v8.500h-13zM8 11.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5",
  widen: "M9.500 2.500h4v4M6.500 13.500h-4v-4M13.500 2.500 9 7M2.500 13.500 7 9",
  depends: "M8 5.500a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600M8 5.500v3M3 11V8.500h10V11M8 8.500V11M3 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3M8 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3M13 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3",
  narrow: "M13 7H9V3M3 9h4v4M9 7l4.500-4.500M7 9l-4.500 4.500",
  more: "M3.500 8h.01M8 8h.01M12.500 8h.01",
};
export type Sign = keyof typeof SIGNS;

export function icon(sign: Sign): SVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("icon");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", SIGNS[sign]);
  svg.append(path);
  return svg;
}

const paths = new Map<Sign, Path2D>();
/** The same for a drawing. */
export function signPath(sign: Sign): Path2D {
  let path = paths.get(sign);
  if (!path) paths.set(sign, (path = new Path2D(SIGNS[sign])));
  return path;
}

/** Another version may have written a sign that this one does not know. */
export const isSign = (sign: string): sign is Sign => Object.hasOwn(SIGNS, sign);

/** `color` is the name of one in `theme.css`. `part` is what the user may have chosen
 * another for: see `own-colors.ts`. */
export type Look = { color: string; sign: Sign; part?: string };
const look = (color: string, sign: Sign): Look => ({ color, sign });

const PLAIN = look("plain", "page");

/** What the color of a main category is called. Ready ones have the same in all worlds. */
const partOf = (category: string) => `category-${category}`;
const named = (looks: Record<string, Look>) =>
  Object.fromEntries(Object.entries(looks).map(([key, look]) => [key, { ...look, part: partOf(key) }]));

/** The main categories of a new world and a new campaign. They keep their look
 * when the user gives them another name. */
const CATEGORIES: Record<string, Look> = named({
  world_overview: look("overview", "globe"),
  world_atlas: look("place", "map"),
  cosmology_universe: look("cosmos", "star"),
  geography_environment: look("nature", "mountain"),
  nations_politics: look("nation", "crown"),
  history_chronology: look("event", "clock"),
  species_peoples: look("species", "people"),
  characters: look("people", "person"),
  society_cultures: look("culture", "cup"),
  beliefs_mythology: look("faith", "temple"),
  world_systems_phenomena: look("system", "bolt"),
  economy_technology: look("economy", "coin"),
  military_warfare: look("war", "battle"),
  organizations_factions: look("organization", "flag"),
  life_ecology: look("life", "leaf"),
  worldbuilder_s_archive: look("archive", "box"),

  storyline_dm_dashboard: look("overview", "book"),
  party_management: look("species", "people"),
  player_characters: look("life", "star"),
  campaign_chronicle: look("event", "clock"),
  quests_objectives: look("nation", "flag"),
  characters_npcs: look("people", "person"),
  campaign_locations: look("place", "map"),
  factions_reputation: look("organization", "banner"),
  chronological_timeline: look("event", "timeline"),
  party_investigations: look("system", "search"),
  handouts_player_knowledge: look("faith", "note"),
  table_house_rules: look("culture", "people"),
  dm_workshop: look("economy", "bolt"),
  campaign_archive: look("archive", "box"),
});

/** Of the headings that players have instead of the categories. */
const HEADINGS: Record<Heading, Look> = {
  player_characters: CATEGORIES.player_characters,
  characters: CATEGORIES.characters,
  places: CATEGORIES.world_atlas,
  nations: CATEGORIES.nations_politics,
  organizations: CATEGORIES.organizations_factions,
  peoples: CATEGORIES.species_peoples,
  nature: CATEGORIES.life_ecology,
  history: CATEGORIES.history_chronology,
  quests: CATEGORIES.party_investigations,
  handouts: CATEGORIES.handouts_player_knowledge,
  knowledge: CATEGORIES.world_overview,
  beliefs: CATEGORIES.beliefs_mythology,
  military: CATEGORIES.military_warfare,
  others: PLAIN,
};

/** The ready templates say more about a page than where it is filed. */
const TEMPLATES: Record<string, Look> = {
  character: look("people", "person"),
  settlement: look("place", "village"),
  organization: look("organization", "flag"),
  deity: look("faith", "star"),
  encounter: look("war", "battle"),
};

/** For the user's own main categories, which say nothing about their color. */
const OWN = ["system", "cosmos", "life", "species", "culture", "economy"];

const categoryLooks = new Map<string, Look>();
const recordLooks = new Map<string, Look>();
/** The same without what was chosen for their pins. */
const plainLooks = new Map<string, Look>();

const ofOwn = ({ id }: Category) => {
  const sum = [...id].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  return { ...look(OWN[sum % OWN.length], "folder"), part: partOf(id) };
};

/** Finds the looks of all that is in the open world or campaign. */
export function readLooks({
  categories,
  templates,
  records,
  maps,
}: Pick<Overview, "categories" | "templates" | "records" | "maps">) {
  categoryLooks.clear();
  const filed = new Map<string, Look>();
  // Those above come first, and the ones below look like them.
  for (const category of categories) {
    const above = category.parent && categoryLooks.get(category.parent);
    const now = above || CATEGORIES[category.key ?? ""] || ofOwn(category);
    categoryLooks.set(category.id, now);
    for (const record of category.records) if (!filed.has(record)) filed.set(record, now);
  }
  const ready = new Map(templates.map((t) => [t.id, TEMPLATES[t.key ?? ""]]));
  lookLike(records, maps, ({ id, template }) => {
    const own = ready.get(template ?? "");
    // A color that was chosen for the category is that of all its records.
    return own ? { ...own, part: filed.get(id)?.part } : filed.get(id);
  });
}

/** The same for what players see. A category or template can be a secret, so only the
 * heading gives a color. */
export function readPlayerLooks({ headings, records, maps }: Pick<ForPlayers, "headings" | "records" | "maps">) {
  const filed = new Map(headings.flatMap(({ key, records }) => records.map((r) => [r, HEADINGS[key]] as const)));
  lookLike(records, maps, ({ id }) => (filed.get(id) === PLAIN ? undefined : filed.get(id)));
}

function lookLike(records: RecordRow[], maps: Overview["maps"], of: (record: RecordRow) => Look | undefined) {
  recordLooks.clear();
  plainLooks.clear();
  const pins = new Map(maps.flatMap((m) => m.pins).map((p) => [p.record, p.icon]));
  const drawn = new Set(maps.map((m) => m.record));
  for (const record of records) {
    const { id } = record;
    const known = of(record);
    const pin = pins.get(id);
    const rest = pin !== undefined || drawn.has(id) ? look("place", drawn.has(id) ? "map" : "village") : PLAIN;
    const now = known ?? rest;
    plainLooks.set(id, now);
    recordLooks.set(id, pin && isSign(pin) ? { ...now, sign: pin } : now);
  }
}

export const lookOfHeading = (key: Heading) => HEADINGS[key];
export const lookOfCategory = (id: string) => categoryLooks.get(id) ?? PLAIN;
export const lookOf = (record: string | null | undefined) => recordLooks.get(record ?? "") ?? PLAIN;

export const plainLookOf = (record: string) => plainLooks.get(record) ?? PLAIN;

/** What is inside draws with this color as `--topic`. */
export const topic = ({ color, part }: Look) => (part ? `var(--${part}, var(--${color}))` : `var(--${color})`);
export function paint<T extends HTMLElement>(element: T, look: Look): T {
  element.style.setProperty("--topic", topic(look));
  return element;
}
