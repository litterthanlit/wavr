import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGradient, type GradientConfig } from "@wavr/core";
import { createFakeGL } from "./test-utils/fake-webgl";

const config: GradientConfig = { layers: [{ type: "corona", colors: [[0, 0, 0], [1, 1, 1]] }] };
let pending: ((t: number) => void) | null = null;
let now = 1000;
let seen: ((entries: { isIntersecting: boolean }[]) => void) | null = null;
let stillListener: (() => void) | null = null;
let still = false;

beforeEach(() => {
  now = 1000;
  still = false;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (cb: (t: number) => void) => { pending = cb; return 1; });
  vi.stubGlobal("cancelAnimationFrame", () => { pending = null; });
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: typeof seen) { seen = callback; }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal("matchMedia", () => ({
    get matches() { return still; },
    addEventListener: (_: string, listener: () => void) => { stillListener = listener; },
    removeEventListener: () => { stillListener = null; },
  }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function mount(options = {}) {
  const fake = createFakeGL();
  const events = new EventTarget();
  const canvas = Object.assign(fake.canvas, {
    isConnected: true,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  });
  const fire = (type: string) => { const e = new Event(type, { cancelable: true }); events.dispatchEvent(e); return e; };
  const gradient = createGradient(canvas, config, options);
  const time = () => [...fake.draws].reverse().find((d) => d.uniforms.u_layerTime !== undefined)?.uniforms.u_layerTime as number;
  return { ...fake, fire, gradient, time };
}
function run(seconds: number) {
  for (let i = 0; i < seconds * 60; i++) { now += 1000 / 60; pending?.(now); }
}

describe("a gradient on somebody else's page", () => {
  it("stops drawing while it cannot be seen", () => {
    const { draws } = mount();
    run(0.2);
    seen!([{ isIntersecting: false }]);
    const count = draws.length;
    run(0.5);
    expect(draws.length).toBe(count);
    seen!([{ isIntersecting: true }]);
    run(0.2);
    expect(draws.length).toBeGreaterThan(count);
  });

  it("draws again after the browser gives the GPU back", () => {
    const { draws, fire, programs } = mount();
    run(0.2);
    expect(fire("webglcontextlost").defaultPrevented).toBe(true);
    const count = draws.length;
    run(0.2);
    expect(draws.length).toBe(count);
    const compiled = programs.length;
    fire("webglcontextrestored");
    run(0.2);
    expect(programs.length).toBeGreaterThan(compiled);
    expect(draws.length).toBeGreaterThan(count);
  });

  it("opens as a still with reduced motion, and plays when told to", () => {
    still = true;
    const { gradient, time } = mount();
    run(1);
    const opening = time();
    run(1);
    expect(time()).toBe(opening);
    gradient.play();
    run(1);
    expect(time()).toBeGreaterThan(opening);
  });

  it("holds when reduced motion is turned on later", () => {
    const { time } = mount();
    run(1);
    still = true;
    stillListener!();
    run(1);
    const held = time();
    run(1);
    expect(time()).toBe(held);
  });

  it("stays paused through an update", () => {
    const { gradient, time } = mount();
    run(1);
    gradient.pause();
    run(1);
    const held = time();
    gradient.update({ grain: 0.2 });
    run(1);
    expect(time()).toBe(held);
  });

  it("reports no lost context when it is destroyed", () => {
    const onError = vi.fn();
    const { gradient, fire } = mount({ onError });
    gradient.destroy();
    fire("webglcontextlost");
    expect(onError).not.toHaveBeenCalled();
  });
});
