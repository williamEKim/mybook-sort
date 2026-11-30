import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { pwaPlugin } from "./scripts/pwa-plugin.ts";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

// Tauri expects a fixed dev port and no screen clearing so Rust errors stay visible.
// `vite build --mode web` builds the browser/PWA version (dist-web, with manifest, icons and service
// worker from web-public/). Every other mode is the desktop/Android webview bundle in dist.
export default defineConfig(({ mode }) => ({
  clearScreen: false,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { port: 1420, strictPort: true, watch: { ignored: ["**/src-tauri/**", "**/core/**"] } },
  publicDir: mode === "web" ? "web-public" : "public",
  plugins: mode === "web" ? [pwaPlugin()] : [],
  build: { target: "es2022", outDir: mode === "web" ? "dist-web" : "dist", emptyOutDir: true },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
}));
