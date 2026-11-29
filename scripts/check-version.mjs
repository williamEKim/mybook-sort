// Fails if package.json, Cargo.toml and tauri.conf.json disagree (or disagree with a tag passed as argv[2]).
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8")).version;
const conf = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")).version;
const cargo = readFileSync("src-tauri/Cargo.toml", "utf8").match(/^version = "(.*)"$/m)?.[1];
const tag = process.argv[2]?.replace(/^v/, "");

const versions = { "package.json": pkg, "tauri.conf.json": conf, "Cargo.toml": cargo, ...(tag ? { tag } : {}) };
if (new Set(Object.values(versions)).size !== 1) {
  console.error("Version mismatch:", versions);
  process.exit(1);
}
console.log("Versions consistent:", pkg);
