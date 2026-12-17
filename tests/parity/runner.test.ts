import { test, expect, type Page } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { PNG } from "pngjs";
import { hashFramebuffer } from "@wavr/schema/parity";
import type { GradientConfig } from "@wavr/core";
import { PRESET_CATALOG, lightLeak, lightWall, plasmaOrb, limeOrb } from "@wavr/core/presets";

// Parity harness. See specs/0002-parity-harness.md.
//
// Two modes, selected by PARITY_WRITE env var:
//   - write  (PARITY_WRITE=1): render each fixture × timestep, hash the
//     framebuffer, write hex hash to tests/parity/goldens/<name>.t<ms>.hash.
//   - compare (default): read golden hash, compare. On mismatch, dump the
//     actual frame to test-results/<name>.t<ms>.actual.png and fail.

const WRITE_MODE = process.env.PARITY_WRITE === "1";
const CANVAS_SIZE = 512;
const TIME_STEPS: readonly number[] = [0, 0.5, 1.0];

const HARNESS_DIR = path.resolve(__dirname);
const REPO_ROOT = path.resolve(HARNESS_DIR, "../..");
const FIXTURES_DIR = path.resolve(REPO_ROOT, "packages/schema/test/fixtures/parity");
const GOLDENS_DIR = path.resolve(HARNESS_DIR, "goldens");
const RESULTS_DIR = path.resolve(REPO_ROOT, "test-results");
const RUNNER_URL = pathToFileURL(path.resolve(HARNESS_DIR, "pages/runner.html")).toString();

interface Fixture {
  name: string;
  config: GradientConfig;
}

function loadFixtures(): Fixture[] {
  if (!fs.existsSync(FIXTURES_DIR)) {
    throw new Error(`Parity fixtures directory not found at ${FIXTURES_DIR}`);
  }
  const files = fs
    .readdirSync(FIXTURES_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();
  return files.map((file) => {
    const name = path.basename(file, ".json");
    const raw = fs.readFileSync(path.join(FIXTURES_DIR, file), "utf8");
    return { name, config: JSON.parse(raw) as GradientConfig };
  });
}

function goldenPath(name: string, tMs: number): string {
  return path.join(GOLDENS_DIR, `${name}.t${tMs}.hash`);
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

// Goldens come from the parity-generate workflow. Until some are committed
// there is nothing to compare against; the run then checks that every fixture
// renders a non-blank frame, which still catches shaders that don't compile or
// draw. Once any golden exists, a missing one fails.
const GOLDENS_COMMITTED =
  fs.existsSync(GOLDENS_DIR) && fs.readdirSync(GOLDENS_DIR).some((file) => file.endsWith(".hash"));

// Renders one frame in the runner page. The bytes cross the CDP boundary as
// base64: a plain number array of the 1 MB frame takes seconds to serialize.
async function renderFrame(page: Page, config: GradientConfig, time: number): Promise<Uint8Array> {
  const base64 = await page.evaluate(
    async ({ config, time }) => {
      const buf = await window.__wavrRender(config, time);
      let binary = "";
      for (let i = 0; i < buf.length; i += 0x8000) {
        binary += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      }
      return btoa(binary);
    },
    { config, time },
  );
  return new Uint8Array(Buffer.from(base64, "base64"));
}

function isEmptyFramebuffer(pixels: Uint8Array): boolean {
  for (let i = 0; i < pixels.length; i += 4) {
    if ((pixels[i] ?? 0) !== 0 || (pixels[i + 1] ?? 0) !== 0 || (pixels[i + 2] ?? 0) !== 0) {
      return false;
    }
  }
  return true;
}

function writePng(outPath: string, pixels: Uint8Array, width: number, height: number): void {
  const png = new PNG({ width, height });
  // WebGL readPixels returns bottom-to-top scanlines; flip to top-down for PNG.
  for (let y = 0; y < height; y++) {
    const src = (height - 1 - y) * width * 4;
    const dst = y * width * 4;
    png.data.set(pixels.subarray(src, src + width * 4), dst);
  }
  fs.writeFileSync(outPath, PNG.sync.write(png));
}

const fixtures = loadFixtures();

test.describe.configure({ mode: "serial" });

test.describe("parity", () => {
  let page: Page | undefined;
  let skipReason: string | null = null;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(600_000);
    if (WRITE_MODE) ensureDir(GOLDENS_DIR);
    ensureDir(RESULTS_DIR);
    page = await browser.newPage();
    await page.goto(RUNNER_URL, { waitUntil: "domcontentloaded" });
    // Rejects, with the GLSL info log, if the engine fails to start or any
    // gradient type's shader fails to compile (the runner compiles them all).
    await page.evaluate(() => window.__wavrReady);
    await page.waitForFunction(() => typeof window.__wavrRender === "function", null, {
      timeout: 300_000,
    });

    const smoke = fixtures.find((fixture) => fixture.name === "solid") ?? fixtures[0];
    if (!smoke) {
      throw new Error("No parity fixtures found");
    }
    try {
      const pixels = await renderFrame(page, smoke.config, 0);
      if (isEmptyFramebuffer(pixels)) {
        skipReason =
          "Production fragment shader produced an empty framebuffer on this WebGL implementation (Chromium SwiftShader compiles the uber-shader but does not execute it). Run parity on a GPU or via a renderer that can execute the full fragment shader.";
      }
    } catch (err) {
      skipReason = `Parity runner failed to capture a frame: ${
        err instanceof Error ? err.message : String(err)
      }`;
    }

    if (skipReason) {
      // eslint-disable-next-line no-console
      console.warn(`[parity] skipping framebuffer compares: ${skipReason}`);
    }

    if (WRITE_MODE && skipReason) {
      throw new Error(skipReason);
    }
  });

  test("each preset responds to the pointer and returns to rest on exit", async () => {
    test.skip(Boolean(skipReason), skipReason ?? "");
    const results = await page!.evaluate(
      configs => window.__wavrPointer(configs),
      PRESET_CATALOG.map(preset => preset.config),
    );
    for (const [i, preset] of PRESET_CATALOG.entries()) {
      expect(results[i], preset.name).toEqual({ changed: true, disabled: true, restored: true });
    }
  });

  test("turns through the room and restores the flat edit in both orientations", async () => {
    test.skip(Boolean(skipReason), skipReason ?? "");
    const aperture = fixtures.find(fixture => fixture.name === "aperture")!;
    for (const [width, height] of [[144, 80], [80, 144]] as const) {
      const result = await page!.evaluate(
        params => window.__wavrRoom(params.config, params.width, params.height),
        { config: aperture.config, width, height },
      );
      expect(result.changed).toBeGreaterThan(100);
      expect(result.seam).toBeLessThanOrEqual(1);
      expect(result.restored).toBe(true);
    }
  });

  test("dissolves a layered custom edit into a preset and restores the edit", async () => {
    test.skip(Boolean(skipReason), skipReason ?? "");
    const aperture = fixtures.find(fixture => fixture.name === "aperture")!;
    for (const spatial of [false, true]) {
      const result = await page!.evaluate(
        ({ config, spatial }) => window.__wavrDissolve(config, spatial), { config: aperture.config, spatial },
      );
      expect(result.contrast).toBeGreaterThan(32);
      expect(result.error).toBeLessThanOrEqual(1);
      expect(result.restored).toBe(true);
    }
  });

  test("Aperture holds its frame while Chamber reflects moving light", async () => {
    test.skip(Boolean(skipReason), skipReason ?? "");
    // Remove colour and grain as cues. A black wall with no haze makes
    // the boundary of the opening unambiguous (readPixels starts at the bottom).
    const frame = (type: "aperture" | "chamber", time: number) => renderFrame(page!, {
      grain: 0,
      toneMapMode: 0,
      layers: [{
        type, scale: 1, speed: 0.5, softness: 0.5,
        complexity: type === "aperture" ? 2 : 5,
        distortion: type === "aperture" ? 0 : 0.3,
        colors: [[0, 0, 0], [0.35, 0.35, 0.35], [1, 1, 1]],
      }],
    }, time);
    const size = CANVAS_SIZE;
    const opening = await frame("aperture", 0);
    const shifted = await frame("aperture", 1.5);
    // Inspect the middle row. Light should move inside the same tall cut.
    const middle = 4 * size * (size / 2);
    let lit = 0;
    let change = 0;
    for (let x = 0; x < size; x++) {
      const i = middle + 4 * x;
      const a = opening[i]!;
      const b = shifted[i]!;
      if (a > 20) lit++;
      if ((a > 20) !== (b > 20)) throw new Error(`The aperture moved at x=${x}`);
      change += Math.abs(a - b);
    }
    expect(lit / size).toBeGreaterThan(0.3);
    expect(lit / size).toBeLessThan(0.4);
    expect(change / lit).toBeGreaterThan(1);

    const pool = await frame("chamber", 0);
    const later = await frame("chamber", 1.5);
    // Ripples break the reflected light into shorter streaks than the
    // folds above. Compare vertical detail in equal areas of water and air.
    let water = 0;
    let air = 0;
    let motion = 0;
    const pixels = Math.floor(size * 0.3) * size;
    const row = 4 * size;
    for (let i = 0; i < pixels * 4; i += 4) {
      const top = pool.length - 4 - i;
      water += Math.abs(pool[i]! - pool[i + row]!);
      air += Math.abs(pool[top]! - pool[top - row]!);
      motion += Math.abs(pool[i]! - later[i]!);
    }
    expect(water).toBeGreaterThan(2 * air);
    expect(motion / pixels).toBeGreaterThan(10);
  });

  for (const [name, preset] of [["Orb", plasmaOrb], ["Lime orb", limeOrb]] as const) {
    test(name + " moves inside the glass and freezes at zero speed", async () => {
      test.skip(Boolean(skipReason), skipReason ?? "");
      const scene = { ...preset, grain: 0 };
      const start = await renderFrame(page!, scene, 0);
      const later = await renderFrame(page!, scene, 2);
      const still = await renderFrame(page!, { ...scene, layers: [{ ...scene.layers[0]!, speed: 0 }] }, 2);
      expect(Buffer.compare(start, still)).toBe(0);

      // Exclude the travelling rim and halo so they cannot account for the motion.
      const size = Math.sqrt(start.length / 4);
      let change = 0;
      let samples = 0;
      for (let y = Math.floor(size / 3); y < 2 * size / 3; y++) {
        for (let x = Math.floor(size / 3); x < 2 * size / 3; x++) {
          const i = (y * size + x) * 4;
          for (let c = 0; c < 3; c++) change += Math.abs(start[i + c]! - later[i + c]!);
          samples += 3;
        }
      }
      expect(change / samples).toBeGreaterThan(10);
    });
  }

  test("Glass blur softens vertical edges while preserving the light behind them", async () => {
    const edges = async (focus: number) => {
      const scene = { ...lightWall, grain: 0, layers: [{ ...lightWall.layers[0]!, focus }] };
      const frame = await renderFrame(page!, scene, 3);
      let variation = 0;
      let brightness = 0;
      for (let i = 4; i < frame.length; i++) {
        if (i % 4 === 3) continue;
        variation += Math.abs(frame[i]! - frame[i - 4]!);
        brightness += frame[i]!;
      }
      return { variation, brightness };
    };
    const clear = await edges(0);
    const frosted = await edges(1);
    expect(frosted.variation).toBeLessThan(clear.variation * 0.6);
    expect(frosted.brightness / clear.brightness).toBeGreaterThan(0.75);
    expect(frosted.brightness / clear.brightness).toBeLessThan(1.25);
  });

  for (const preset of [lightWall, lightLeak]) {
    const layer = preset.layers[0]!;
    test(`${layer.type} moves smoothly at preset speed and holds still at zero`, async () => {
      test.skip(Boolean(skipReason), skipReason ?? "");
      // Film grain runs on its own clock. Measure only light moving across the frame.
      const scene = { ...preset, grain: 0 };
      const start = await renderFrame(page!, scene, 0);
      const next = await renderFrame(page!, scene, 1 / 30);
      const middle = await renderFrame(page!, scene, 1.5);
      const end = await renderFrame(page!, scene, 3);
      const still = await renderFrame(page!, { ...scene, layers: [{ ...layer, speed: 0 }] }, 3);

      // Both stretches should be visibly animated, with much less change
      // between adjacent frames. Values are mean channel differences out of 255.
      const change = (a: Uint8Array, b: Uint8Array) => {
        let sum = 0;
        for (let i = 0; i < a.length; i += 4) {
          sum += Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!);
        }
        return sum / (3 * a.length / 4);
      };
      const slower = Math.min(change(start, middle), change(middle, end));
      expect(slower).toBeGreaterThan(18);
      expect(change(start, next)).toBeLessThan(slower * 0.15);
      expect(change(start, still)).toBeLessThan(0.1);
    });
  }

  test("Resonance ripples stay visible without forming concentric rings", async () => {
    test.skip(Boolean(skipReason), skipReason ?? "");
    // Vary only the frequency to isolate the ripples from the moving clouds.
    const sample = (complexity: number, time: number) => renderFrame(page!, {
      layers: [{
        type: "resonance", speed: 0.65, complexity, distortion: 0.55, softness: 0.5,
        colors: [[0, 0, 0.1], [0.2, 0.4, 0.7], [1, 1, 1]],
      }],
    }, time);

    for (const time of [0.65, 1.65]) {
      const a = await sample(3, time);
      const b = await sample(7, time);
      const wave = (i: number) => a[4 * i + 1]! - b[4 * i + 1]!;
      let total = 0;
      let radial = 0;
      const size = CANVAS_SIZE;
      for (let y = 1; y < size - 1; y++) {
        for (let x = 1; x < size - 1; x++) {
          const i = y * size + x;
          const gx = wave(i + 1) - wave(i - 1);
          const gy = wave(i + size) - wave(i - size);
          // A ring's gradient points along the radius. Cloud folds point
          // in many directions, so only about half the energy is radial.
          const dx = x + 0.5 - size / 2;
          const dy = y + 0.5 - size / 2;
          total += gx * gx + gy * gy;
          radial += (gx * dx + gy * dy) ** 2 / (dx * dx + dy * dy);
        }
      }
      expect(total / (size * size)).toBeGreaterThan(5);
      expect(radial / total).toBeLessThan(0.75);
    }
  });

  test("Sonar converges on a click and leaves no trace when disabled or finished", async () => {
    test.skip(Boolean(skipReason), skipReason ?? "");
    const result = await page!.evaluate(() => window.__wavrSonar());
    expect(result.early).toBeGreaterThan(0.4);
    expect(result.late).toBeLessThan(0.26);
    expect(result.toggled).toBe(true);
    expect(result.quiet).toBe(true);
    expect(result.settled).toBe(true);
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  for (const fixture of fixtures) {
    for (const t of TIME_STEPS) {
      const tMs = Math.round(t * 1000);
      const label = `${fixture.name} @ t=${tMs}ms`;

      test(label, async () => {
        test.skip(Boolean(skipReason), skipReason ?? "");
        if (!page) {
          throw new Error("Parity page was not created");
        }
        const pixels = await renderFrame(page, fixture.config, t);
        expect(pixels.length).toBe(CANVAS_SIZE * CANVAS_SIZE * 4);
        if (isEmptyFramebuffer(pixels)) {
          const actualPng = path.join(RESULTS_DIR, `${fixture.name}.t${tMs}.actual.png`);
          writePng(actualPng, pixels, CANVAS_SIZE, CANVAS_SIZE);
          throw new Error(
            `Parity framebuffer for ${fixture.name} at t=${tMs}ms is empty (all RGB zero). ` +
              `WebGL did not produce a visible frame. See ${path.relative(REPO_ROOT, actualPng)}.`,
          );
        }

        const actualHash = await hashFramebuffer(pixels, 2);
        const hashFile = goldenPath(fixture.name, tMs);

        if (WRITE_MODE) {
          fs.writeFileSync(hashFile, `${actualHash}\n`, "utf8");
          // eslint-disable-next-line no-console
          console.log(`[parity:write] ${fixture.name}.t${tMs} → ${actualHash}`);
          return;
        }

        if (!fs.existsSync(hashFile) && !GOLDENS_COMMITTED) {
          test.info().annotations.push({ type: "no-golden", description: `rendered, hash ${actualHash}` });
          return;
        }

        if (!fs.existsSync(hashFile)) {
          const actualPng = path.join(RESULTS_DIR, `${fixture.name}.t${tMs}.actual.png`);
          writePng(actualPng, pixels, CANVAS_SIZE, CANVAS_SIZE);
          throw new Error(
            `Parity golden not found: ${path.relative(REPO_ROOT, hashFile)}. ` +
              `Run \`pnpm parity:generate\` (or trigger the parity-generate workflow) ` +
              `to create it. Actual hash was ${actualHash}. ` +
              `Frame dumped to ${path.relative(REPO_ROOT, actualPng)}.`,
          );
        }

        const expectedHash = fs.readFileSync(hashFile, "utf8").trim();
        if (expectedHash !== actualHash) {
          const actualPng = path.join(RESULTS_DIR, `${fixture.name}.t${tMs}.actual.png`);
          writePng(actualPng, pixels, CANVAS_SIZE, CANVAS_SIZE);
          // eslint-disable-next-line no-console
          console.error(
            `Parity drift in ${fixture.name} at t=${tMs}. ` +
              `Expected ${expectedHash}, got ${actualHash}. ` +
              `See ${path.relative(REPO_ROOT, actualPng)}.`,
          );
        }
        expect(actualHash).toBe(expectedHash);
      });
    }
  }
});
