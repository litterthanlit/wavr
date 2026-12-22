import { afterEach, describe, expect, it, vi } from "vitest";
import { GradientEngine, createLayer, resolveConfig } from "@wavr/core";
import type { EngineState } from "@wavr/core";
import { createFakeGL } from "./test-utils/fake-webgl";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/**
 * Runs the render loop on a display of `hz`, whose callbacks run up to a
 * millisecond after the refresh as they do in a browser. Returns how many
 * refreshes passed between one drawn frame and the next, and the largest
 * change in how far the animation moved from one drawn frame to the next.
 */
function play(maxFrameRate: number, hz: number, seconds = 6) {
  let now = 1000;
  let pending: ((timestamp: number) => void) | null = null;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (callback: (timestamp: number) => void) => {
    pending = callback;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {
    pending = null;
  });

  const fake = createFakeGL();
  const engine = new GradientEngine(fake.canvas, {});
  engine.setMaxFrameRate(maxFrameRate);
  const base = resolveConfig({ layers: [{ type: "lightWall", colors: [[1, 0, 0], [0, 0, 1]] }] });
  const state: EngineState = { ...base, playing: true, layers: [createLayer({ gradientType: "lightWall" })] };
  engine.startLoop(() => state);

  const gaps: number[] = [];
  const steps: number[] = [];
  let lastDrawn = 0;
  let lastTime = engine.getElapsedTime();
  const warmup = hz * 3;
  for (let refresh = 1; refresh <= hz * seconds; refresh++) {
    const timestamp = 1000 + (refresh * 1000) / hz;
    now = timestamp + ((refresh * 7919) % 11) / 11;
    const before = fake.draws.length;
    pending!(timestamp);
    if (fake.draws.length === before) continue;
    if (refresh > warmup) {
      gaps.push(refresh - lastDrawn);
      steps.push(engine.getElapsedTime() - lastTime);
    }
    lastDrawn = refresh;
    lastTime = engine.getElapsedTime();
  }
  engine.stopLoop();
  const jolts = steps.slice(1).map((step, i) => Math.abs(step - steps[i]) * 1000);
  return { gaps: [...new Set(gaps)], joltMs: Math.max(...jolts) };
}

describe("frame pacing", () => {
  it.each([
    [75, 60, 1],
    [75, 75, 1],
    [75, 120, 2],
    [75, 144, 2],
    [60, 60, 1],
    [60, 90, 2],
    [60, 120, 2],
    [60, 144, 3],
    [45, 60, 2],
    [45, 120, 3],
    [30, 60, 2],
    [30, 120, 4],
    [30, 144, 5],
  ])("a %i fps cap on a %i Hz display draws every %i refreshes, evenly", (cap, hz, every) => {
    const { gaps, joltMs } = play(cap, hz);
    expect(gaps).toEqual([every]);
    expect(joltMs).toBeLessThan(0.1);
  });
});
