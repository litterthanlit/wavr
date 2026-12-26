import { describe, expect, it } from "vitest";
import {
  EFFECT_DEFINITIONS,
  EFFECT_REGISTRY,
  defaultParamsForEffect,
  getEffectDefinition,
  listAnimatableEffectPaths,
} from "../src";

describe("effect registry", () => {
  it("defines the current global effects once with pass and property metadata", () => {
    expect(EFFECT_DEFINITIONS.length).toBe(2);
    expect(EFFECT_REGISTRY.deband).toMatchObject({
      id: "deband",
      category: "color",
      passType: "single-pass",
    });
    expect(EFFECT_REGISTRY.realBloom).toMatchObject({
      id: "realBloom",
      passType: "multi-pass",
    });
  });

  it("exposes defaults and animatable property paths for generated UI/timeline work", () => {
    expect(defaultParamsForEffect("deband")).toEqual({
      enabled: true,
      strength: 1,
    });
    expect(listAnimatableEffectPaths("deband")).toEqual([
      "effects.deband.params.strength",
    ]);
    expect(getEffectDefinition("deband").properties.map((property) => property.path)).toEqual([
      "params.enabled",
      "params.strength",
    ]);
  });
});
