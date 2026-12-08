// Sanity checks for the browser/PWA build (run after `npm run build:web`, also in CI).
// A broken service worker or manifest only shows up after deployment, so catch it here.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = "dist-web";
const problems = [];
const need = (cond, msg) => cond || problems.push(msg);
const file = (p) => join(dir, p);

for (const f of ["index.html", "sw.js", "manifest.webmanifest"]) need(existsSync(file(f)), `missing ${dir}/${f}`);
if (problems.length) done();

const html = readFileSync(file("index.html"), "utf8");
need(html.includes('rel="manifest"'), "index.html does not link the manifest");
need(html.includes('rel="apple-touch-icon"'), "index.html has no apple-touch-icon");
need(html.includes('name="theme-color"'), "index.html has no theme-color meta tag");
need(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), "index.html contains an inline <script> (blocked by the Content-Security-Policy in vercel.json)");

const manifest = JSON.parse(readFileSync(file("manifest.webmanifest"), "utf8"));
need(manifest.display === "standalone", "manifest display is not standalone");
need(manifest.start_url === "/" && manifest.scope === "/", "manifest start_url/scope must be /");
need(manifest.icons?.some((i) => i.sizes === "192x192") && manifest.icons?.some((i) => i.sizes === "512x512"), "manifest needs 192 and 512 icons");
need(manifest.icons?.some((i) => i.purpose === "maskable"), "manifest has no maskable icon");
for (const icon of manifest.icons ?? []) need(existsSync(file(icon.src)), `manifest icon missing: ${icon.src}`);
need(existsSync(file("icons/apple-touch-icon.png")), "missing icons/apple-touch-icon.png");

const sw = readFileSync(file("sw.js"), "utf8");
const list = /const FILES = (\[[\s\S]*?\]);/.exec(sw);
need(list, "sw.js has no precache list");
if (list) {
  const files = JSON.parse(list[1]);
  need(files.includes("/index.html") && files.includes("/manifest.webmanifest"), "precache list lacks index.html or the manifest");
  need(files.some((f) => f.startsWith("/assets/") && f.endsWith(".js")), "precache list has no JavaScript bundle");
  for (const f of files) if (f !== "/") need(existsSync(file(f.slice(1))), `precached file does not exist: ${f}`);
  need(!files.includes("/sw.js"), "sw.js must not precache itself");

  // The cover icon sprite is bundled into the JavaScript (src/bookCards.ts imports it ?raw), so offline covers need every
  // symbol of assets/cover-icons.svg inside a precached script.
  const symbols = [...readFileSync("assets/cover-icons.svg", "utf8").matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]);
  need(symbols.length > 0, "assets/cover-icons.svg has no <symbol id> (cannot check the sprite)");
  const scripts = files
    .filter((f) => f.endsWith(".js") && existsSync(file(f.slice(1))))
    .map((f) => readFileSync(file(f.slice(1)), "utf8"))
    .join("\n");
  const missing = symbols.filter((id) => !new RegExp(`<symbol id=\\\\?["']${id}\\\\?["']`).test(scripts));
  need(missing.length === 0, `cover icon sprite not precached: missing symbols ${missing.join(", ")}`);
}
need(/mybooksort-[0-9a-f]{12}/.test(sw), "sw.js has no content-based cache version");

done();

function done() {
  if (problems.length) {
    console.error("Web build check failed:\n - " + problems.join("\n - "));
    process.exit(1);
  }
  console.log("Web build check passed.");
}
