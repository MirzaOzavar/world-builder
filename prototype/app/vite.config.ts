import { defineConfig } from "vite";

export default defineConfig({
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  // The oldest engine in use: Safari of macOS 26 and current WebView2.
  build: { target: ["safari18", "chrome120"] },
});
