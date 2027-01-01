// Applies the settings that change how the whole window looks.
import { backend } from "./backend";
import { bringOver, onSetting, setting } from "./settings";
import { calm } from "./screens";
import { setUpColors } from "./own-colors";

const READING = { small: "0.9", normal: "1", large: "1.2" };

export function setUpAppearance(onError: (error: unknown) => void) {
  bringOver();
  setUpColors();
  const reading = () => document.documentElement.style.setProperty("--reading", READING[setting("reading")]);
  const animations = () => document.body.toggleAttribute("data-calm", calm());
  // The window knows how much room there is, and does not enlarge more than fits.
  let last = 100;
  const size = async () => {
    const wanted = Number(setting("size"));
    if (wanted === 100 && last === 100) return;
    last = wanted;
    await backend.setZoom(wanted);
  };
  const resize = () => void size().catch(onError);
  let timer: number | undefined;
  window.addEventListener("resize", () => {
    clearTimeout(timer);
    timer = window.setTimeout(resize, 200);
  });
  onSetting("size", resize);
  onSetting("reading", reading);
  onSetting("animations", animations);
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", animations);
  reading();
  animations();
  resize();
}
