import { LIGHT_FIELD_PALETTES, type EngineState, type LayerParams } from "@wavr/core";

// Mirror Aperture here so opening or resetting the editor doesn't load
// the whole preset catalogue. initial-scene.test.ts checks they agree.
// DEFAULT_LAYER stays independent for schema and URL compatibility.
export const INITIAL_LAYER_PARAMS: Partial<LayerParams> = {
  gradientType: "aperture",
  colors: LIGHT_FIELD_PALETTES.aperture,
  speed: 0.3,
  complexity: 2,
  scale: 1.15,
  distortion: 0.26,
  softness: 0.9,
};

// The shader rolls off its highlights before the camera bloom.
export const INITIAL_EFFECTS = {
  grain: 0.03,
  toneMapMode: 0,
  realBloomEnabled: true,
  colorProfile: "display-p3",
  hdrHeadroom: 1.5,
} satisfies Partial<EngineState>;
