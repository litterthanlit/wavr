import { GradientConfig } from "../types";
import * as lightFields from "./light-fields";
import * as light from "./light";

export type PresetCategory = "lightFields" | "light";

export interface PresetEntry {
  /** Export name in @wavr/core/presets. */
  id: string;
  name: string;
  category: PresetCategory;
  config: GradientConfig;
}

/** Categories in display order, strongest first. */
export const PRESET_CATEGORIES: { id: PresetCategory; label: string }[] = [
  { id: "lightFields", label: "Light fields" },
  { id: "light", label: "Light" },
];

/** Every preset with its display name, in display order. */
export const PRESET_CATALOG: PresetEntry[] = [
  { id: "aperture", name: "Aperture", category: "lightFields", config: lightFields.aperture },
  { id: "cobaltAperture", name: "Cobalt aperture", category: "lightFields", config: lightFields.cobaltAperture },
  { id: "duskAperture", name: "Dusk aperture", category: "lightFields", config: lightFields.duskAperture },
  { id: "ganzfeld", name: "Ganzfeld", category: "lightFields", config: lightFields.ganzfeld },
  { id: "cove", name: "Cove", category: "lightFields", config: lightFields.cove },
  { id: "emberCove", name: "Ember cove", category: "lightFields", config: lightFields.emberCove },
  { id: "chamber", name: "Chamber", category: "lightFields", config: lightFields.chamber },
  { id: "skyChamber", name: "Sky chamber", category: "lightFields", config: lightFields.skyChamber },
  { id: "resonance", name: "Resonance", category: "lightFields", config: lightFields.resonance },
  { id: "halo", name: "Halo", category: "lightFields", config: lightFields.halo },
  { id: "iceHalo", name: "Ice halo", category: "lightFields", config: lightFields.iceHalo },
  { id: "corona", name: "Corona", category: "lightFields", config: lightFields.corona },
  { id: "iceVeil", name: "Ice veil", category: "lightFields", config: lightFields.iceVeil },
  { id: "lightWall", name: "Light wall", category: "lightFields", config: lightFields.lightWall },
  { id: "lagoonWall", name: "Lagoon wall", category: "lightFields", config: lightFields.lagoonWall },
  { id: "liquidChrome", name: "Liquid chrome", category: "light", config: light.liquidChrome },
  { id: "goldChrome", name: "Gold chrome", category: "light", config: light.goldChrome },
  { id: "horizonGlow", name: "Horizon glow", category: "light", config: light.horizonGlow },
  { id: "iceHorizon", name: "Ice horizon", category: "light", config: light.iceHorizon },
  { id: "inkSmoke", name: "Ink smoke", category: "light", config: light.inkSmoke },
  { id: "roseSmoke", name: "Rose smoke", category: "light", config: light.roseSmoke },
  { id: "plasmaOrb", name: "Orb", category: "light", config: light.plasmaOrb },
  { id: "limeOrb", name: "Lime orb", category: "light", config: light.limeOrb },
  { id: "flow", name: "Flow", category: "light", config: light.flow },
  { id: "pulse", name: "Pulse", category: "light", config: light.pulse },
  { id: "iridescentFoil", name: "Iridescent foil", category: "light", config: light.iridescentFoil },
  { id: "midnightFoil", name: "Midnight foil", category: "light", config: light.midnightFoil },
  { id: "lightLeak", name: "Light leak", category: "light", config: light.lightLeak },
  { id: "violetLeak", name: "Violet leak", category: "light", config: light.violetLeak },
];

/** Stable preset IDs keep existing links working across collection changes. */
function piece(name: string, variants: Record<string, string>) {
  return { name, looks: Object.entries(variants).map(([id, label]) => {
    const preset = PRESET_CATALOG.find(entry => entry.id === id);
    if (!preset) throw new Error("Unknown Wavr look " + id);
    return { ...preset, label };
  }) };
}

export const PIECES = [
  piece("Orb", { plasmaOrb: "Original", limeOrb: "Lime" }),
  piece("Resonance", { resonance: "Original" }),
  piece("Light wall", { lightWall: "Original", lagoonWall: "Lagoon" }),
  piece("Light leak", { lightLeak: "Original", violetLeak: "Violet" }),
  piece("Aperture", { aperture: "Aperture", cobaltAperture: "Cobalt", duskAperture: "Dusk", ganzfeld: "Ganzfeld", cove: "Cove", emberCove: "Ember" }),
  piece("Chamber", { chamber: "Original", skyChamber: "Sky" }),
  piece("Liquid", { liquidChrome: "Chrome", goldChrome: "Gold", iridescentFoil: "Iridescent", midnightFoil: "Midnight" }),
  piece("Ink smoke", { inkSmoke: "Original", roseSmoke: "Rose" }),
  piece("Flow", { flow: "Original" }),
  piece("Halo", { halo: "Original", iceHalo: "Ice" }),
  piece("Corona", { corona: "Original", iceVeil: "Ice veil" }),
  piece("Horizon", { horizonGlow: "Original", iceHorizon: "Ice" }),
  piece("Pulse", { pulse: "Original" }),
];

export const LOOKS = PIECES.flatMap(piece => piece.looks);

export function findLook(type: string, colors: number[][], id?: string) {
  const options = LOOKS.filter(item => item.config.layers[0].type === type);
  return options.find(item => item.id === id) ?? options.find(item => {
    const palette = item.config.layers[0].colors;
    return palette.length === colors.length && palette.every((c,i) => c.every((v,j) => Math.abs(v-colors[i][j]) < 0.0001));
  }) ?? options[0] ?? LOOKS[0];
}
