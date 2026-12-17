import type { LayerParams } from "@wavr/core";
import { sameStops } from "../color-stops";
import type { GradientState } from "../store";
import { PRESETS } from "./index";

// Match only the fields loadPreset writes. A preset can leave e.g. vignette
// untouched, and presets without a profile or headroom load as SDR sRGB.
const entries = PRESETS.map(preset => {
  const { colors, ...settings } = preset.data;
  const values = { colorProfile: "srgb", hdrHeadroom: 0, ...settings };
  return { preset, colors, fields: Object.entries(values) };
});

export function layerPreset(layer: LayerParams, state: GradientState) {
  return entries.find(({ preset, colors, fields }) =>
    layer.gradientType === preset.data.gradientType &&
    colors && sameStops(layer.colors, colors) &&
    fields.every(([key, value]) => {
      const current = key in layer ? layer[key as keyof LayerParams] : state[key as keyof GradientState];
      return current === value;
    }),
  )?.preset;
}

export function activePreset(state: GradientState) {
  return layerPreset(state.layers[state.activeLayerIndex], state);
}
