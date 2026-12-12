import {
  compileRenderPlan,
  GradientConfig,
  getEffectDefinition,
  WavrSceneDocument,
  gradientConfigFromSceneDocument,
  parseSceneDocument,
  sceneDocumentFromGradientConfig,
  type CompatibilityWarning,
  type EffectId,
  type SceneDocumentFromConfigOptions,
  type SceneCost,
  type WavrSceneDocumentValue,
} from "@wavr/schema";
import type { GradientState } from "./store";
import { timelineTracks, LAYER_KEYS, GLOBAL_KEYS, type Keyframe } from "./timeline";
import { configToStorePatch, storeToConfig } from "./url-sync";

export type StoreToSceneDocumentOptions = Omit<SceneDocumentFromConfigOptions, "performanceProfile"> & {
  performanceProfile?: SceneDocumentFromConfigOptions["performanceProfile"];
};

export interface RuntimeEmbedActiveEffect {
  id: EffectId;
  label: string;
}

export interface RuntimeEmbedFidelityReport {
  passCount: number;
  resourceCount: number;
  activeEffects: RuntimeEmbedActiveEffect[];
  estimatedCost: SceneCost;
  compatibilityWarnings: CompatibilityWarning[];
}

export type SceneDocumentImportErrorCode = "invalid-json" | "invalid-schema";

export class SceneDocumentImportError extends Error {
  code: SceneDocumentImportErrorCode;
  issues: string[];

  constructor(code: SceneDocumentImportErrorCode, message: string, issues: string[] = []) {
    super(message);
    this.name = "SceneDocumentImportError";
    this.code = code;
    this.issues = issues;
  }
}

export interface SceneDocumentImportResult {
  document: WavrSceneDocumentValue;
  patch: Partial<GradientState>;
}

const GLOBAL_TIMELINE_PATHS: Record<typeof GLOBAL_KEYS[number], string> = {
  brightness: "globals.brightness",
  saturation: "globals.saturation",
  hueShift: "globals.hueShift",
  vignette: "globals.vignette",
  noiseIntensity: "postEffects.noise.params.intensity",
};

function trackIdFromPath(path: string): string {
  const slug = path.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `track-${slug}`;
}

function timelineFromState(state: GradientState): WavrSceneDocumentValue["timeline"] {
  return {
    duration: Math.max(1, state.timelineDuration),
    playback: state.timelinePlaybackMode,
    tracks: timelineTracks(state.keyframes, state.activeLayerIndex).map(track => {
      const targetPath = track.layer === undefined
        ? GLOBAL_TIMELINE_PATHS[track.key]
        : `layers.layer-${track.layer + 1}.source.gradient.${track.key}`;
      return {
        id: trackIdFromPath(targetPath),
        targetPath,
        valueType: "number",
        keyframes: track.points.map(({ time, value }) => ({
          time: Math.max(0, time), value, easing: "ease",
        })),
      };
    }),
  };
}

function readTimeline(scene: WavrSceneDocumentValue) {
  const byTime = new Map<number, Keyframe>();
  let activeLayerIndex: number | undefined;
  for (const { targetPath, keyframes } of scene.timeline.tracks) {
    const global = GLOBAL_KEYS.find(key => GLOBAL_TIMELINE_PATHS[key] === targetPath);
    const index = scene.layers.findIndex(layer => targetPath.startsWith(`layers.${layer.id}.source.gradient.`));
    const local = LAYER_KEYS.find(key => targetPath === `layers.${scene.layers[index]?.id}.source.gradient.${key}`);
    if (!global && (!local || index < 0)) continue;

    for (const { time, value } of keyframes) {
      if (typeof value !== "number") continue;
      const frame: Keyframe = byTime.get(time) ?? { time, params: {} };
      if (global) {
        frame.params[global] = value;
      } else if (local) {
        activeLayerIndex ??= index;
        const layers = frame.layers ??= {};
        (layers[index] ??= {})[local] = value;
      }
      byTime.set(time, frame);
    }
  }
  return { activeLayerIndex, keyframes: [...byTime.values()].sort((a, b) => a.time - b.time) };
}

export function storeToSceneDocument(
  state: GradientState,
  options: StoreToSceneDocumentOptions = {},
): WavrSceneDocumentValue {
  const config = GradientConfig.parse(storeToConfig(state));
  const document = sceneDocumentFromGradientConfig(config, {
    ...options,
    name: options.name ?? "Untitled scene",
    performanceProfile: options.performanceProfile ?? state.performanceMode,
  });

  return WavrSceneDocument.parse({
    ...document,
    layers: document.layers.map((layer, index) => ({
      ...layer,
      visible: state.layers[index]?.visible ?? layer.visible,
    })),
    timeline: timelineFromState(state),
  });
}

export function sceneDocumentToStorePatch(document: WavrSceneDocumentValue): Partial<GradientState> {
  const parsed = parseSceneDocument(document);
  const config = GradientConfig.parse(gradientConfigFromSceneDocument(parsed));
  const patch = configToStorePatch(config);
  const { keyframes, activeLayerIndex } = readTimeline(parsed);

  patch.timelineEnabled = keyframes.length > 0;
  patch.timelineDuration = parsed.timeline.duration;
  patch.timelinePlaybackMode = parsed.timeline.playback;
  patch.keyframes = keyframes;
  if (activeLayerIndex !== undefined) patch.activeLayerIndex = activeLayerIndex;
  if (parsed.performanceProfile !== "custom") patch.performanceMode = parsed.performanceProfile;

  return patch;
}

export function sceneDocumentToJson(document: WavrSceneDocumentValue): string {
  return `${JSON.stringify(WavrSceneDocument.parse(document), null, 2)}\n`;
}

function formatSchemaIssues(error: unknown): string[] {
  if (
    typeof error === "object"
    && error !== null
    && "issues" in error
    && Array.isArray((error as { issues: unknown }).issues)
  ) {
    return (error as { issues: Array<{ path?: unknown[]; message?: unknown }> }).issues.map((issue) => {
      const path = Array.isArray(issue.path) && issue.path.length > 0
        ? issue.path.join(".")
        : "document";
      const message = typeof issue.message === "string" ? issue.message : "Invalid value";
      return `${path}: ${message}`;
    });
  }

  if (error instanceof Error) return [error.message];
  return ["Unknown schema validation error"];
}

export function importSceneDocumentJson(json: string): SceneDocumentImportResult {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(json);
  } catch {
    throw new SceneDocumentImportError(
      "invalid-json",
      "Scene document JSON is invalid.",
    );
  }

  let document: WavrSceneDocumentValue;
  try {
    document = parseSceneDocument(parsedJson);
  } catch (error) {
    const issues = formatSchemaIssues(error);
    throw new SceneDocumentImportError(
      "invalid-schema",
      `Scene document schema is invalid: ${issues[0] ?? "Unknown validation error"}`,
      issues,
    );
  }

  return {
    document,
    patch: sceneDocumentToStorePatch(document),
  };
}

function activeEffectsForReport(document: WavrSceneDocumentValue): RuntimeEmbedActiveEffect[] {
  return document.postEffects.flatMap((effect) => {
    if (!effect.enabled) return [];
    try {
      const definition = getEffectDefinition(effect.type as EffectId);
      return [{ id: definition.id, label: definition.label }];
    } catch {
      return [];
    }
  });
}

export function getRuntimeEmbedFidelityReport(
  state: GradientState,
  options: StoreToSceneDocumentOptions = {},
): RuntimeEmbedFidelityReport {
  const document = storeToSceneDocument(state, options);
  const renderPlan = compileRenderPlan(document);

  return {
    passCount: renderPlan.passes.length,
    resourceCount: renderPlan.resources.length,
    activeEffects: activeEffectsForReport(document),
    estimatedCost: renderPlan.estimatedCost,
    compatibilityWarnings: renderPlan.compatibilityWarnings,
  };
}
