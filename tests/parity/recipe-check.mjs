// Renders every look and checks that its light reads as light.
//
//   pnpm check:looks [--only halo,ganzfeld] [--recipes file.json] [--times 4,40,47,311]
//
// Fails (exit 1) when, at any of the times:
//   light    a light field's core is under FLOOR times the luminance of what surrounds it
//   ceiling  more than MAX_CEILING of the frame has all three channels on the look's own ceiling
//   crushed  more than MAX_CRUSHED of the frame is at or under level 2 of 255
//
// The ceiling is the brightest level the look reaches, not 255: a tone map can
// park white at 243, and a test for 255 never sees that. Grain, dither and
// vignette are off, since each of them hides a flat patch from the count.
//
// --recipes checks looks that are not in the catalogue yet: a JSON object of
// { name: { preset, layer?, ...config } }, each laid over that preset.
//
// Drives the snapshot page like snapshot.mjs; SNAPSHOT_PAGE and CHROMIUM_PATH
// mean the same here. Frames are engine captures at render scale 1.

import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGE = path.resolve(process.env.SNAPSHOT_PAGE ?? path.join(HERE, "pages/snapshot.html"));
const WIDTH = 960;
const HEIGHT = 600;

// Core over surround, by gradient type. Aperture compares the middle of the
// opening with the wall beside it. The others compare the brightest twentieth
// of the frame with its median. Cove and light wall fill the frame with light,
// so there the floor only asks for a gradient.
const FLOOR = { aperture: 2, chamber: 4, resonance: 2.5, halo: 4, corona: 4, cove: 1.2, lightWall: 1.2 };
const MAX_CEILING = 0.01;
const MAX_CRUSHED = 0.05;
// The first Flow is kept as it shipped, flat white crests included.
const CEILING_EXEMPT = new Set(["flow"]);

function argument(name) {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? undefined : process.argv[at + 1];
}

/** Runs in the page: capture one frame and reduce it to three numbers. */
async function measure({ config, time, width, height }) {
  const shot = await window.__wavrSnapshot(
    { config, state: { grain: 0, debandEnabled: false, vignette: 0 } },
    { time, width, height },
  );
  // colorSpaceConversion "none" keeps the encoded values of a P3 frame.
  const blob = await (await fetch(shot.dataUrl)).blob();
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none" });
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  context.drawImage(bitmap, 0, 0);
  const { data } = context.getImageData(0, 0, width, height);

  const weights = config.colorProfile === "display-p3" ? [0.229, 0.6917, 0.0793] : [0.2126, 0.7152, 0.0722];
  const linear = Array.from({ length: 256 }, (_, i) => {
    const v = i / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const pixels = width * height;
  const luminance = new Float64Array(pixels);
  let top = 0;
  let crushed = 0;
  for (let i = 0; i < pixels; i++) {
    const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    luminance[i] = weights[0] * linear[r] + weights[1] * linear[g] + weights[2] * linear[b];
    top = Math.max(top, r, g, b);
    if (Math.max(r, g, b) <= 2) crushed++;
  }
  let ceiling = 0;
  for (let i = 0; i < pixels; i++) {
    if (Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) >= Math.max(top - 2, 200)) ceiling++;
  }

  const layer = config.layers[0];
  let ratio;
  if (layer.type === "aperture") {
    // The opening's half size, as apertureGradient() works it out.
    const aspect = 2 ** ((Math.min(8, Math.max(1, layer.complexity)) - 4) * 0.42);
    const fit = Math.min(1, width / (aspect * height));
    const halfY = 0.32 * layer.scale * fit * height;
    const halfX = halfY * aspect;
    const core = [0, 0];
    const wall = [0, 0];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dx = Math.abs(x + 0.5 - width / 2);
        const dy = Math.abs(y + 0.5 - height / 2);
        const gap = Math.max(dx - halfX, dy - halfY) / height;
        const part = dx < 0.45 * halfX && dy < 0.45 * halfY ? core : gap > 0.033 && gap < 0.083 ? wall : null;
        if (!part) continue;
        part[0] += luminance[y * width + x];
        part[1]++;
      }
    }
    ratio = core[0] / core[1] / (wall[0] / wall[1]);
  } else {
    const sorted = luminance.slice().sort();
    const from = Math.floor(pixels * 0.95);
    ratio = sorted.subarray(from).reduce((sum, v) => sum + v, 0) / (pixels - from) / Math.max(sorted[pixels >> 1], 1e-4);
  }
  return { ratio, top, ceiling: ceiling / pixels, crushed: crushed / pixels };
}

const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ?? (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined),
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
let failures = 0;
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(PAGE).toString(), { waitUntil: "domcontentloaded" });
  await page.evaluate(() => window.__wavrSnapshotReady);
  const presets = await page.evaluate(() => window.__wavrPresetConfigs);

  let looks = Object.entries(presets);
  const recipes = argument("recipes");
  if (recipes) {
    looks = Object.entries(JSON.parse(fs.readFileSync(recipes, "utf8"))).map(([name, { preset, layer, ...config }]) => {
      if (!presets[preset]) throw new Error(`${name}: no preset "${preset}"`);
      return [name, { ...presets[preset], ...config, layers: [{ ...presets[preset].layers[0], ...layer }] }];
    });
  }
  const only = argument("only")?.split(",");
  if (only) looks = looks.filter(([name]) => only.includes(name));
  if (looks.length === 0) throw new Error("No looks match --only");
  const times = (argument("times") ?? "4,40,47,311").split(",").map(Number);

  const percent = (share) => `${(share * 100).toFixed(1)}%`.padStart(8);
  console.log(`${"look".padEnd(18)}${"type".padEnd(16)}   light   floor     top  ceiling  crushed`);
  for (const [name, config] of looks) {
    const frames = [];
    for (const time of times) frames.push(await page.evaluate(measure, { config, time, width: WIDTH, height: HEIGHT }));
    const ratio = Math.min(...frames.map((f) => f.ratio));
    const ceiling = Math.max(...frames.map((f) => f.ceiling));
    const crushed = Math.max(...frames.map((f) => f.crushed));
    const { type } = config.layers[0];
    const floor = FLOOR[type];
    const faults = [
      floor && ratio < floor && "light",
      ceiling > MAX_CEILING && !CEILING_EXEMPT.has(name) && "ceiling",
      crushed > MAX_CRUSHED && "crushed",
    ].filter(Boolean);
    if (faults.length) failures++;
    console.log(
      `${name.padEnd(18)}${type.padEnd(16)}${`${ratio.toFixed(1)}x`.padStart(8)}${(floor ? `${floor}x` : "-").padStart(8)}` +
        `${String(Math.max(...frames.map((f) => f.top))).padStart(8)} ${percent(ceiling)} ${percent(crushed)}` +
        `${faults.length ? `  FAIL ${faults.join(", ")}` : ""}`,
    );
  }
  console.log(failures ? `\n${failures} of ${looks.length} looks fail` : `\n${looks.length} looks pass`);
} finally {
  await browser.close();
}
if (failures) process.exitCode = 1;
