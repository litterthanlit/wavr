import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

// Bundle the same darkroom styles and thumbnails for offline Shadow DOM previews.
const editor = resolve("../../apps/editor");
const read = (path: string) => readFileSync(resolve(editor, path), "utf8");
const tokens = read("lib/litt/tokens.css").replaceAll(":root", ":host");
const thumbs = Object.fromEntries(
  readdirSync(editor + "/public/presets")
    .filter((file) => file.endsWith(".webp"))
    .map((file) => [
      file.slice(0, -5),
      "data:image/webp;base64," +
        readFileSync(editor + "/public/presets/" + file).toString("base64"),
    ]),
);
export const define = {
  INSTRUMENT_CSS: JSON.stringify(
    tokens + "\n" + read("app/editor/instrument.css"),
  ),
  THUMBNAILS: JSON.stringify(thumbs),
};
