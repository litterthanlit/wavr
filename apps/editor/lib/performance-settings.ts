import { DEFAULT_MAX_FPS } from "@wavr/core";

export type PerformanceMode = "auto" | "quality" | "battery";

/**
 * How sharp the layers are drawn (GradientEngine.setRenderScale): a fixed
 * fraction of the canvas, or one the engine adapts between 1 and `minScale`
 * to hold `targetFps`. The global effects and exports are always full size.
 * The floor stays at 0.6 because masks and text masks are drawn at this scale
 * too (the engine keeps text masks at 0.8 or above), and below that edges that
 * are hard in the gradient start to show steps.
 */
export type RenderScaleSetting =
  | { readonly mode: "fixed"; readonly scale: number }
  | { readonly mode: "adaptive"; readonly minScale: number; readonly targetFps: number };

export interface EditorPerformanceSettings {
  readonly maxPixelRatio: number;
  readonly maxFrameRate: number;
  readonly renderScale: RenderScaleSetting;
  readonly sceneDprCap: number;
  readonly sceneMaxFps: number;
  readonly realBloom: "preserve" | "off";
  readonly particleScale: number;
  readonly powerPreference: WebGLPowerPreference;
}

const SETTINGS: Record<PerformanceMode, EditorPerformanceSettings> = {
  auto: {
    maxPixelRatio: 1.5,
    maxFrameRate: DEFAULT_MAX_FPS,
    // Below the cap, so a 120 Hz screen drawing every third refresh isn't softened for it.
    renderScale: { mode: "adaptive", minScale: 0.6, targetFps: 45 },
    sceneDprCap: 1.5,
    sceneMaxFps: 45,
    realBloom: "preserve",
    particleScale: 1,
    powerPreference: "low-power",
  },
  quality: {
    maxPixelRatio: 2,
    maxFrameRate: 60,
    renderScale: { mode: "fixed", scale: 1 },
    sceneDprCap: 2,
    sceneMaxFps: 60,
    realBloom: "preserve",
    particleScale: 1,
    powerPreference: "high-performance",
  },
  battery: {
    maxPixelRatio: 1,
    maxFrameRate: 30,
    renderScale: { mode: "fixed", scale: 0.75 },
    sceneDprCap: 1,
    sceneMaxFps: 30,
    realBloom: "off",
    particleScale: 0.45,
    powerPreference: "low-power",
  },
};

export function getEditorPerformanceSettings(mode: PerformanceMode): EditorPerformanceSettings {
  return SETTINGS[mode] ?? SETTINGS.auto;
}
