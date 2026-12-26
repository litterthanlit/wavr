import { describe, expect, it } from "vitest";
import { fromHex, srgbToP3, toHsv, toRgb } from "./color-pick";

describe("the colour picker's model", () => {
  it("comes back to every colour it is given", () => {
    for (const hex of ["#000000", "#ffffff", "#808080", "#ff0000", "#00ff00", "#0000ff", "#ffe3d0", "#120024", "#0a0a0b"]) {
      const color = fromHex(hex);
      expect(toRgb(toHsv(color)), hex).toEqual(color);
    }
  });

  it("keeps its hue and saturation through black, and its hue through grey", () => {
    const black = { h: 280, s: 0.7, v: 0 };
    expect(toHsv(toRgb(black), black)).toEqual(black);
    const grey = { h: 280, s: 0, v: 0.5 };
    expect(toHsv(toRgb(grey), grey)).toEqual(grey);
  });

  it("follows a colour changed elsewhere", () => {
    expect(toHsv([0, 1, 0], { h: 280, s: 0.7, v: 0.4 })).toEqual({ h: 120, s: 1, v: 1 });
    expect(toHsv([0.5, 0.5, 0.5], { h: 280, s: 0.7, v: 0.4 })).toEqual({ h: 280, s: 0, v: 0.5 });
  });

  it("reads a screen colour as P3 without making it more vivid", () => {
    srgbToP3([1, 1, 1]).forEach((c) => expect(c).toBeCloseTo(1, 3));
    const [r, g, b] = srgbToP3([1, 0, 0]);
    expect([r, g, b].map((c) => +c.toFixed(2))).toEqual([0.92, 0.2, 0.14]);
  });
});
