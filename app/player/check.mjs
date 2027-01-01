// Tries the built page for players in a browser, at the size of a phone, with the copies of
// two invented players. Before it: `npm run build`, and in `core`
// `PLAYER_COPIES=<folder> cargo test --test player_copy -- --ignored`.
// Then: node player/check.mjs <folder> [folder for pictures]
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, join } from "node:path";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const [copies, pictures] = process.argv.slice(2);
const built = join(import.meta.dirname, "../dist/player");
const KINDS = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = createServer((ask, answer) => {
  const path = new URL(ask.url, "http://localhost").pathname;
  const file = path.startsWith("/copy/") ? join(copies, `${path.slice(6)}.copy`) : join(built, path === "/" ? "index.html" : path);
  if (!existsSync(file)) return answer.writeHead(404).end();
  answer.writeHead(200, { "content-type": KINDS[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(answer);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const site = `http://127.0.0.1:${server.address().port}/`;
const key = (player) => readFileSync(join(copies, `${player}.key`), "utf8");

const browser = await chromium.launch({
  // The runner of GitHub has its own Chrome.
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
let bad = 0;

async function tryOn(device) {
  const ok = (name, good) => {
    console.log(good ? "ok  " : "FAIL", `${device}: ${name}`);
    if (!good) bad++;
  };
  const { defaultBrowserType: _, ...phone } = devices[device];
  const context = await browser.newContext({ ...phone, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on("pageerror", (e) => ok(`error ${e.message}`, false));
  page.on("console", (m) => m.type() === "error" && !/40[04]/.test(m.text()) && ok(`console: ${m.text().slice(0, 300)}`, false));
  const shot = (name) => pictures && page.screenshot({ path: join(pictures, `${device.split(" ")[0]}-${name}.png`) });
  const wait = (ms) => page.waitForTimeout(ms);
  const title = () => page.locator("#page h1").innerText();
  const tab = (name) => page.locator(`#tabs [data-tab=${name}]`).tap();
  const visit = async (player) => {
    await page.goto("about:blank");
    await page.goto(`${site}#${player}.${key(player)}`);
    await page.locator(".mark").first().waitFor();
  };
  const find = async (words) => {
    await tab("search");
    await page.locator("#words").fill(words);
    return page.locator("#found .row").count();
  };
  try {
    await visit("boran");
    await wait(300);
    ok("opens from an address", await page.locator("#map").isVisible());
    ok("the party is on the map", await page.locator("#party .party-sign").isVisible());
    await shot("map");
    await tab("records");
    const boxes = await page.locator(".box b").allInnerTexts();
    ok(`headings: ${boxes.join(", ")}`, boxes.includes("Player Characters") && boxes.at(-1) === "All records");
    await shot("home");
    await page.locator(".box", { hasText: "Player Characters" }).tap();
    await page.locator(".row", { hasText: "Boran" }).tap();
    ok("Boran reads the own secret", (await page.locator(".secret").innerText()).includes("Pirinç Anahtar"));
    await wait(400);
    await shot("secret");
    await page.locator(".secret a", { hasText: "Pirinç Anahtar" }).tap();
    ok("a link in a text opens its record", (await title()) === "Pirinç Anahtar");
    await page.locator("#back").tap();
    await wait(200);
    ok("back to the one before", (await title()) === "Boran Taşel");
    ok("Boran finds the key without its accents", (await find("pirinc anah")) > 0);
    ok("Boran finds no letter of Derin", (await find("mektup")) === 0);
    await shot("search");

    await tab("map");
    const layers = page.locator("#layers select");
    for (const { value, text } of await layers.locator("option").evaluateAll((all) => all.map(({ value, text }) => ({ value, text })))) {
      await layers.selectOption(value);
      await page.waitForFunction((n) => document.querySelectorAll("#drawn > *").length >= n, value === "picture" ? 1 : 2);
      ok(`the map as “${text}”`, true);
      await shot(`layer-${value.length > 8 ? "political" : value}`);
    }
    await page.locator('[data-view="3d"]').tap();
    await page.locator("#loading").waitFor({ state: "hidden", timeout: 60_000 });
    await wait(500);
    ok("3D shows the pins", (await page.locator(".relief .pin").count()) > 1);
    ok("3D shows the party", (await page.locator(".party-now").count()) === 1);
    await shot("3d");
    // It lies beside the narrow screen until one goes there.
    await find("Kumru Li");
    await page.locator("#found .row").first().tap();
    await page.locator("#page .goto", { hasText: "Show on map" }).tap();
    await page.locator("#close").tap();
    await wait(900);
    const pin = page.locator(".relief .pin", { hasText: "Kumru" });
    // A slow computer is still on its way there.
    let at = await pin.boundingBox();
    for (let before; !before || Math.hypot(at.x - before.x, at.y - before.y) > 0.5; ) {
      before = at;
      await wait(300);
      at = await pin.boundingBox();
    }
    await page.touchscreen.tap(at.x + 13, at.y + 13);
    await wait(900);
    ok("a pin in 3D opens its record", (await title()) === "Kumru Limanı");
    const [over, under] = [await page.locator(".relief .pin.marked").boundingBox(), await page.locator("#sheet").boundingBox()];
    ok(`its pin stays above the page (${Math.round(over.y)} < ${Math.round(under.y)})`, over.y > 0 && over.y + 26 < under.y);
    await shot("3d-open");
    await page.locator('[data-view="2d"]').tap();
    await wait(300);
    ok("back in 2D the pin is still marked", (await page.locator(".mark.on").count()) === 1);
    await shot("2d-open");
    await page.locator("#page .photo").first().tap();
    await page.locator("#viewer").waitFor();
    await wait(200);
    await shot("photo");
    await page.locator("#viewer-close").tap();
    await page.locator("#viewer").waitFor({ state: "hidden" });
    ok("the page is still open after its picture", (await title()) === "Kumru Limanı");
    ok("nothing is wider than the screen", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    await visit("derin");
    ok("Derin does not find the key", (await find("anahtar")) === 0);
    ok("Derin finds the own letter", (await find("mektup")) === 1);

    await page.goto("about:blank");
    await page.goto(`${site}#boran.${key("derin")}`);
    // The code is tried after the page has loaded, which takes a slow machine a moment.
    await page.locator("#wrong").waitFor();
    ok("the code of another player opens nothing", (await page.locator("#wrong").innerText()).includes("did not open"));
    await page.goto("about:blank");
    await page.goto(site);
    await page.locator("#file").setInputFiles(join(copies, "derin.copy"));
    await page.locator("#code").fill(key("derin"));
    await shot("enter");
    await page.locator("#enter button").tap();
    await page.locator(".mark").first().waitFor();
    ok("opens from a file", (await page.title()) === "Sönmeyen Fener");
  } catch (error) {
    await shot("failed");
    ok(error.message.slice(0, 600), false);
  }
  await context.close();
}

await Promise.all(["iPhone 13", "Galaxy S9+"].map(tryOn));
await browser.close();
server.close();
console.log(bad ? `\n${bad} FAILED` : "\nall ok");
process.exitCode = bad ? 1 : 0;
