import { readFileSync } from "node:fs";
import { afterEach, expect, it } from "vitest";
import { GradientEngine, GRADIENT_TYPE_IDS } from "@wavr/core";
import { applyTimeline, createFrameSource } from "./frame-state";
import { importSceneDocumentJson, storeToSceneDocument } from "./scene-document";
import { useGradientStore } from "./store";
import { createFakeGL } from "./test-utils/fake-webgl";

const read = useGradientStore.getState;
const initial = read();
afterEach(() => useGradientStore.setState(initial));

it.each(["seek", "play", "capture"])("uploads Aperture scale during %s", (mode) => {
  const json = readFileSync("../../plans/assets/008-aperture-scale.json", "utf8");
  read().loadPreset({ ...importSceneDocumentJson(json).patch, playing: mode === "play" });
  const source = createFrameSource(read);
  const { canvas, draws, programOf } = createFakeGL();
  const engine = new GradientEngine(canvas, {});
  try {
    const scales = [0, 4, 8].map((time) => {
      if (mode === "seek") read().setTimelinePosition(time);
      const frame = mode === "capture" ? applyTimeline(read(), time) : source.sample(time * 1000);
      draws.length = 0;
      engine.render(frame);
      return draws.find(draw => programOf(draw)?.gradientId === GRADIENT_TYPE_IDS.aperture)?.uniforms.u_scale;
    });
    expect(scales).toEqual([1.15, expect.closeTo(0.675), 0.2]);
    expect(read().layers[0].scale).toBe(0.2);
  } finally {
    engine.destroy();
  }
});

it("keeps simultaneous targets through selection, reorder, undo, JSON and deletion", () => {
  read().loadPreset({ playing: false, timelineEnabled: true, timelinePosition: 0 });
  read().setLayerParam({ scale: 1.2 });
  read().addKeyframe();
  read().addLayer();
  read().setLayerParam({ scale: 0.3 });
  read().addKeyframe();
  read().setLayerParam({ scale: 2 });
  read().selectLayer(0);
  read().setLayerParam({ scale: 3 });
  const scales = () => applyTimeline(read(), 0).layers.map(layer => layer.scale);
  expect(scales()).toEqual([1.2, 0.3]);
  read().moveLayer(1, 0);
  expect(read().activeLayerIndex).toBe(1);
  expect(scales()).toEqual([0.3, 1.2]);
  read().undo();
  expect(scales()).toEqual([1.2, 0.3]);
  read().redo();
  const json = JSON.stringify(storeToSceneDocument(read()));
  read().loadPreset(importSceneDocumentJson(json).patch);
  expect(scales()).toEqual([0.3, 1.2]);
  read().removeLayer(0);
  expect(scales()).toEqual([1.2]);
  read().addLayer();
  expect(scales()[1]).toBe(read().layers[1].scale);
});

it("binds legacy keys on load and keeps paused edits separate until keyed", () => {
  read().addLayer();
  read().loadPreset({
    playing: false, timelineEnabled: true, timelinePosition: 0, activeLayerIndex: 1,
    keyframes: [{ time: 0, params: { scale: 0.7, brightness: 0.5 } }],
  });
  const source = createFrameSource(read);
  read().selectLayer(0);
  const frame = source.sample(0);
  expect(frame.layers[0]).toBe(read().layers[0]);
  expect(frame.layers[1].scale).toBe(0.7);
  expect(frame.brightness).toBe(0.5);
  expect(source.sample(100)).toBe(frame);
  read().selectLayer(1);
  read().setLayerParam({ scale: 1.4 });
  expect(source.sample(200).layers[1].scale).toBe(0.7);
  read().addKeyframe();
  expect(source.sample(300).layers[1].scale).toBe(1.4);
});

it("samples sparse layer and global tracks independently across playback boundaries", () => {
  const state = {
    ...initial, timelineEnabled: true, timelineDuration: 8,
    keyframes: [
      { time: 0, params: {}, layers: { 0: { scale: 1 } } },
      { time: 4, params: { brightness: 1.3 } },
      { time: 8, params: {}, layers: { 0: { scale: 2 } } },
    ],
  };
  expect(applyTimeline(state, 4).layers[0].scale).toBe(1.5);
  expect(applyTimeline({ ...state, timelinePlaybackMode: "loop" }, 8).layers[0].scale).toBe(1);
  expect(applyTimeline({ ...state, timelinePlaybackMode: "bounce" }, 12).layers[0].scale).toBe(1.5);
  expect(applyTimeline({ ...state, timelinePlaybackMode: "once" }, 12).layers[0].scale).toBe(2);
});
