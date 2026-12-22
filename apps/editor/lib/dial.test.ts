import { describe, expect, it } from "vitest";
import { GRADIENT_TYPES } from "@wavr/core";
import { LOOKS } from "@wavr/core/presets";
import { DIAL_TRAVEL_PX, dialPosition, dialValue, turnDial } from "./dial";
import { controlRange, shaderControls } from "./shader-controls";

describe("dials", () => {
  it.each(GRADIENT_TYPES)("%s: every dial reaches both ends and gives back the value it shows", (type) => {
    for (const { key } of shaderControls(type, true)) {
      const range = controlRange(type, key, 8);
      expect(dialValue(0, range)).toBe(range.min);
      expect(dialValue(1, range)).toBe(range.max);
      for (let value = range.min; value <= range.max; value += range.step * 7) {
        expect(dialValue(dialPosition(value, range), range)).toBeCloseTo(value, 2);
      }
    }
  });

  it.each(LOOKS.map((look) => [look.id, look.config.layers[0]] as const))(
    "%s: its own scale and speed are within reach",
    (_, layer) => {
      for (const [key, value] of [["scale", layer.scale ?? 1], ["speed", layer.speed ?? 0.4]] as const) {
        const range = controlRange(layer.type, key, 8);
        const shown = range.toDial ? range.toDial(value) : value;
        expect(shown).toBeGreaterThanOrEqual(range.min);
        expect(shown).toBeLessThanOrEqual(range.max);
      }
    },
  );

  it("rests an untouched scale at the middle of its travel", () => {
    expect(dialPosition(1, controlRange("aperture", "scale", 8))).toBeCloseTo(0.5, 2);
  });

  it("turns up toward closer on every piece", () => {
    const liquid = controlRange("liquidChrome", "scale", 8);
    expect(liquid.toDial!(0.8)).toBeGreaterThan(liquid.toDial!(1.2));
    expect(liquid.fromDial!(liquid.toDial!(1.37))).toBeCloseTo(1.37);
  });

  it("follows the axis that moved further and never cancels a diagonal", () => {
    expect(turnDial(0, 0, -DIAL_TRAVEL_PX, false)).toBe(1);
    expect(turnDial(0, DIAL_TRAVEL_PX, 0, false)).toBe(1);
    expect(turnDial(0.5, -20, -30, false)).toBeGreaterThan(0.5);
    expect(turnDial(0.5, 0, -10, true) - 0.5).toBeCloseTo((turnDial(0.5, 0, -10, false) - 0.5) / 5);
  });
});
