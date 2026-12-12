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
    brightness: config.brightness ?? 1.0,
    saturation: config.saturation ?? 1.0,
    noiseEnabled: config.noise?.enabled ?? false,
    noiseIntensity: config.noise?.intensity ?? 0.3,
    noiseScale: config.noise?.scale ?? 1.0,
    grain: config.grain ?? 0,
    mouseReact: config.mouseReact ?? 0.5,
    bloomEnabled: config.bloom?.enabled ?? false,
    bloomIntensity: config.bloom?.intensity ?? 0.3,
    vignette: config.vignette ?? 0,
    blurEnabled: config.blur?.enabled ?? false,
    blurAmount: config.blur?.amount ?? 0,
    radialBlurAmount: config.radialBlur ?? 0,
    chromaticAberration: config.chromaticAberration ?? 0,
    hueShift: config.hueShift ?? 0,
    asciiEnabled: config.ascii?.enabled ?? false,
    asciiSize: config.ascii?.size ?? 8,
    ditherEnabled: config.dither?.enabled ?? false,
    ditherSize: config.dither?.size ?? 4,
    curlEnabled: config.curl?.enabled ?? false,
    curlIntensity: config.curl?.intensity ?? 0.5,
    curlScale: config.curl?.scale ?? 1.0,
    kaleidoscopeEnabled: config.kaleidoscope?.enabled ?? false,
    kaleidoscopeSegments: config.kaleidoscope?.segments ?? 6,
    kaleidoscopeRotation: config.kaleidoscope?.rotation ?? 0,
    reactionDiffEnabled: config.reactionDiffusion?.enabled ?? false,
    reactionDiffIntensity: config.reactionDiffusion?.intensity ?? 0.5,
    reactionDiffScale: config.reactionDiffusion?.scale ?? 1.0,
    pixelSortEnabled: config.pixelSort?.enabled ?? false,
    pixelSortIntensity: config.pixelSort?.intensity ?? 0.5,
    pixelSortThreshold: config.pixelSort?.threshold ?? 0.5,
    feedbackEnabled: config.feedback?.enabled ?? false,
    feedbackDecay: config.feedback?.decay ?? 0.5,
    parallaxEnabled: config.parallax?.enabled ?? false,
    parallaxStrength: config.parallax?.strength ?? 0.5,
    threeDEnabled: config.shape3d?.enabled ?? false,
    threeDShape: config.shape3d
      ? ["sphere", "torus", "plane", "cylinder", "cube"].indexOf(config.shape3d.shape)
      : 0,
    threeDPerspective: config.shape3d?.perspective ?? 1.5,
    threeDRotationSpeed: config.shape3d?.rotationSpeed ?? 0.3,
    threeDZoom: config.shape3d?.zoom ?? 1.0,
    threeDLighting: config.shape3d?.lighting ?? 0.5,
    meshDistortionEnabled: config.meshDistortion?.enabled ?? false,
    meshDisplacement: config.meshDistortion?.displacement ?? 0.3,
    meshFrequency: config.meshDistortion?.frequency ?? 2.0,
    meshSpeed: config.meshDistortion?.speed ?? 0.5,
    oklabEnabled: config.oklabEnabled ?? true,
    toneMapMode: config.toneMapMode ?? 1,
    colorProfile: config.colorProfile ?? "srgb",
    hdrHeadroom: config.hdrHeadroom ?? 0,
    rippleEnabled: config.ripple?.enabled ?? false,
    rippleIntensity: config.ripple?.intensity ?? 0.5,
    glowEnabled: config.glow?.enabled ?? false,
    glowIntensity: config.glow?.intensity ?? 0.5,
    glowRadius: config.glow?.radius ?? 0.05,
    causticEnabled: config.caustic?.enabled ?? false,
    causticIntensity: config.caustic?.intensity ?? 0.5,
    liquifyEnabled: config.liquify?.enabled ?? false,
    liquifyIntensity: config.liquify?.intensity ?? 0.3,
    liquifyScale: config.liquify?.scale ?? 2.0,
    trailEnabled: config.trail?.enabled ?? false,
    trailLength: config.trail?.length ?? 0.96,
    trailWidth: config.trail?.width ?? 0.05,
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
  Exclude<keyof GradientConfig, "layers" | "brightness" | "saturation">,
  readonly (keyof EngineState)[]
> = {
  noise: ["noiseEnabled", "noiseIntensity", "noiseScale"],
  grain: ["grain"],
  mouseReact: ["mouseReact"],
  bloom: ["bloomEnabled", "bloomIntensity"],
  vignette: ["vignette"],
  blur: ["blurEnabled", "blurAmount"],
  radialBlur: ["radialBlurAmount"],
  chromaticAberration: ["chromaticAberration"],
  hueShift: ["hueShift"],
  ascii: ["asciiEnabled", "asciiSize"],
  dither: ["ditherEnabled", "ditherSize"],
  curl: ["curlEnabled", "curlIntensity", "curlScale"],
  kaleidoscope: ["kaleidoscopeEnabled", "kaleidoscopeSegments", "kaleidoscopeRotation"],
  reactionDiffusion: ["reactionDiffEnabled", "reactionDiffIntensity", "reactionDiffScale"],
  pixelSort: ["pixelSortEnabled", "pixelSortIntensity", "pixelSortThreshold"],
  feedback: ["feedbackEnabled", "feedbackDecay"],
  parallax: ["parallaxEnabled", "parallaxStrength"],
  shape3d: ["threeDEnabled", "threeDShape", "threeDPerspective", "threeDRotationSpeed", "threeDZoom", "threeDLighting"],
  meshDistortion: ["meshDistortionEnabled", "meshDisplacement", "meshFrequency", "meshSpeed"],
  oklabEnabled: ["oklabEnabled"],
  toneMapMode: ["toneMapMode"],
  colorProfile: ["colorProfile"],
  hdrHeadroom: ["hdrHeadroom"],
  ripple: ["rippleEnabled", "rippleIntensity"],
  glow: ["glowEnabled", "glowIntensity", "glowRadius"],
  caustic: ["causticEnabled", "causticIntensity"],
  liquify: ["liquifyEnabled", "liquifyIntensity", "liquifyScale"],
  trail: ["trailEnabled", "trailLength", "trailWidth"],
  realBloomEnabled: ["realBloomEnabled"],
  deband: ["debandEnabled", "debandStrength"],
};

const SHAPE_NAMES = ["sphere", "torus", "plane", "cylinder", "cube"] as const;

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

  if (state.brightness !== 1.0) config.brightness = state.brightness;
  if (state.saturation !== 1.0) config.saturation = state.saturation;
  if (state.grain) config.grain = state.grain;
  if (state.vignette) config.vignette = state.vignette;
  if (state.chromaticAberration) config.chromaticAberration = state.chromaticAberration;
  if (state.hueShift) config.hueShift = state.hueShift;
  if (state.radialBlurAmount) config.radialBlur = state.radialBlurAmount;
  if (state.mouseReact !== 0.5) config.mouseReact = state.mouseReact;
  if (state.noiseEnabled) config.noise = { enabled: true, intensity: state.noiseIntensity, scale: state.noiseScale };
  if (state.bloomEnabled) config.bloom = { enabled: true, intensity: state.bloomIntensity };
  if (state.blurEnabled) config.blur = { enabled: true, amount: state.blurAmount };
  if (state.curlEnabled) config.curl = { enabled: true, intensity: state.curlIntensity, scale: state.curlScale };
  if (state.kaleidoscopeEnabled) config.kaleidoscope = { enabled: true, segments: state.kaleidoscopeSegments, rotation: state.kaleidoscopeRotation };
  if (state.reactionDiffEnabled) config.reactionDiffusion = { enabled: true, intensity: state.reactionDiffIntensity, scale: state.reactionDiffScale };
  if (state.pixelSortEnabled) config.pixelSort = { enabled: true, intensity: state.pixelSortIntensity, threshold: state.pixelSortThreshold };
  if (state.feedbackEnabled) config.feedback = { enabled: true, decay: state.feedbackDecay };
  if (state.asciiEnabled) config.ascii = { enabled: true, size: state.asciiSize };
  if (state.ditherEnabled) config.dither = { enabled: true, size: state.ditherSize };
  if (state.parallaxEnabled) config.parallax = { enabled: true, strength: state.parallaxStrength };
  if (state.threeDEnabled) config.shape3d = {
    enabled: true,
    shape: SHAPE_NAMES[state.threeDShape] ?? "sphere",
    perspective: state.threeDPerspective,
    rotationSpeed: state.threeDRotationSpeed,
    zoom: state.threeDZoom,
    lighting: state.threeDLighting,
  };
  if (state.meshDistortionEnabled) config.meshDistortion = {
    enabled: true,
    displacement: state.meshDisplacement,
    frequency: state.meshFrequency,
    speed: state.meshSpeed,
  };
  if (state.colorProfile !== "srgb") config.colorProfile = state.colorProfile;
  if (state.hdrHeadroom > 0) config.hdrHeadroom = state.hdrHeadroom;
  // Deband: always emit so the engine's default-on behavior round-trips
  // correctly when the user explicitly disables it.
  config.deband = { enabled: state.debandEnabled, strength: state.debandStrength };

  return config;
}
