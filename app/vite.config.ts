import { defineConfig } from "vite";
import { version } from "./package.json";
import { NOTES } from "./src/patch-notes";

// The window after an update would have nothing to say.
if (NOTES[0].version !== version) throw new Error(`Version ${version} has no note at the top of src/patch-notes.ts.`);

export default defineConfig({
  clearScreen: false,
  server: { port: 5174, strictPort: true },
  // The oldest engine in use: Safari of macOS 26 and current WebView2.
  build: { target: ["safari18", "chrome120"] },
});
