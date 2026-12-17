import { GradientConfig, LayerConfig } from "./types";
import { EngineState } from "./engine";
import { LayerParams, createLayer } from "./layers";
import { currentGradientType } from "@wavr/schema/enums";

const LAYER_DEFAULTS: Required<Pick<
  LayerConfig,
  "speed" | "complexity" | "scale" | "distortion" | "softness" | "fill" | "focus" | "opacity" | "blendMode" | "depth"
>> = {
  speed: 0.4,
  complexity: 3,
  scale: 1.0,
  distortion: 0.3,
  softness: 0,
  fill: 0.5,
  focus: 0.5,
  opacity: 1.0,
  blendMode: "normal",
  depth: 0,
};

function resolveLayer(layer: LayerConfig): LayerParams {
  return createLayer({
    gradientType: currentGradientType(layer.type),
    colors: layer.colors,
    speed: layer.speed ?? LAYER_DEFAULTS.speed,
    complexity: layer.complexity ?? LAYER_DEFAULTS.complexity,
    scale: layer.scale ?? LAYER_DEFAULTS.scale,
    distortion: layer.distortion ?? LAYER_DEFAULTS.distortion,
    softness: layer.softness ?? undefined,
    fill: layer.fill ?? LAYER_DEFAULTS.fill,
    focus: layer.focus ?? LAYER_DEFAULTS.focus,
    sonarEnabled: layer.sonarEnabled,
    opacity: layer.opacity ?? LAYER_DEFAULTS.opacity,
    blendMode: layer.blendMode ?? LAYER_DEFAULTS.blendMode,
    depth: layer.depth ?? LAYER_DEFAULTS.depth,
    visible: layer.visible ?? true,
    imageData: layer.imageData,
    imageScale: layer.imageScale,
    imageOffset: layer.imageOffset,
    distortionMapData: layer.distortionMapData,
    distortionMapEnabled: layer.distortionMapEnabled,
    distortionMapIntensity: layer.distortionMapIntensity,
    imageBlendMode: layer.imageBlendMode,
    imageBlendOpacity: layer.imageBlendOpacity,
    maskEnabled: layer.maskEnabled,
    mask1: layer.mask1,
    mask2: layer.mask2,
    maskBlendMode: layer.maskBlendMode,
    maskSmoothness: layer.maskSmoothness,
    textMaskEnabled: layer.textMaskEnabled,
    textMaskContent: layer.textMaskContent,
    textMaskFontSize: layer.textMaskFontSize,
    textMaskFontWeight: layer.textMaskFontWeight,
    textMaskLetterSpacing: layer.textMaskLetterSpacing,
    textMaskAlign: layer.textMaskAlign,
  });
}

export function resolveConfig(config: GradientConfig): EngineState {
  const layers = config.layers.map(resolveLayer);

  return {
    layers,
    grain: config.grain ?? 0,
    mouseReact: config.mouseReact ?? 0.5,
    vignette: config.vignette ?? 0,
    oklabEnabled: config.oklabEnabled ?? true,
    toneMapMode: config.toneMapMode ?? 1,
    colorProfile: config.colorProfile ?? "srgb",
    hdrHeadroom: config.hdrHeadroom ?? 0,
    realBloomEnabled: config.realBloomEnabled ?? false,
    debandEnabled: config.deband?.enabled ?? true,
    debandStrength: config.deband?.strength ?? 1,
    playing: true,
    customGLSL: null,
  };
}

/**
 * Engine-state keys that each top-level config field sets in resolveConfig().
 * Typed over every field, so a new config field fails to compile until it is
 * mapped here.
 */
export const CONFIG_FIELD_STATE_KEYS: Record<
  Exclude<keyof GradientConfig, "layers">,
  readonly (keyof EngineState)[]
> = {
  grain: ["grain"],
  mouseReact: ["mouseReact"],
  vignette: ["vignette"],
  oklabEnabled: ["oklabEnabled"],
  toneMapMode: ["toneMapMode"],
  colorProfile: ["colorProfile"],
  hdrHeadroom: ["hdrHeadroom"],
  realBloomEnabled: ["realBloomEnabled"],
  deband: ["debandEnabled", "debandStrength"],
};

export function stateToConfig(state: EngineState): GradientConfig {
  const config: GradientConfig = {
    layers: state.layers.map((l) => ({
      type: l.gradientType as LayerConfig["type"],
      colors: l.colors,
      speed: l.speed,
      complexity: l.complexity,
      scale: l.scale,
      distortion: l.distortion,
      softness: l.softness,
      fill: l.fill,
      focus: l.focus,
      ...(l.gradientType === "resonance" && l.sonarEnabled === false && { sonarEnabled: false }),
      opacity: l.opacity,
      blendMode: l.blendMode,
      depth: l.depth,
    })),
  };

  if (state.grain) config.grain = state.grain;
  if (state.vignette) config.vignette = state.vignette;
  if (state.mouseReact !== 0.5) config.mouseReact = state.mouseReact;
  if (state.colorProfile !== "srgb") config.colorProfile = state.colorProfile;
  if (state.hdrHeadroom > 0) config.hdrHeadroom = state.hdrHeadroom;
  // Deband: always emit so the engine's default-on behavior round-trips
  // correctly when the user explicitly disables it.
  config.deband = { enabled: state.debandEnabled, strength: state.debandStrength };

  return config;
}
