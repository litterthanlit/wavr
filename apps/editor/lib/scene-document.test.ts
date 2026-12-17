import { describe, expect, it } from "vitest";
import { createLayer } from "@wavr/core";
import { WavrSceneDocument } from "@wavr/schema";
import {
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
    grain: 0,
    mouseReact: 0.5,
    vignette: 0,
    oklabEnabled: true,
    toneMapMode: 1,
    colorProfile: "srgb",
    hdrHeadroom: 0,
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
      vignette: 0.2,
      debandEnabled: true,
      debandStrength: 0.45,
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
    expect(document.globals.vignette).toBe(0.2);
    expect(document.postEffects.find((effect) => effect.type === "deband")).toMatchObject({
      enabled: true,
      params: { strength: 0.45 },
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
        { time: 0, params: { speed: 0.2, vignette: 1 } },
        { time: 4, params: { speed: 0.8, vignette: 0.4 } },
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
        id: "track-globals-vignette",
        targetPath: "globals.vignette",
        valueType: "number",
        keyframes: [
          { time: 0, value: 1, easing: "ease" },
          { time: 4, value: 0.4, easing: "ease" },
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
        { time: 0, params: { speed: 0.2, vignette: 1 } },
        { time: 4, params: { speed: 0.8, vignette: 0.4 } },
      ],
    }));

    const patch = sceneDocumentToStorePatch(document);

    expect(patch).toMatchObject({
      timelineEnabled: true,
      timelineDuration: 12,
      timelinePlaybackMode: "bounce",
      keyframes: [
        { time: 0, layers: { 0: { speed: 0.2 } }, params: { vignette: 1 } },
        { time: 4, layers: { 0: { speed: 0.8 } }, params: { vignette: 0.4 } },
      ],
    });
  });

  it("imports valid scene document JSON into a store patch", () => {
    const document = storeToSceneDocument(minimalState({
      layers: [createLayer({ gradientType: "plasmaOrb", speed: 0.7 })],
      gradientType: "plasmaOrb",
      speed: 0.7,
      vignette: 0.3,
      performanceMode: "quality",
    }), {
      name: "Imported scene",
    });

    const imported = importSceneDocumentJson(sceneDocumentToJson(document));

    expect(imported.document.meta.name).toBe("Imported scene");
    expect(imported.patch).toMatchObject({
      vignette: 0.3,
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
        { time: 1, params: { distortion: 0.15, vignette: 0.12 } },
        { time: 6, params: { distortion: 0.55, vignette: 0.2 } },
      ],
    }));

    const imported = importSceneDocumentJson(sceneDocumentToJson(document));

    expect(imported.patch).toMatchObject({
      activeLayerIndex: 0,
      timelineEnabled: true,
      timelineDuration: 14,
      timelinePlaybackMode: "once",
      keyframes: [
        { time: 1, layers: { 0: { distortion: 0.15 } }, params: { vignette: 0.12 } },
        { time: 6, layers: { 0: { distortion: 0.55 } }, params: { vignette: 0.2 } },
      ],
    });
  });
});
