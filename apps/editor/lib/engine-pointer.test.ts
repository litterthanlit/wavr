import { afterEach, describe, expect, it, vi } from "vitest";
import { GRADIENT_TYPE_IDS, GradientEngine, createLayer, resolveConfig } from "@wavr/core";
import type { EngineState } from "@wavr/core";
import {
  RIPPLE_DURATION,
  createPointerState,
  pointerVelocity,
  setPointerTarget,
  settlePointer,
  stepPointer,
} from "../../../packages/core/src/pointer";
import { createFakeGL } from "./test-utils/fake-webgl";

// The fake canvas is 16 x 8: aspect 2.
const ASPECT = 2;

function stateWith(overrides: Partial<EngineState> = {}): EngineState {
  const base = resolveConfig({ layers: [] });
  return { ...base, layers: [createLayer({ gradientType: "lightWall" })], ...overrides };
}

function setup() {
  const fake = createFakeGL();
  const engine = new GradientEngine(fake.canvas, {});
  /** Renders and returns the layer pass and the post pass of that frame. */
  const frame = (state: EngineState) => {
    const from = fake.draws.length;
    engine.render(state);
    const drawn = fake.draws.slice(from);
    return { layer: drawn.find((d) => fake.programOf(d)?.gradientId === GRADIENT_TYPE_IDS.lightWall)!, post: drawn[drawn.length - 1], drawn };
  };
  return { engine, ...fake, frame };
}

describe("engine pointer uniforms", () => {
  it("has no mouse effect before the first pointer event", () => {
    const { frame } = setup();
    const { layer } = frame(stateWith());
    expect(layer.uniforms.u_mousePresence).toBe(0);
    expect(layer.uniforms.u_mouseSmooth).toEqual([0.5, 0.5]);
    expect(layer.uniforms.u_mouseVelocity).toEqual([0, 0]);
  });

  it("stays absent however long the loop runs without a pointer", () => {
    const { engine, frame } = setup();
    for (let i = 0; i < 120; i++) engine.advancePointer(1 / 60);
    expect(frame(stateWith()).layer.uniforms.u_mousePresence).toBe(0);
  });

  it("setMouse implies presence, eases it in, and jumps to the first position", () => {
    const { engine, frame } = setup();
    engine.setMouse(0.3, 0.7);
    // Before any time has passed it is not visible yet, but it is already where it entered.
    let { layer } = frame(stateWith());
    expect(layer.uniforms.u_mousePresence).toBe(0);
    expect(layer.uniforms.u_mouseSmooth).toEqual([0.3, 0.7]);

    engine.advancePointer(1 / 60);
    layer = frame(stateWith()).layer;
    expect(layer.uniforms.u_mousePresence).toBeGreaterThan(0);
    expect(layer.uniforms.u_mousePresence).toBeLessThan(0.2);

    for (let i = 0; i < 60; i++) engine.advancePointer(1 / 60);
    layer = frame(stateWith()).layer;
    expect(layer.uniforms.u_mousePresence).toBe(1);
    expect(layer.uniforms.u_mouseVelocity).toEqual([0, 0]);
  });

  it("setPointerActive(false) fades the effect out where the pointer was", () => {
    const { engine, frame } = setup();
    engine.setMouse(0.8, 0.2);
    engine.settlePointer();
    expect(frame(stateWith()).layer.uniforms.u_mousePresence).toBe(1);

    engine.setPointerActive(false);
    engine.advancePointer(0.1);
    let { layer } = frame(stateWith());
    expect(layer.uniforms.u_mousePresence).toBeGreaterThan(0);
    expect(layer.uniforms.u_mousePresence).toBeLessThan(1);

    for (let i = 0; i < 300; i++) engine.advancePointer(1 / 60);
    layer = frame(stateWith()).layer;
    expect(layer.uniforms.u_mousePresence).toBe(0);
    expect(layer.uniforms.u_mouseSmooth).toEqual([0.8, 0.2]);
  });

  it("hands the shaders velocity in canvas heights per second, not uv", () => {
    const { engine, frame } = setup();
    engine.setMouse(0.2, 0.5);
    engine.settlePointer();
    engine.setMouse(0.6, 0.5);
    engine.advancePointer(1 / 60);

    const expected = createPointerState();
    setPointerTarget(expected, 0.2, 0.5);
    settlePointer(expected);
    setPointerTarget(expected, 0.6, 0.5);
    stepPointer(expected, 1 / 60);
    const [vx] = pointerVelocity(expected, ASPECT);

    const { layer } = frame(stateWith());
    const velocity = layer.uniforms.u_mouseVelocity as number[];
    expect(velocity[0]).toBeCloseTo(vx, 9);
    expect(velocity[0]).toBeGreaterThan(0);
    expect(velocity[1]).toBe(0);
    // The smoothed position is between the old and the new target: no overshoot.
    const smooth = layer.uniforms.u_mouseSmooth as number[];
    expect(smooth[0]).toBeGreaterThan(0.2);
    expect(smooth[0]).toBeLessThan(0.6);
  });

  it("hands the shaders the body behind the finger", () => {
    const { engine, frame } = setup();
    const state = stateWith({ layers: [createLayer({ gradientType: "halo" })] });
    engine.setMouse(0.2, 0.5);
    engine.settlePointer();
    engine.setMouse(0.8, 0.5);
    for (let i = 0; i < 18; i++) engine.advancePointer(1 / 60);
    const [layer] = frame(state).drawn;
    expect((layer.uniforms.u_mouseSmooth as number[])[0]).toBeCloseTo(0.8, 2);
    expect((layer.uniforms.u_mouseBody as number[])[0]).toBeGreaterThan(0.25);
    expect((layer.uniforms.u_mouseBody as number[])[0]).toBeLessThan(0.6);
    expect(layer.uniforms.u_mouseBodyPresence).toBe(1);
  });

  it("settlePointer puts the smoothed pointer on its target at rest", () => {
    const { engine, frame } = setup();
    engine.setMouse(0.1, 0.9);
    engine.settlePointer();
    engine.setMouse(0.9, 0.1);
    engine.advancePointer(1 / 60);
    engine.settlePointer();
    const { layer } = frame(stateWith());
    expect(layer.uniforms.u_mouseSmooth).toEqual([0.9, 0.1]);
    expect(layer.uniforms.u_mouseVelocity).toEqual([0, 0]);
    expect(layer.uniforms.u_mousePresence).toBe(1);
  });
});

describe("render loop and the pointer", () => {
  let nowMs = 1000;
  let queue: Array<(timestamp: number) => void> = [];

  function loopSetup(state: EngineState) {
    nowMs = 1000;
    queue = [];
    vi.spyOn(performance, "now").mockImplementation(() => nowMs);
    vi.stubGlobal("requestAnimationFrame", (callback: (timestamp: number) => void) => {
      queue.push(callback);
      return queue.length;
    });
    vi.stubGlobal("cancelAnimationFrame", () => {
      queue = [];
    });
    const setupResult = setup();
    let current = state;
    const sample = vi.fn(() => current);
    setupResult.engine.startLoop(sample);
    /** Runs `count` animation frames `ms` apart and returns how many of them drew. */
    const run = (count: number, ms = 1000 / 60) => {
      let drew = 0;
      for (let i = 0; i < count; i++) {
        nowMs += ms;
        const before = setupResult.draws.length;
        queue.shift()?.(nowMs);
        if (setupResult.draws.length > before) drew++;
      }
      return drew;
    };
    return { ...setupResult, run, sample, setState: (next: EngineState) => { current = next; } };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("restores engine time and discards a preview pulse without starting another loop", () => {
    const state = stateWith({ playing: true });
    state.layers = [createLayer({ gradientType: "resonance" })];
    const { run, engine, frame } = loopSetup(state);
    run(3);
    const start = engine.getElapsedTime();
    for (let i = 0; i < 10; i++) {
      const restore = engine.beginPreview();
      run(1, 200);
      expect(engine.getElapsedTime()).toBe(start);
      engine.triggerRipple(0.5, 0.5);
      run(2, 100);
      expect(engine.getElapsedTime()).toBeGreaterThan(start);
      expect(frame(state).drawn[0].uniforms.u_rippleTime).toBeLessThan(RIPPLE_DURATION);
      restore();
      run(1, 200);
      expect(engine.getElapsedTime()).toBe(start);
      expect(frame(state).drawn[0].uniforms.u_rippleTime).toBe(RIPPLE_DURATION);
      expect(queue).toHaveLength(1);
    }
  });

  it("samples only frames admitted by the frame rate cap", () => {
    const { run, engine, sample } = loopSetup(stateWith({ playing: true }));
    engine.setMaxFrameRate(30);
    sample.mockClear();
    expect(run(120, 10)).toBe(30);
    expect(sample).toHaveBeenCalledTimes(30);
  });

  it("paused: draws the first frame (startLoop draws it at once), then idles", () => {
    const { run, engine, draws } = loopSetup(stateWith({ playing: false }));
    expect(draws.length).toBeGreaterThan(0);
    expect(run(30)).toBe(0);
    expect(engine.getElapsedTime()).toBe(0);
  });

  it("paused: the pointer still answers, then the loop goes idle again", () => {
    const { run, engine, draws, frame } = loopSetup(stateWith({ playing: false }));
    expect(run(10)).toBe(0);

    engine.setMouse(0.4, 0.6);
    // Draws every frame while the presence settles (about 0.45 s) ...
    expect(run(20)).toBe(20);
    // ... and stops once it has.
    run(120);
    const settled = draws.length;
    expect(run(60)).toBe(0);
    expect(draws.length).toBe(settled);

    // The animation clock never moved, and the last frame had the effect fully on.
    expect(engine.getElapsedTime()).toBe(0);
    expect(frame(stateWith({ playing: false })).layer.uniforms.u_mousePresence).toBe(1);

    // Leaving fades it out the same way, until the body has let go too.
    engine.setPointerActive(false);
    expect(run(20)).toBe(20);
    run(280);
    expect(run(30)).toBe(0);
    expect(frame(stateWith({ playing: false })).layer.uniforms.u_mousePresence).toBe(0);
  });

  it("paused: Sonar follows the click and draws one settled frame without a post ring", () => {
    const layer = createLayer({ gradientType: "resonance" });
    const state = stateWith({ layers: [layer], playing: false });
    const { run, engine, draws, programOf, setState } = loopSetup(state);
    const clouds = () => [...draws].reverse().find(d => programOf(d)?.gradientId === GRADIENT_TYPE_IDS.resonance)!;
    engine.triggerRipple(0.28, 0.63);
    expect(run(2, 300)).toBe(2);
    expect(clouds().uniforms.u_sonarEnabled).toBe(1);
    expect(clouds().uniforms.u_rippleOrigin).toEqual([0.28, 0.63]);
    expect(draws.at(-1)?.uniforms.u_rippleEnabled).toBeUndefined();
    run(5, 300);
    expect(clouds().uniforms.u_rippleTime).toBe(RIPPLE_DURATION);
    expect(run(2)).toBe(0);

    setState({ ...state, layers: [{ ...layer, sonarEnabled: false }] });
    run(1);
    expect(clouds().uniforms.u_sonarEnabled).toBe(0);
    engine.triggerRipple(0.2, 0.5);
    expect(run(5)).toBe(0);
  });

  it("paused: ignores clicks outside Resonance", () => {
    const { run, engine } = loopSetup(stateWith({ playing: false }));
    engine.triggerRipple(0.5, 0.5);
    expect(run(30)).toBe(0);
  });

});
