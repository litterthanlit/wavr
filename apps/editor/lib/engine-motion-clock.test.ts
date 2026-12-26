import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GradientEngine, createLayer, resolveConfig } from "@wavr/core";
import type { EngineState } from "@wavr/core";
import { createFakeGL } from "./test-utils/fake-webgl";

beforeAll(() => {
  if (typeof ImageData === "undefined") {
    (globalThis as Record<string, unknown>).ImageData = class {
      constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
    };
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const FRAME = 1000 / 60;

function sceneAt(speed: number, playing = true): EngineState {
  const base = resolveConfig({ layers: [{ type: "chamber", colors: [[1, 0, 0], [0, 0, 1]] }] });
  return { ...base, playing, layers: [createLayer({ gradientType: "chamber", speed })] };
}

function setup(initial: EngineState) {
  let now = 1000;
  let pending: ((timestamp: number) => void) | null = null;
  let state = initial;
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
  const layerTime = () => [...fake.draws].reverse().find((d) => d.uniforms.u_layerTime !== undefined)!
    .uniforms.u_layerTime as number;
  /** Runs animation frames for `seconds`, `ms` apart, and returns the layer's time after each. */
  const run = (seconds: number, ms = FRAME) => {
    const times: number[] = [];
    for (let i = 0; i < Math.round((seconds * 1000) / ms); i++) {
      now += ms;
      pending!(now);
      times.push(layerTime());
    }
    return times;
  };
  engine.startLoop(() => state);
  return { ...fake, engine, run, layerTime, set: (next: EngineState) => { state = next; } };
}

describe("the motion clock", () => {
  it("holds a paused piece still while its speed changes", () => {
    const h = setup(sceneAt(0.5));
    h.run(600, 100);
    h.set(sceneAt(0.5, false));
    h.run(5);
    const held = h.layerTime();
    expect(held).toBeGreaterThan(100);
    for (const speed of [0.51, 0.9, 0, 2]) {
      h.set(sceneAt(speed, false));
      h.run(0.1);
      expect(h.layerTime()).toBe(held);
    }
  });

  it("moves on from the same moment when the speed of a playing piece changes", () => {
    const h = setup(sceneAt(0.5));
    h.run(600, 100);
    const before = h.layerTime();
    h.set(sceneAt(1));
    const [after] = h.run(FRAME / 1000);
    expect(after - before).toBeGreaterThan(0);
    // One frame at twice the speed and at most 1.5x the pace.
    expect(after - before).toBeLessThan(0.03);
  });

  it("eases to rest on pause, then lets the loop sleep", () => {
    const h = setup(sceneAt(1));
    h.run(10);
    h.set(sceneAt(1, false));
    const start = h.layerTime();
    const times = h.run(4);
    const steps = times.map((t, i) => t - (times[i - 1] ?? start));
    expect(steps[1]).toBeGreaterThan(0.005);
    expect(steps.slice(2).every((step, i) => step <= steps[i + 1])).toBe(true);
    expect(times[times.length - 1] - start).toBeLessThan(0.4);

    const drawn = h.draws.length;
    h.run(1);
    expect(h.draws.length).toBe(drawn);
  });

  it("does not leap after a stall", () => {
    const h = setup(sceneAt(1));
    h.run(10);
    const before = h.layerTime();
    h.run(5, 5000);
    expect(h.layerTime() - before).toBeLessThan(0.2);
  });

  it("captures an explicit time as time x speed, whatever has played", () => {
    const h = setup(sceneAt(0.5));
    h.run(20, 50);
    h.set(sceneAt(1.7));
    h.run(1);
    const live = h.layerTime();
    h.engine.captureImageData({ state: sceneAt(0.3), time: 12 });
    expect(h.layerTime()).toBeCloseTo(3.6);
    h.engine.captureImageData();
    expect(h.layerTime()).toBe(live);
  });

  it("hands the live moment to another renderer", () => {
    const h = setup(sceneAt(0.5));
    h.run(20, 50);
    h.set(sceneAt(1.7));
    h.run(1);
    const other = createFakeGL();
    const renderer = new GradientEngine(other.canvas, {});
    renderer.setMotionClock(h.engine.getMotionClock());
    renderer.render(sceneAt(1.7));
    expect(other.draws[0].uniforms.u_layerTime).toBe(h.layerTime());
  });
});
