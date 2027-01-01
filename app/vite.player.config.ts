// Builds the page for players into a folder of its own beside the window (dist/player).
import { resolve } from "node:path";
import { defineConfig } from "vite";

const at = (path: string) => resolve(import.meta.dirname, path);

export default defineConfig({
  root: at("player"),
  // It may lie in any folder of an address.
  base: "./",
  build: { outDir: at("dist/player"), emptyOutDir: true, target: ["safari16.4", "chrome110", "firefox115"] },
  worker: { format: "es" },
  plugins: [
    {
      // Files come from the copy of the player, not from the core of Eä.
      name: "stand-in",
      enforce: "pre",
      resolveId: (path) => (/^\.{1,2}\/backend$/.test(path) ? at("player/stand-in.ts") : undefined),
    },
  ],
});
