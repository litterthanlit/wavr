import { describe, expect, it } from "vitest";
import { colorRole, complexitySlider, shaderControls } from "./shader-controls";

describe("shader controls", () => {
  it("explains the same parameters in the language of each scene", () => {
    expect(shaderControls("aperture", true).map(c => c.label))
      .toEqual(["Speed", "Scale", "Opening width", "Haze", "Light spread"]);
    expect(shaderControls("chamber", true).map(c => c.label))
      .toEqual(["Speed", "Scale", "Fold density", "Turbulence", "Softness"]);
  });

  it("separates the wall’s glass blur from the spread of the lights behind it", () => {
    expect(shaderControls("lightWall", true).slice(-2)).toEqual([
      { key: "softness", label: "Light spread" },
      { key: "focus", label: "Glass blur" },
    ]);
  });

  it("keeps the light meaningful when Aperture loses or gains a stop", () => {
    expect([0, 1, 2, 3].map(i => colorRole("aperture", i, 4))).toEqual(["Wall", "Center", "Glow", "Rim"]);
    expect([0, 1].map(i => colorRole("aperture", i, 2))).toEqual(["Wall", "Light"]);
  });

  it("hides only the sonar frequency when the clouds are quiet", () => {
    const on = shaderControls("resonance", true);
    expect(on).toContainEqual({ key: "complexity", label: "Wave frequency" });
    expect(shaderControls("resonance", false)).toEqual(on.filter(c => c.key !== "complexity"));
    expect(shaderControls("pulse", false)).toEqual(shaderControls("pulse", true));
  });

  it("keeps image controls separate and includes Corona's focus and fill", () => {
    expect(shaderControls("image", true)).toEqual([]);
    expect(shaderControls("corona", false).map(c => c.key))
      .toEqual(["speed", "scale", "complexity", "distortion", "softness", "focus", "fill"]);
  });

  it.each(["halo", "corona"] as const)("shows only the three visible %s levels", type => {
    const levels = [1, 2, 3, 4, 5, 6, 7, 8].map(value => complexitySlider(type, value).value);
    expect(levels).toEqual([1, 1, 2, 2, 2, 3, 3, 3]);
    const slider = complexitySlider(type, 4);
    expect(slider.max).toBe(3);
    expect([1, 2, 3].map(slider.fromSlider)).toEqual([1, 3, 6]);
  });

  it("caps smoke density where the shader stops adding strands", () => {
    expect(complexitySlider("inkSmoke", 8)).toMatchObject({ max: 7, value: 7 });
    expect(complexitySlider("aperture", 8)).toMatchObject({ max: 8, value: 8 });
  });
});
