import type { GradientType } from "@wavr/core";
import { times, type ValueFormat } from "./units";

export type ShaderControlKey = "speed" | "scale" | "complexity" | "distortion" | "softness" | "focus" | "fill";
type Control = { readonly key: ShaderControlKey; readonly label: string };

function controls(complexity: string, distortion: string, softness = "Softness"): readonly Control[] {
  return [
    { key: "speed", label: "Speed" },
    { key: "scale", label: "Scale" },
    { key: "complexity", label: complexity },
    { key: "distortion", label: distortion },
    { key: "softness", label: softness },
  ];
}

function without(key: ShaderControlKey, list: readonly Control[]): readonly Control[] {
  return list.filter(control => control.key !== key);
}

// Keep shared controls in the same positions while naming the visible result.
// A dial that changes nothing you can see is left out: tests/parity/dials.test.ts.
const byShader: Record<GradientType, readonly Control[]> = {
  aperture: controls("Opening width", "Haze", "Light spread"),
  chamber: controls("Fold density", "Turbulence"),
  cove: controls("Light pools", "Drift", "Light spread"),
  resonance: without("complexity", controls("", "Refraction")),
  halo: controls("Rings", "Sway", "Glow width"),
  corona: [
    ...without("softness", controls("Ray detail", "Sway")),
    { key: "focus", label: "Focus" },
    { key: "fill", label: "Fill" },
  ],
  lightWall: [
    ...controls("Panel density", "Refraction", "Light spread"),
    { key: "focus", label: "Glass blur" },
  ],
  horizonGlow: without("complexity", controls("", "Shimmer", "Glow width")),
  lightLeak: controls("Flare strength", "Wobble"),
  liquidChrome: controls("Ripple density", "Relief"),
  iridescentFoil: controls("Fold density", "Relief"),
  inkSmoke: without("softness", controls("Strand density", "Curl")),
  plasmaOrb: [
    ...controls("Density", "Turbulence"),
    { key: "fill", label: "Core intensity" },
  ],
  flow: controls("Ribbon density", "Turbulence"),
  flow2: controls("Ribbon density", "Turbulence"),
  pulse: without("complexity", controls("", "Wobble")),
  image: [], // Image scale and offsets belong to the source controls.
};

export function shaderControls(type: GradientType): readonly Control[] {
  return byShader[type];
}

// Halo loops and Corona detail change only at 3 and 6. Ink smoke saturates
// at 7. Display only distinct settings without rewriting loaded projects.
export function complexitySlider(type: GradientType, value: number) {
  if (type === "halo" || type === "corona") {
    return {
      value: value >= 6 ? 3 : value >= 3 ? 2 : 1,
      max: 3,
      fromSlider: (level: number) => level === 3 ? 6 : level === 2 ? 3 : 1,
    };
  }
  const max = type === "inkSmoke" ? 7 : 8;
  return { value: Math.min(value, max), max, fromSlider: (level: number) => level };
}

// Up brings these four's detail closer only if the parameter goes down.
const zoomsOut: ReadonlySet<GradientType> = new Set(["liquidChrome", "iridescentFoil", "inkSmoke", "resonance"]);

export interface DialRange {
  min: number;
  max: number;
  step: number;
  format?: ValueFormat;
  /** The value at `t` of the travel is min + (max - min) * t^power, so the useful part of the range gets most of the turn. */
  power?: number;
  /** The parameter as the dial shows it and back. The two are inverses. */
  toDial?: (value: number) => number;
  fromDial?: (value: number) => number;
}

/** How far each dial turns. Cove's wall tiles below 0.9, and past these ends every piece goes blank or white. */
export function controlRange(type: GradientType, key: ShaderControlKey, levels: number): DialRange {
  switch (key) {
    case "speed":
      return { min: 0, max: 1.5, step: 0.01, format: times, power: 2 };
    case "scale": {
      if (type === "cove") return { min: 0.9, max: 1.8, step: 0.01, format: times };
      const range = { min: 0.5, max: 2, step: 0.01, format: times, power: 1.585 };
      const invert = (value: number) => 1 / Math.max(value, 0.01);
      return zoomsOut.has(type) ? { ...range, toDial: invert, fromDial: invert } : range;
    }
    case "complexity":
      return { min: 1, max: levels, step: 1 };
    default:
      return { min: 0, max: 1, step: 0.01 };
  }
}

// Name the light under the selected handle. Intermediate stops blend
// continuously, so their roles must survive adding or removing colors.
export function colorRole(type: GradientType, index: number, count: number): string {
  const last = index === count - 1;
  if (type === "aperture") {
    if (index === 0) return "Wall";
    if (count === 2) return "Light";
    if (index === 1) return "Center";
    return last ? "Rim" : "Glow";
  }
  if (type === "lightWall") return index === 0 ? "Glass" : "Light";
  if (type === "cove") return index === 0 ? "Core" : last ? "Rim" : "Light";
  if (type === "resonance") return index === 0 ? "Shadow" : last ? "Mist" : "Cloud";
  if (type === "chamber") return index === 0 ? "Shadow" : last ? "Reflection" : "Folds";
  return index === 0 ? "Shadow" : last ? "Highlight" : "Midtone";
}
