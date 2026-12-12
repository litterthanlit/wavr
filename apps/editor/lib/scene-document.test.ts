import { describe, expect, it } from "vitest";
import { createLayer } from "@wavr/core";
import { WavrSceneDocument } from "@wavr/schema";
import { DEFAULT_SCENE_3D_STATE, cloneScene3D } from "./scene3d";
import {
  getRuntimeEmbedFidelityReport,
  importSceneDocumentJson,
  SceneDocumentImportError,
  sceneDocumentToJson,
  sceneDocumentToStorePatch,
  storeToSceneDocument,
} from "./scene-document";
import type { GradientState } from "./store";

function minimalState(overrides: Partial<GradientState> = {}): GradientState {
  const layer = createLayer();
  return {
    layers: [layer],
    activeLayerIndex: 0,
    brightness: 1,
    saturation: 1,
    noiseEnabled: false,
    noiseIntensity: 0.3,
    noiseScale: 1,
    grain: 0,
    mouseReact: 0.5,
    bloomEnabled: false,
    bloomIntensity: 0.3,
    vignette: 0,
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
    curlScale: 1,
    kaleidoscopeEnabled: false,
    kaleidoscopeSegments: 6,
    kaleidoscopeRotation: 0,
    reactionDiffEnabled: false,
    reactionDiffIntensity: 0.5,
    reactionDiffScale: 1,
    pixelSortEnabled: false,
    pixelSortIntensity: 0.5,
    pixelSortThreshold: 0.5,
    feedbackEnabled: false,
    feedbackDecay: 0.5,
    oklabEnabled: true,
    toneMapMode: 1,
    colorProfile: "srgb",
    hdrHeadroom: 0,
    rippleEnabled: false,
    rippleIntensity: 0.5,
    glowEnabled: false,
    glowIntensity: 0.5,
    glowRadius: 0.05,
    causticEnabled: false,
    causticIntensity: 0.5,
    liquifyEnabled: false,
    liquifyIntensity: 0.3,
    liquifyScale: 2,
    trailEnabled: false,
    trailLength: 0.96,
    trailWidth: 0.05,
    realBloomEnabled: false,
    debandEnabled: true,
    debandStrength: 1,
    performanceMode: "auto",
    playing: true,
    timelineEnabled: false,
    timelineDuration: 10,
    timelinePlaybackMode: "loop",
    keyframes: [],
    timelinePosition: 0,
    customGLSL: null,
    parallaxEnabled: false,
    parallaxStrength: 0.5,
    threeDEnabled: false,
    threeDShape: 0,
    threeDPerspective: 1.5,
    threeDRotationSpeed: 0.3,
    threeDZoom: 1,
    threeDLighting: 0.5,
    meshDistortionEnabled: false,
    meshDisplacement: 0.3,
    meshFrequency: 2,
    meshSpeed: 0.5,
    scene3DEnabled: false,
    scene3D: cloneScene3D(DEFAULT_SCENE_3D_STATE),
    gradientType: layer.gradientType,
    speed: layer.speed,
    complexity: layer.complexity,
    scale: layer.scale,
    distortion: layer.distortion,
    softness: layer.softness,
    fill: layer.fill,
    focus: layer.focus,
    colors: layer.colors,
    set: () => {},
    setDiscrete: () => {},
    commitSet: () => {},
    setColor: () => {},
    addColor: () => {},
    removeColor: () => {},
    loadPreset: () => {},
    setLook: () => {},
    randomize: () => {},
    undo: () => {},
    redo: () => {},
    addLayer: () => {},
    removeLayer: () => {},
    selectLayer: () => {},
    setLayerParam: () => {},
    setLayerOpacity: () => {},
    setLayerBlendMode: () => {},
    toggleLayerVisibility: () => {},
    moveLayer: () => {},
    setLayerImage: () => {},
    setScene3D: () => {},
    addSceneObject: () => {},
    updateSceneObject: () => {},
    removeSceneObject: () => {},
    selectSceneObject: () => {},
    addParticleField: () => {},
    updateParticleField: () => {},
    removeParticleField: () => {},
    toggleTimeline: () => {},
    addKeyframe: () => {},
    removeKeyframe: () => {},
    setTimelinePosition: () => {},
    setTimelineDuration: () => {},
    setTimelinePlaybackMode: () => {},
    ...overrides,
  };
}

describe("editor scene document adapter", () => {
  it("preserves disabled sonar when reopening a saved Resonance scene", () => {
    const layer = createLayer({ gradientType: "resonance", sonarEnabled: false });
    const scene = storeToSceneDocument(minimalState({ layers: [layer] }));
    const { patch } = importSceneDocumentJson(sceneDocumentToJson(scene));
    expect(patch.layers?.[0]?.sonarEnabled).toBe(false);
  });

  it("exports schema-owned editor state as a valid scene document", () => {
    const layer = createLayer({
      gradientType: "halo",
      opacity: 0.72,
      blendMode: "screen",
      depth: 0.25,
    });
    const document = storeToSceneDocument(minimalState({
      layers: [layer],
      gradientType: "halo",
      brightness: 1.2,
      noiseEnabled: true,
      noiseIntensity: 0.45,
      performanceMode: "battery",
    }), {
      name: "Hero scene",
      canvas: { width: 1920, height: 1080 },
    });

    expect(() => WavrSceneDocument.parse(document)).not.toThrow();
    expect(document.meta.name).toBe("Hero scene");
    expect(document.canvas).toMatchObject({ width: 1920, height: 1080 });
    expect(document.performanceProfile).toBe("battery");
    expect(document.layers[0]).toMatchObject({
      kind: "shader",
      opacity: 0.72,
      blendMode: "screen",
      source: {
        kind: "gradient",
        gradient: {
          type: "halo",
          depth: 0.25,
        },
      },
    });
    expect(document.globals.brightness).toBe(1.2);
    expect(document.postEffects.find((effect) => effect.type === "noise")).toMatchObject({
      enabled: true,
      params: { intensity: 0.45 },
    });
  });

  it("preserves editor layer visibility in the scene document", () => {
    const visibleLayer = createLayer({ gradientType: "lightWall", visible: true });
    const hiddenLayer = createLayer({ gradientType: "plasmaOrb", visible: false });

    const document = storeToSceneDocument(minimalState({
      layers: [visibleLayer, hiddenLayer],
    }));

    expect(document.layers.map((layer) => layer.visible)).toEqual([true, false]);
  });

  it("converts existing timeline keyframes into property tracks", () => {
    const document = storeToSceneDocument(minimalState({
      timelineEnabled: true,
      timelineDuration: 12,
      timelinePlaybackMode: "bounce",
      keyframes: [
        { time: 0, params: { speed: 0.2, brightness: 1 } },
        { time: 4, params: { speed: 0.8, brightness: 1.4, noiseIntensity: 0.65 } },
      ],
    }));

    expect(document.timeline.duration).toBe(12);
    expect(document.timeline.playback).toBe("bounce");
    expect(document.timeline.tracks).toEqual([
      {
        id: "track-layers-layer-1-source-gradient-speed",
        targetPath: "layers.layer-1.source.gradient.speed",
        valueType: "number",
        keyframes: [
          { time: 0, value: 0.2, easing: "ease" },
          { time: 4, value: 0.8, easing: "ease" },
        ],
      },
      {
        id: "track-globals-brightness",
        targetPath: "globals.brightness",
        valueType: "number",
        keyframes: [
          { time: 0, value: 1, easing: "ease" },
          { time: 4, value: 1.4, easing: "ease" },
        ],
      },
      {
        id: "track-postEffects-noise-params-intensity",
        targetPath: "postEffects.noise.params.intensity",
        valueType: "number",
        keyframes: [
          { time: 4, value: 0.65, easing: "ease" },
        ],
      },
    ]);
  });

  it("serializes scene documents as stable pretty JSON", () => {
    const document = storeToSceneDocument(minimalState(), { name: "JSON scene" });
    const json = sceneDocumentToJson(document);

    expect(JSON.parse(json)).toMatchObject({
      version: "wavr.scene.v1",
      meta: { name: "JSON scene" },
    });
    expect(json).toContain('\n  "version": "wavr.scene.v1"');
  });

  it("loads scene document timeline tracks into the current project shape", () => {
    const document = storeToSceneDocument(minimalState({
      timelineEnabled: true,
      timelineDuration: 12,
      timelinePlaybackMode: "bounce",
      keyframes: [
        { time: 0, params: { speed: 0.2, brightness: 1 } },
        { time: 4, params: { speed: 0.8, brightness: 1.4, noiseIntensity: 0.65 } },
      ],
    }));

    const patch = sceneDocumentToStorePatch(document);

    expect(patch).toMatchObject({
      timelineEnabled: true,
      timelineDuration: 12,
      timelinePlaybackMode: "bounce",
      keyframes: [
        { time: 0, layers: { 0: { speed: 0.2 } }, params: { brightness: 1 } },
        { time: 4, layers: { 0: { speed: 0.8 } }, params: { brightness: 1.4, noiseIntensity: 0.65 } },
      ],
    });
  });

  it("imports valid scene document JSON into a store patch", () => {
    const document = storeToSceneDocument(minimalState({
      layers: [createLayer({ gradientType: "plasmaOrb", speed: 0.7 })],
      gradientType: "plasmaOrb",
      speed: 0.7,
      brightness: 1.3,
      performanceMode: "quality",
    }), {
      name: "Imported scene",
    });

    const imported = importSceneDocumentJson(sceneDocumentToJson(document));

    expect(imported.document.meta.name).toBe("Imported scene");
    expect(imported.patch).toMatchObject({
      brightness: 1.3,
      performanceMode: "quality",
      layers: [
        expect.objectContaining({
          gradientType: "plasmaOrb",
          speed: 0.7,
        }),
      ],
    });
  });

  it("imports a scene document naming a retired gradient type as lightWall", () => {
    const colors: [number, number, number][] = [[0.9, 0.2, 0.3], [0.2, 0.3, 0.9]];
    const document = JSON.parse(sceneDocumentToJson(storeToSceneDocument(minimalState({
      layers: [createLayer({ colors, speed: 0.7 })],
    }))));
    document.layers[0].source.gradient.type = "mesh";

    const imported = importSceneDocumentJson(JSON.stringify(document));

    expect(imported.document.layers[0]?.source).toMatchObject({ gradient: { type: "lightWall", colors } });
    expect(imported.patch.layers).toEqual([expect.objectContaining({ gradientType: "lightWall", colors, speed: 0.7 })]);
  });

  it("reports invalid JSON during scene document import", () => {
    expect.assertions(2);

    try {
      importSceneDocumentJson("{not-json");
    } catch (error) {
      expect(error).toBeInstanceOf(SceneDocumentImportError);
      expect((error as SceneDocumentImportError).code).toBe("invalid-json");
    }
  });

  it("reports schema errors during scene document import", () => {
    expect.assertions(3);

    try {
      importSceneDocumentJson(JSON.stringify({ version: "wavr.scene.v1" }));
    } catch (error) {
      expect(error).toBeInstanceOf(SceneDocumentImportError);
      expect((error as SceneDocumentImportError).code).toBe("invalid-schema");
      expect((error as SceneDocumentImportError).issues[0]).toContain("meta");
    }
  });

  it("restores imported timeline tracks through the scene document import path", () => {
    const document = storeToSceneDocument(minimalState({
      activeLayerIndex: 0,
      timelineEnabled: true,
      timelineDuration: 14,
      timelinePlaybackMode: "once",
      keyframes: [
        { time: 1, params: { distortion: 0.15, hueShift: 12 } },
        { time: 6, params: { distortion: 0.55, hueShift: -20 } },
      ],
    }));

    const imported = importSceneDocumentJson(sceneDocumentToJson(document));

    expect(imported.patch).toMatchObject({
      activeLayerIndex: 0,
      timelineEnabled: true,
      timelineDuration: 14,
      timelinePlaybackMode: "once",
      keyframes: [
        { time: 1, layers: { 0: { distortion: 0.15 } }, params: { hueShift: 12 } },
        { time: 6, layers: { 0: { distortion: 0.55 } }, params: { hueShift: -20 } },
      ],
    });
  });

  it("summarizes render-plan fidelity for runtime embeds", () => {
    const report = getRuntimeEmbedFidelityReport(minimalState({
      debandEnabled: false,
    }));

    expect(report).toMatchObject({
      passCount: 2,
      resourceCount: 1,
      activeEffects: [],
      compatibilityWarnings: [],
      estimatedCost: {
        drawPasses: 2,
        resourceCount: 1,
        fullResolutionPasses: 2,
        activeEffects: 0,
      },
    });
  });

  it("surfaces render-plan compatibility warnings for real bloom with feedback", () => {
    const report = getRuntimeEmbedFidelityReport(minimalState({
      feedbackEnabled: true,
      realBloomEnabled: true,
      debandEnabled: false,
    }));

    expect(report.activeEffects).toEqual([
      { id: "feedback", label: "Feedback" },
      { id: "realBloom", label: "Real Bloom" },
    ]);
    expect(report.compatibilityWarnings).toEqual([
      expect.objectContaining({
        code: "real-bloom-feedback-disabled",
        severity: "warning",
        message: "Real bloom is skipped while feedback is active in the current renderer.",
        effectId: "realBloom",
      }),
    ]);
  });
});
