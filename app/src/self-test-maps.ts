// Invented maps in several styles, for the self-test.
import { LONGER_SIDE } from "./coast";

type Point = [number, number];
/** Points of the picture, and whether they are land or not. */
type Drawn = { data: ImageData; flat?: Record<string, Point>; sunk?: Record<string, Point>; high?: Record<string, Point>; land: Record<string, Point>; water: Record<string, Point> };

const HEIGHT = 1100;

function picture(sea: string, ink: string) {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width: LONGER_SIDE, height: HEIGHT });
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.fillStyle = sea;
  c.fillRect(0, 0, LONGER_SIDE, HEIGHT);
  const area = (color: string, ...points: Point[]) => {
    [c.fillStyle, c.strokeStyle, c.lineWidth] = [color, ink, 3];
    c.beginPath();
    points.forEach(([x, y]) => c.lineTo(x, y));
    c.closePath();
    c.fill();
    c.stroke();
  };
  const mountains = (light: string, dark: string, x: number, y: number) => {
    for (const [u, v] of [[0, 0], [90, -50], [180, 0], [50, 40], [140, 40]]) {
      area(light, [x + u - 60, y + v], [x + u, y + v - 90], [x + u + 14, y + v]);
      area(dark, [x + u, y + v - 90], [x + u + 62, y + v], [x + u + 14, y + v]);
    }
  };
  return { c, area, mountains, data: () => c.getImageData(0, 0, LONGER_SIDE, HEIGHT) };
}

/** Two lands with a bridge and a neck of land between them, an island of ice and a sea monster. */
function withBridge(): Drawn {
  const { c, area, data } = picture("#7fb2cf", "#40301f");
  const land = "#ddd5a5";
  area(land, [150, 150], [700, 150], [700, 950], [150, 950]);
  area(land, [780, 150], [1350, 150], [1350, 950], [780, 950]);
  c.fillStyle = land;
  c.fillRect(695, 700, 90, 44);
  area("#7a4a28", [690, 340], [740, 322], [790, 340], [790, 362], [740, 346], [690, 362]);
  // With planks, and an end just before the coast.
  area("#6b4424", [690, 600], [740, 570], [776, 590], [776, 616], [740, 596], [690, 626]);
  for (const x of [705, 720, 735, 750, 765]) area("#6b4424", [x, 604], [x, 592]);
  // A broad river of the color of the sea, and a small bridge over it.
  for (const [color, wide] of [["#40301f", 20], ["#7fb2cf", 17]] as const) {
    [c.strokeStyle, c.lineWidth] = [color, wide];
    c.beginPath();
    for (const [x, y] of [[1050, 300], [1070, 420], [1040, 540], [1060, 660], [1045, 780]]) c.lineTo(x, y);
    c.stroke();
  }
  area("#7a4a28", [1020, 505], [1050, 494], [1082, 505], [1088, 518], [1050, 508], [1014, 518]);
  area("#a9a59c", [1430, 200], [1500, 190], [1520, 260], [1450, 280]);
  for (const x of [1400, 1450, 1500]) area("#5f3350", [x, 1040], [x + 6, 1012], [x + 20, 1004], [x + 34, 1012], [x + 40, 1040]);
  return {
    data: data(),
    land: { "one land": [400, 500], "the other land": [1100, 500], "the neck of land": [740, 722], "the island of ice": [1475, 235] },
    water: { "under the bridge": [740, 336], "under the other bridge": [740, 584], "under the sea monster": [1420, 1025], "the strait": [740, 500], "the river under its bridge": [1048, 505] },
    sunk: { "the bridge": [740, 336], "the other bridge": [740, 584], "the sea monster": [1420, 1025] },
  };
}

/** Snow, on which the shadows of the mountains are bluish. */
function withSnow(): Drawn {
  const { c, area, mountains, data } = picture("#5a7f9c", "#3a3f4a");
  area("#e3e6ea", [200, 150], [1300, 150], [1300, 950], [200, 950]);
  area("#e3e6ea", [1400, 800], [1500, 800], [1500, 900], [1400, 900]);
  mountains("#f7f9fb", "#8d97a6", 400, 420);
  [c.strokeStyle, c.lineWidth] = ["#7fa8c4", 14];
  c.beginPath();
  c.moveTo(950, 400);
  c.lineTo(950, 952);
  c.stroke();
  return { data: data(), land: { "a slope in the shadow": [430, 405], "the plain": [700, 700], "the small island": [1450, 850] }, water: { "the river": [950, 700], "the sea": [100, 500] } };
}

/** Old parchment with a frame. Only the line of the coast tells land and sea apart. */
function withParchment(): Drawn {
  const { c, area, mountains, data } = picture("#d9c9a0", "#4a3522");
  [c.strokeStyle, c.lineWidth] = ["#4a3522", 5];
  c.strokeRect(40, 40, LONGER_SIDE - 80, HEIGHT - 80);
  c.lineWidth = 2;
  c.strokeRect(52, 52, LONGER_SIDE - 104, HEIGHT - 104);
  area("#dccda5", [300, 200], [1200, 180], [1250, 900], [280, 880]);
  area("#dccda5", [1360, 700], [1460, 700], [1460, 800], [1360, 800]);
  mountains("#dccba0", "#b9a478", 500, 450);
  for (const [color, wide] of [["#4a3522", 22], ["#a9a183", 17]] as const) {
    [c.strokeStyle, c.lineWidth] = [color, wide];
    c.beginPath();
    for (const [x, y] of [[850, 320], [880, 430], [860, 540], [900, 650], [890, 780]]) c.lineTo(x, y);
    c.stroke();
  }
  return { data: data(), land: { "a mountain": [530, 435], "the plain": [1050, 700], "the small island": [1410, 750] }, water: { "the sea": [150, 500], "the sea in the south": [800, 980], "the river": [880, 600] }, flat: { "the frame": [46, 500], "the river": [880, 600] }, high: { "the mountains": [590, 430] } };
}

export const styles: Record<string, () => Drawn> = { "a bridge": withBridge, snow: withSnow, parchment: withParchment };
