// Palette registry. To add a palette:
//   1. copy src/palettes/plum.css to src/palettes/<id>.css and change the values
//      (both the light and the dark block; every variable must be defined),
//   2. add `{ id: "<id>", nameKey: "palette.<id>" }` below,
//   3. add "palette.<id>" to every file in src/locales/.
// `npm test` checks that the files, the registry and the contrast ratios agree.
// The CSS files are picked up automatically (see appearance.ts).

export interface PaletteInfo {
  id: string;
  nameKey: string;
}

export const DEFAULT_PALETTE = "plum";

export const PALETTES: readonly PaletteInfo[] = [{ id: "plum", nameKey: "palette.plum" }];

/** Every palette must define these custom properties for both light and dark. */
export const PALETTE_VARS = [
  "--bg",
  "--side",
  "--panel",
  "--raised",
  "--field",
  "--text",
  "--muted",
  "--border",
  "--border-strong",
  "--accent",
  "--accent-text",
  "--pin",
  "--sel",
  "--sel-text",
  "--danger",
  "--danger-bg",
  "--focus",
  "--mark",
  "--chip",
  "--shadow",
  "--warn",
  "--warn-bg",
  "--toast-bg",
  "--toast-text",
  "--toast-action",
  "--backdrop",
] as const;
