import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GradientEngine, copyMotionClock, createGradient, createLayer, playClock, resolveConfig, type EngineState } from "@wavr/core";
import { createFakeGL } from "./test-utils/fake-webgl";

const FRAME = 1000 / 60;
let now = 1000;
let pending: ((t: number) => void) | null = null;

beforeEach(() => {
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (cb: (t: number) => void) => { pending = cb; return 1; });
  vi.stubGlobal("cancelAnimationFrame", () => { pending = null; });
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", new EventTarget());
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function run(seconds: number) {
  for (let i = 0; i < Math.round(seconds * 60); i++) { now += FRAME; pending!(now); }
}
function scene(speed = 1, playing = true): EngineState {
  const base = resolveConfig({ layers: [{ type: "flow", colors: [[1, 0, 0], [0, 0, 1]] }] });
  return { ...base, playing, layers: [createLayer({ gradientType: "flow", speed })] };
}
const shown = (fake: ReturnType<typeof createFakeGL>) =>
  [...fake.draws].reverse().find((d) => d.uniforms.u_layerTime !== undefined)!.uniforms.u_layerTime as number;

describe("the loop's clock", () => {
  it("records five seconds of the piece as the screen plays them", () => {
    const engine = new GradientEngine(createFakeGL().canvas, {});
    const state = scene();
    engine.setElapsedTime(100);
    engine.startLoop(() => state);
    run(4);
    const start = engine.getMotionClock();
    run(5);
    const screen = engine.getMotionClock().layers[0] - start.layers[0];
    // What exportVideo does with the clock it is handed.
    const video = copyMotionClock(start);
    for (let i = 0; i < 300; i++) playClock(video, 1 / 60, state.layers);
    expect(video.layers[0] - start.layers[0]).toBeCloseTo(screen, 1);
  });

  function handle() {
    const fake = createFakeGL();
    Object.assign(fake.canvas, { addEventListener() {} });
    const h = createGradient(fake.canvas, { layers: [{ type: "flow", colors: [[1, 0, 0], [0, 0, 1]], speed: 1 }] });
    return { fake, h };
  }
  it("setTime() right after pause() lands on that time", () => {
    const { fake, h } = handle();
    run(5);
    h.pause();
    h.setTime(20);
    run(2);
    expect(shown(fake)).toBeCloseTo(20);
  });
  it("setTime() and setTimelineProgress() repaint a paused gradient (scrollLinked)", () => {
    const { fake, h } = handle();
    h.pause();
    run(2);
    h.setTime(30);
    run(0.1);
    expect(shown(fake)).toBeCloseTo(30);
    h.setTimelineProgress(0.5);
    run(0.1);
    expect(shown(fake)).toBeCloseTo(5);
  });
  it("leaving a playing preview returns a paused editor to its exact moment", () => {
    const engine = new GradientEngine(createFakeGL().canvas, {});
    let state = scene(1, false);
    engine.setElapsedTime(100);
    engine.startLoop(() => state);
    run(1);
    const restore = engine.beginPreview();
    state = scene();
    run(5);
    restore();
    state = scene(1, false);
    run(2);
    expect(engine.getElapsedTime()).toBe(100);
  });
  it("a light piece gets its sharpness back after a heavy one, though it is already compiled", () => {
    const engine = new GradientEngine(createFakeGL().canvas, {});
    engine.setAdaptiveRenderScale({ minScale: 0.6, targetFps: 45 });
    const make = (type: "halo" | "resonance") => ({ ...scene(), layers: [createLayer({ gradientType: type })] });
    const scenes = { halo: make("halo"), resonance: make("resonance") };
    let type: "halo" | "resonance" = "halo";
    engine.startLoop(() => scenes[type]);
    const scale = () => engine.getMetrics().renderScale;
    const play = (seconds: number) => {
      for (const end = now + seconds * 1000; now < end;) {
        const cost = type === "halo" ? 9 : 2 + 22 * scale() ** 2;
        now += Math.ceil(cost / FRAME) * FRAME;
        pending!(now);
      }
    };
    play(5); type = "resonance"; play(300);
    expect(scale()).toBeLessThan(1);
    type = "halo"; play(60);
    expect(scale()).toBe(1);
  });
});
