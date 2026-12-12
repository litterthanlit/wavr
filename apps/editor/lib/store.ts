import { create } from "zustand";
import { pickFields } from "./pick-fields";
import { LayerParams, BlendMode, ColorProfile, createLayer, MAX_LAYERS } from "@wavr/core";
import { Keyframe, PlaybackMode, GLOBAL_KEYS, LAYER_KEYS, bindLegacyFrame, remapFrames } from "./timeline";
import { defaultSoftnessForType, lookPatch, randomLook } from "./gradient-types";
import { INITIAL_EFFECTS, INITIAL_LAYER_PARAMS } from "./initial-scene";
import {
  DEFAULT_SCENE_3D_STATE,
  cloneScene3D,
  createParticleField,
  createSceneObject,
  type ParticleField,
  type Scene3DState,
  type SceneObject3D,
  type SceneObjectKind,
} from "./scene3d";
// Coupling note: url-sync.ts subscribes to this store and reads the
// `markPushPoint` signal below to decide between pushState vs replaceState on
// the next debounced URL write. Per spec 0003 §3.3, discrete/committed actions
// should produce a back-history entry, continuous `set` should not.
import { markPushPoint } from "./url-sync";

import type { PerformanceMode } from "./performance-settings";

export interface GradientState {
  // Layers
  layers: LayerParams[];
  activeLayerIndex: number;

  // Global effects (applied after layer compositing)
  brightness: number;
  saturation: number;
  noiseEnabled: boolean;
  noiseIntensity: number;
  noiseScale: number;
  grain: number;
  mouseReact: number;
  bloomEnabled: boolean;
  bloomIntensity: number;
  vignette: number;
  blurEnabled: boolean;
  blurAmount: number;
  radialBlurAmount: number;
  chromaticAberration: number;
  hueShift: number;
  asciiEnabled: boolean;
  asciiSize: number;
  ditherEnabled: boolean;
  ditherSize: number;
  curlEnabled: boolean;
  curlIntensity: number;
  curlScale: number;
  kaleidoscopeEnabled: boolean;
  kaleidoscopeSegments: number;
  kaleidoscopeRotation: number;
  reactionDiffEnabled: boolean;
  reactionDiffIntensity: number;
  reactionDiffScale: number;
  pixelSortEnabled: boolean;
  pixelSortIntensity: number;
  pixelSortThreshold: number;
  feedbackEnabled: boolean;
  feedbackDecay: number;

  // Shader quality (Phase 11)
  oklabEnabled: boolean;
  toneMapMode: number;
  /** The RGB space colour values are read in and the canvas presents in. */
  colorProfile: ColorProfile;
  /** Stops light may rise above white on an HDR display; 0 is standard range. */
  hdrHeadroom: number;
  rippleEnabled: boolean;
  rippleIntensity: number;
  glowEnabled: boolean;
  glowIntensity: number;
  glowRadius: number;
  causticEnabled: boolean;
  causticIntensity: number;
  liquifyEnabled: boolean;
  liquifyIntensity: number;
  liquifyScale: number;
  trailEnabled: boolean;
  trailLength: number;
  trailWidth: number;
  realBloomEnabled: boolean;
  debandEnabled: boolean;
  debandStrength: number;

  // Playback
  playing: boolean;
  performanceMode: PerformanceMode;

  // Timeline
  timelineEnabled: boolean;
  timelineDuration: number;
  timelinePlaybackMode: PlaybackMode;
  keyframes: Keyframe[];
  timelinePosition: number;

  // Custom GLSL
  customGLSL: string | null;

  // 3D Depth Effects (Phase 7)
  // Parallax
  parallaxEnabled: boolean;
  parallaxStrength: number;
  // 3D Shape Projection
  threeDEnabled: boolean;
  threeDShape: number; // 0=sphere, 1=torus, 2=plane, 3=cylinder, 4=cube
  threeDPerspective: number;
  threeDRotationSpeed: number;
  threeDZoom: number;
  threeDLighting: number;
  // Mesh Distortion
  meshDistortionEnabled: boolean;
  meshDisplacement: number;
  meshFrequency: number;
  meshSpeed: number;

  // Real Three/R3F scene overlay (editor-only)
  scene3DEnabled: boolean;
  scene3D: Scene3DState;

  // Convenience getters for active layer (derived)
  gradientType: LayerParams["gradientType"];
  speed: number;
  complexity: number;
  scale: number;
  distortion: number;
  softness: number;
  fill: number;
  focus: number;
  colors: [number, number, number][];

  // Actions
  set: (partial: Partial<GradientState>) => void;
  setDiscrete: (partial: Partial<GradientState>) => void;
  commitSet: () => void;
  setColor: (index: number, color: [number, number, number]) => void;
  addColor: () => void;
  removeColor: (index: number) => void;
  loadPreset: (preset: Partial<GradientState>) => void;
  setLook: (type: LayerParams["gradientType"]) => void;
  randomize: () => void;
  undo: () => void;
  redo: () => void;

  // Layer actions
  addLayer: () => void;
  removeLayer: (index: number) => void;
  selectLayer: (index: number) => void;
  setLayerParam: (param: Partial<LayerParams>) => void;
  setLayerOpacity: (index: number, opacity: number) => void;
  setLayerBlendMode: (index: number, mode: BlendMode) => void;
  toggleLayerVisibility: (index: number) => void;
  moveLayer: (from: number, to: number) => void;

  // Image actions
  setLayerImage: (layerIndex: number, dataURL: string | null) => void;

  // Scene actions
  setScene3D: (partial: Partial<Scene3DState>) => void;
  addSceneObject: (kind: SceneObjectKind) => void;
  updateSceneObject: (id: string, partial: Partial<SceneObject3D>) => void;
  removeSceneObject: (id: string) => void;
  selectSceneObject: (id: string | null) => void;
  addParticleField: () => void;
  updateParticleField: (id: string, partial: Partial<ParticleField>) => void;
  removeParticleField: (id: string) => void;

  // Timeline actions
  toggleTimeline: () => void;
  addKeyframe: () => void;
  removeKeyframe: (index: number) => void;
  setTimelinePosition: (time: number) => void;
  setTimelineDuration: (duration: number) => void;
  setTimelinePlaybackMode: (mode: PlaybackMode) => void;
}

// These legacy top-level controls mirror the active layer. Only the layer
// belongs in history. Actions are filtered by type when taking a snapshot.
const LAYER_FIELDS = [
  "gradientType", "speed", "complexity", "scale", "distortion", "softness", "fill", "focus", "colors",
] as const satisfies readonly (keyof GradientState & keyof LayerParams)[];
const HISTORY_EXCLUDE_KEYS = new Set<keyof GradientState>(["playing", "customGLSL", ...LAYER_FIELDS]);

type Snapshot = Record<string, unknown>;

function deepCopyLayers(layers: LayerParams[]): LayerParams[] {
  return layers.map((l) => ({
    ...l,
    colors: l.colors.map((c) => [...c] as [number, number, number]),
    mask1: { ...l.mask1, position: [...l.mask1.position] as [number, number], scale: [...l.mask1.scale] as [number, number] },
    mask2: { ...l.mask2, position: [...l.mask2.position] as [number, number], scale: [...l.mask2.scale] as [number, number] },
  }));
}

function takeSnapshot(state: GradientState): Snapshot {
  const snap: Record<string, unknown> = {};
  for (const key of Object.keys(state) as (keyof GradientState)[]) {
    if (HISTORY_EXCLUDE_KEYS.has(key) || typeof state[key] === "function") continue;
    const val = state[key];
    if (key === "layers") {
      snap[key] = deepCopyLayers(val as LayerParams[]);
    } else if (key === "scene3D") {
      snap[key] = cloneScene3D(val as Scene3DState);
    } else if (Array.isArray(val)) {
      snap[key] = val.map((item: unknown) =>
        Array.isArray(item) ? [...item] : item
      );
    } else {
      snap[key] = val;
    }
  }
  return snap;
}

function randomHue(): [number, number, number] {
  const h = Math.random() * 360;
  const s = 0.6 + Math.random() * 0.4;
  const l = 0.4 + Math.random() * 0.3;
  return hslToRgb(h, s, l);
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [r + m, g + m, b + m];
}

function getActiveLayer(state: { layers: LayerParams[]; activeLayerIndex: number }): LayerParams {
  return state.layers[state.activeLayerIndex] ?? state.layers[0];
}

function deriveActiveLayerFields(layers: LayerParams[], activeLayerIndex: number) {
  return pickFields(layers[activeLayerIndex] ?? layers[0], LAYER_FIELDS);
}

const initialLayer = createLayer(INITIAL_LAYER_PARAMS);

const DEFAULTS = {
  layers: [initialLayer],
  activeLayerIndex: 0,
  ...deriveActiveLayerFields([initialLayer], 0),
  brightness: 1.0,
  saturation: 1.0,
  noiseEnabled: false,
  noiseIntensity: 0.3,
  noiseScale: 1.0,
  mouseReact: 0.5,
  bloomEnabled: false,
  bloomIntensity: 0.3,
  vignette: 0.0,
  blurEnabled: false,
  blurAmount: 0,
  radialBlurAmount: 0,
  chromaticAberration: 0,
  hueShift: 0,
  asciiEnabled: false,
  asciiSize: 8,
  ditherEnabled: false,
  ditherSize: 4,
  curlEnabled: false,
  curlIntensity: 0.5,
  curlScale: 1.0,
  kaleidoscopeEnabled: false,
  kaleidoscopeSegments: 6,
  kaleidoscopeRotation: 0,
  reactionDiffEnabled: false,
  reactionDiffIntensity: 0.5,
  reactionDiffScale: 1.0,
  pixelSortEnabled: false,
  pixelSortIntensity: 0.5,
  pixelSortThreshold: 0.5,
  feedbackEnabled: false,
  feedbackDecay: 0.5,
  oklabEnabled: true,
  rippleEnabled: false,
  rippleIntensity: 0.5,
  glowEnabled: false,
  glowIntensity: 0.5,
  glowRadius: 0.05,
  causticEnabled: false,
  causticIntensity: 0.5,
  liquifyEnabled: false,
  liquifyIntensity: 0.3,
  liquifyScale: 2.0,
  trailEnabled: false,
  trailLength: 0.96,
  trailWidth: 0.05,
  debandEnabled: true,
  debandStrength: 1.0,
  // The opening scene's own grain, tone map, bloom, colour profile and HDR headroom.
  ...INITIAL_EFFECTS,
  playing: true,
  performanceMode: "auto" as PerformanceMode,
  timelineEnabled: false,
  timelineDuration: 10,
  timelinePlaybackMode: "loop" as PlaybackMode,
  keyframes: [] as Keyframe[],
  timelinePosition: 0,
  customGLSL: null,
  // 3D Depth Effects
  parallaxEnabled: false,
  parallaxStrength: 0.5,
  threeDEnabled: false,
  threeDShape: 0,
  threeDPerspective: 1.5,
  threeDRotationSpeed: 0.3,
  threeDZoom: 1.0,
  threeDLighting: 0.5,
  meshDistortionEnabled: false,
  meshDisplacement: 0.3,
  meshFrequency: 2.0,
  meshSpeed: 0.5,
  scene3DEnabled: false,
  scene3D: cloneScene3D(DEFAULT_SCENE_3D_STATE),
};

const MAX_HISTORY = 50;
const past: Snapshot[] = [];
let future: Snapshot[] = [];
let pendingSnapshot: Snapshot | null = null;

function pushHistory(snapshot: Snapshot) {
  past.push(snapshot);
  if (past.length > MAX_HISTORY) past.shift();
  future = [];
}

function flushPending() {
  if (pendingSnapshot !== null) {
    pushHistory(pendingSnapshot);
    pendingSnapshot = null;
  }
}

/** Convert a flat edit into one atomic update for the controls and renderer.
 * Global edits retain the layer array so layer subscribers can stay idle. */
function editorPatch(state: GradientState, patch: Partial<GradientState>): Partial<GradientState> {
  const keys = LAYER_FIELDS.filter(key => Object.hasOwn(patch, key));
  if (!keys.length) return patch;

  const changes = pickFields(patch, keys);
  if (patch.gradientType && patch.softness === undefined) {
    changes.softness = defaultSoftnessForType(patch.gradientType);
  }
  const layers = state.layers.slice();
  const index = state.activeLayerIndex;
  layers[index] = { ...layers[index], ...changes };
  return { ...patch, layers, ...deriveActiveLayerFields(layers, index) };
}

export const useGradientStore = create<GradientState>((rawSet) => ({
  ...DEFAULTS,

  set: (partial) => {
    if (pendingSnapshot === null) {
      pendingSnapshot = takeSnapshot(useGradientStore.getState());
    }
    rawSet(editorPatch(useGradientStore.getState(), partial));
  },

  commitSet: () => {
    markPushPoint();
    flushPending();
  },

  setDiscrete: (partial) => {
    markPushPoint();
    flushPending();
    const current = useGradientStore.getState();
    pushHistory(takeSnapshot(current));
    rawSet(editorPatch(current, partial));
  },

  setColor: (index, color) => {
    if (pendingSnapshot === null) {
      pendingSnapshot = takeSnapshot(useGradientStore.getState());
    }
    const current = useGradientStore.getState();
    const layer = getActiveLayer(current);
    const newColors = layer.colors.map((c, i) =>
      i === index ? color : ([...c] as [number, number, number])
    );
    const newLayers = current.layers.map((l, i) =>
      i === current.activeLayerIndex ? { ...l, colors: newColors } : l
    );
    rawSet({ layers: newLayers, colors: newColors });
  },

  addColor: () => {
    const current = useGradientStore.getState();
    const layer = getActiveLayer(current);
    if (layer.colors.length >= 8) return;
    markPushPoint();
    flushPending();
    pushHistory(takeSnapshot(current));
    const newColors = [...layer.colors.map(c => [...c] as [number, number, number]), randomHue()];
    const newLayers = current.layers.map((l, i) =>
      i === current.activeLayerIndex ? { ...l, colors: newColors } : l
    );
    rawSet({ layers: newLayers, colors: newColors });
  },

  removeColor: (index) => {
    const current = useGradientStore.getState();
    const layer = getActiveLayer(current);
    if (layer.colors.length <= 2) return;
    markPushPoint();
    flushPending();
    pushHistory(takeSnapshot(current));
    const newColors = layer.colors.filter((_, i) => i !== index);
    const newLayers = current.layers.map((l, i) =>
      i === current.activeLayerIndex ? { ...l, colors: newColors } : l
    );
    rawSet({ layers: newLayers, colors: newColors });
  },

  loadPreset: (input) => {
    markPushPoint();
    flushPending();
    const current = useGradientStore.getState();
    // Colours come with the profile and range they are read in: a patch that
    // brings colours (a preset, a scene, a project saved before profiles or
    // HDR) without naming them is sRGB and standard range, whatever the scene
    // it is loaded over.
    const bringsColors = Array.isArray(input.layers) || input.colors !== undefined;
    let preset = bringsColors
      ? { ...input, colorProfile: input.colorProfile ?? "srgb", hdrHeadroom: input.hdrHeadroom ?? 0 }
      : input;
    if (preset.keyframes) {
      const index = preset.activeLayerIndex ?? current.activeLayerIndex;
      preset = { ...preset, keyframes: preset.keyframes.map(frame => bindLegacyFrame(frame, index)) };
    }
    pushHistory(takeSnapshot(current));
    if (Array.isArray(preset.layers)) {
      const nextLayers = preset.layers.map((layer) => createLayer(layer));
      const nextIndex = Math.min(
        Math.max(0, preset.activeLayerIndex ?? current.activeLayerIndex),
        nextLayers.length - 1,
      );
      const rest = { ...preset };
      delete rest.layers;
      delete rest.activeLayerIndex;
      if (rest.scene3D) {
        rest.scene3D = cloneScene3D(rest.scene3D);
      }
      rawSet({
        ...rest,
        layers: nextLayers,
        activeLayerIndex: nextIndex,
        ...deriveActiveLayerFields(nextLayers, nextIndex),
      } as Partial<GradientState>);
      return;
    }

    const patch = preset.scene3D ? { ...preset, scene3D: cloneScene3D(preset.scene3D) } : preset;
    rawSet(editorPatch(current, patch));
  },

  setLook: (type) => {
    const current = useGradientStore.getState();
    if (current.gradientType === type) return;
    current.setDiscrete(lookPatch(type));
  },

  randomize: () => {
    flushPending();
    const current = useGradientStore.getState();
    pushHistory(takeSnapshot(current));
    const look = randomLook(Math.random, current.colorProfile);
    const newLayers = current.layers.map((l, i) =>
      i === current.activeLayerIndex ? { ...l, ...look } : l
    );
    rawSet({
      layers: newLayers,
      ...deriveActiveLayerFields(newLayers, current.activeLayerIndex),
    });
  },

  undo: () => {
    markPushPoint();
    flushPending();
    if (past.length === 0) return;
    const current = useGradientStore.getState();
    future.push(takeSnapshot(current));
    const prev = past.pop()!;
    rawSet({
      ...prev,
      ...deriveActiveLayerFields(
        prev.layers as LayerParams[],
        prev.activeLayerIndex as number
      ),
    } as Partial<GradientState>);
  },

  redo: () => {
    markPushPoint();
    flushPending();
    if (future.length === 0) return;
    const current = useGradientStore.getState();
    past.push(takeSnapshot(current));
    const next = future.pop()!;
    rawSet({
      ...next,
      ...deriveActiveLayerFields(
        next.layers as LayerParams[],
        next.activeLayerIndex as number
      ),
    } as Partial<GradientState>);
  },

  // Layer management
  addLayer: () => {
    const current = useGradientStore.getState();
    if (current.layers.length >= MAX_LAYERS) return;
    markPushPoint();
    flushPending();
    pushHistory(takeSnapshot(current));
    const newLayer = createLayer({ ...lookPatch("halo"), blendMode: "screen", opacity: 1 });
    const newLayers = [...current.layers, newLayer];
    const newIndex = newLayers.length - 1;
    rawSet({
      layers: newLayers,
      activeLayerIndex: newIndex,
      ...deriveActiveLayerFields(newLayers, newIndex),
    });
  },

  removeLayer: (index) => {
    const current = useGradientStore.getState();
    if (current.layers.length <= 1) return;
    markPushPoint();
    flushPending();
    pushHistory(takeSnapshot(current));
    const newLayers = current.layers.filter((_, i) => i !== index);
    const order = current.layers.map((_, i) => i).filter(i => i !== index);
    const newIndex = current.activeLayerIndex === index
      ? Math.min(index, newLayers.length - 1)
      : order.indexOf(current.activeLayerIndex);
    rawSet({
      keyframes: remapFrames(current.keyframes, order),
      layers: newLayers,
      activeLayerIndex: newIndex,
      ...deriveActiveLayerFields(newLayers, newIndex),
    });
  },

  selectLayer: (index) => {
    const current = useGradientStore.getState();
    if (index < 0 || index >= current.layers.length) return;
    rawSet({
      activeLayerIndex: index,
      ...deriveActiveLayerFields(current.layers, index),
    });
  },

  setLayerParam: (param) => {
    flushPending();
    const current = useGradientStore.getState();
    pushHistory(takeSnapshot(current));
    const newLayers = current.layers.map((l, i) =>
      i === current.activeLayerIndex ? { ...l, ...param } : l
    );
    rawSet({
      layers: newLayers,
      ...deriveActiveLayerFields(newLayers, current.activeLayerIndex),
    });
  },

  setLayerOpacity: (index, opacity) => {
    if (pendingSnapshot === null) {
      pendingSnapshot = takeSnapshot(useGradientStore.getState());
    }
    const current = useGradientStore.getState();
    const newLayers = current.layers.map((l, i) =>
      i === index ? { ...l, opacity } : l
    );
    rawSet({ layers: newLayers });
  },

  setLayerBlendMode: (index, mode) => {
    markPushPoint();
    flushPending();
    const current = useGradientStore.getState();
    pushHistory(takeSnapshot(current));
    const newLayers = current.layers.map((l, i) =>
      i === index ? { ...l, blendMode: mode } : l
    );
    rawSet({ layers: newLayers });
  },

  toggleLayerVisibility: (index) => {
    markPushPoint();
    flushPending();
    const current = useGradientStore.getState();
    pushHistory(takeSnapshot(current));
    const newLayers = current.layers.map((l, i) =>
      i === index ? { ...l, visible: !l.visible } : l
    );
    rawSet({ layers: newLayers });
  },

  moveLayer: (from, to) => {
    const current = useGradientStore.getState();
    if (from === to) return;
    markPushPoint();
    flushPending();
    pushHistory(takeSnapshot(current));
    const order = current.layers.map((_, i) => i);
    order.splice(from, 1);
    order.splice(to, 0, from);
    const newLayers = order.map(index => current.layers[index]);
    const newIndex = order.indexOf(current.activeLayerIndex);
    rawSet({
      keyframes: remapFrames(current.keyframes, order),
      layers: newLayers,
      activeLayerIndex: newIndex,
      ...deriveActiveLayerFields(newLayers, newIndex),
    });
  },

  // Image actions
  setLayerImage: (layerIndex, dataURL) => {
    flushPending();
    const current = useGradientStore.getState();
    pushHistory(takeSnapshot(current));
    const newLayers = current.layers.map((l, i) =>
      i === layerIndex ? { ...l, imageData: dataURL } : l
    );
    rawSet({ layers: newLayers });
  },

  setScene3D: (partial) => {
    if (pendingSnapshot === null) {
      pendingSnapshot = takeSnapshot(useGradientStore.getState());
    }
    const current = useGradientStore.getState();
    rawSet({
      scene3D: {
        ...cloneScene3D(current.scene3D),
        ...partial,
      },
    });
  },

  addSceneObject: (kind) => {
    markPushPoint();
    flushPending();
    const current = useGradientStore.getState();
    pushHistory(takeSnapshot(current));
    const scene = cloneScene3D(current.scene3D);
    const object = createSceneObject(kind, scene.objects.length);
    scene.objects = [...scene.objects, object];
    scene.selectedObjectId = object.id;
    rawSet({ scene3DEnabled: true, scene3D: scene });
  },

  updateSceneObject: (id, partial) => {
    if (pendingSnapshot === null) {
      pendingSnapshot = takeSnapshot(useGradientStore.getState());
    }
    const current = useGradientStore.getState();
    const scene = cloneScene3D(current.scene3D);
    scene.objects = scene.objects.map((object) =>
      object.id === id ? { ...object, ...partial } : object
    );
    rawSet({ scene3D: scene });
  },

  removeSceneObject: (id) => {
    markPushPoint();
    flushPending();
    const current = useGradientStore.getState();
    pushHistory(takeSnapshot(current));
    const scene = cloneScene3D(current.scene3D);
    scene.objects = scene.objects.filter((object) => object.id !== id);
    if (scene.selectedObjectId === id) {
      scene.selectedObjectId = scene.objects[0]?.id ?? null;
    }
    rawSet({ scene3D: scene });
  },

  selectSceneObject: (id) => {
    const current = useGradientStore.getState();
    rawSet({ scene3D: { ...cloneScene3D(current.scene3D), selectedObjectId: id } });
  },

  addParticleField: () => {
    markPushPoint();
    flushPending();
    const current = useGradientStore.getState();
    pushHistory(takeSnapshot(current));
    const scene = cloneScene3D(current.scene3D);
    scene.particles = [...scene.particles, createParticleField(scene.particles.length)];
    rawSet({ scene3DEnabled: true, scene3D: scene });
  },

  updateParticleField: (id, partial) => {
    if (pendingSnapshot === null) {
      pendingSnapshot = takeSnapshot(useGradientStore.getState());
    }
    const current = useGradientStore.getState();
    const scene = cloneScene3D(current.scene3D);
    scene.particles = scene.particles.map((field) =>
      field.id === id ? { ...field, ...partial } : field
    );
    rawSet({ scene3D: scene });
  },

  removeParticleField: (id) => {
    markPushPoint();
    flushPending();
    const current = useGradientStore.getState();
    pushHistory(takeSnapshot(current));
    const scene = cloneScene3D(current.scene3D);
    scene.particles = scene.particles.filter((field) => field.id !== id);
    rawSet({ scene3D: scene });
  },

  // Timeline
  toggleTimeline: () => {
    markPushPoint();
    const current = useGradientStore.getState();
    rawSet({ timelineEnabled: !current.timelineEnabled });
  },

  addKeyframe: () => {
    markPushPoint();
    const current = useGradientStore.getState();
    flushPending();
    pushHistory(takeSnapshot(current));
    const index = current.activeLayerIndex;
    const time = current.timelinePosition;
    const existing = current.keyframes.findIndex(kf => Math.abs(kf.time - time) < 0.05);
    const previous = current.keyframes[existing];
    const newKf: Keyframe = {
      time: previous?.time ?? time,
      params: pickFields(current, GLOBAL_KEYS),
      layers: { ...previous?.layers, [index]: pickFields(current.layers[index], LAYER_KEYS) },
    };
    const newKeyframes = [...current.keyframes];
    if (existing >= 0) {
      newKeyframes[existing] = newKf;
    } else {
      newKeyframes.push(newKf);
    }
    newKeyframes.sort((a, b) => a.time - b.time);
    rawSet({ keyframes: newKeyframes });
  },

  removeKeyframe: (index) => {
    markPushPoint();
    const current = useGradientStore.getState();
    flushPending();
    pushHistory(takeSnapshot(current));
    rawSet({ keyframes: current.keyframes.filter((_, i) => i !== index) });
  },

  setTimelinePosition: (time) => {
    const position = Math.max(0, time);
    if (position !== useGradientStore.getState().timelinePosition) rawSet({ timelinePosition: position });
  },

  setTimelineDuration: (duration) => {
    rawSet({ timelineDuration: Math.max(1, duration) });
  },

  setTimelinePlaybackMode: (mode) => {
    rawSet({ timelinePlaybackMode: mode });
  },

}));

export function canUndo() { return past.length > 0 || pendingSnapshot !== null; }
export function canRedo() { return future.length > 0; }
