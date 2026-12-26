import { describe, expect, it, vi } from "vitest";
import { resolveConfig } from "@wavr/core";
import { aperture, chamber, halo } from "@wavr/core/presets";
import { createArrivals } from "./arrival";
import { useGradientStore, type GradientState } from "./store";

function look(config: typeof aperture, patch: Partial<GradientState> = {}): GradientState {
  useGradientStore.getState().loadPreset({ ...resolveConfig(config), lookId: undefined, activeLayerIndex: 0 });
  return { ...useGradientStore.getState(), ...patch };
}

function stage(reduced = false) {
  const compiled = new Set<string>();
  const engine = {
    isReady: vi.fn((state?: unknown) => compiled.has((state as GradientState).gradientType)),
    refreezeOutgoing: vi.fn<[state: unknown, profile: unknown], boolean>(() => true),
    releaseOutgoing: vi.fn(),
    setElapsedTime: vi.fn(),
  };
  return { engine, compiled, arrive: createArrivals(engine, () => reduced) };
}

describe("arrivals", () => {
  const [a, b, c] = [look(aperture), look(chamber), look(halo)];

  it("keeps the old piece playing until the new one has compiled, then dissolves and lets go", () => {
    const { arrive, compiled, engine } = stage();
    compiled.add("aperture");
    expect(arrive(a, 0)).toBe(a);
    expect(arrive(b, 100)).toBe(a);
    compiled.add("chamber");
    const first = arrive(b, 200);
    expect(first).toMatchObject({ gradientType: "chamber", outgoingWeight: 1 });
    expect(engine.refreezeOutgoing.mock.calls).toEqual([[a, b.colorProfile]]);
    const weights = [300, 620, 1000, 1700].map((t) => arrive(b, t).outgoingWeight!);
    expect(weights).toEqual([...weights].sort((x, y) => y - x));
    expect(weights[1]).toBeCloseTo(0.5, 1);
    expect(engine.releaseOutgoing).not.toHaveBeenCalled();
    expect(arrive(b, 2400)).toBe(b);
    expect(engine.releaseOutgoing).toHaveBeenCalledOnce();
  });

  it("turns to a third piece from the mix on screen, not from either piece", () => {
    const { arrive, compiled, engine } = stage();
    for (const type of ["aperture", "chamber", "halo"]) compiled.add(type);
    arrive(a, 0);
    arrive(b, 100);
    const mix = arrive(b, 500);
    arrive(c, 516);
    expect(engine.refreezeOutgoing).toHaveBeenLastCalledWith(mix, c.colorProfile);
    expect(mix.outgoingWeight).toBeGreaterThan(0.4);
  });

  it("answers a dial at once", () => {
    const { arrive, compiled, engine } = stage();
    compiled.add("aperture");
    arrive(a, 0);
    const turned = { ...a, layers: [{ ...a.layers[0], scale: 1.4 }], scale: 1.4 };
    expect(arrive(turned, 16)).toBe(turned);
    expect(engine.refreezeOutgoing).not.toHaveBeenCalled();
  });

  it("has nothing to dissolve from while no piece has been seen", () => {
    const { arrive, engine } = stage();
    arrive(a, 0);
    expect(arrive(b, 16)).toBe(b);
    expect(engine.refreezeOutgoing).not.toHaveBeenCalled();
  });

  it("is over in a third of a second for someone who asked for less motion", () => {
    const { arrive, compiled } = stage(true);
    compiled.add("aperture").add("chamber");
    arrive(a, 0);
    arrive(b, 0);
    expect(arrive(b, 400)).toBe(b);
  });
});
