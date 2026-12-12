import { expect, it } from "vitest";
import { useGradientStore as store } from "./store";

it("keeps layers stable for global edits and mirrors the selected layer through undo", () => {
  const { addLayer, set, commitSet, setDiscrete, loadPreset, undo, redo } = store.getState();
  addLayer();
  const original = store.getState().layers;
  set({ grain: 0.3 });
  commitSet();
  loadPreset({ brightness: 1.25 });
  expect(store.getState().layers).toBe(original);

  set({ scale: 1.6 });
  commitSet();
  setDiscrete({ distortion: 0.5 });
  loadPreset({ scale: 0.4, grain: 0.1 });
  const changed = store.getState();
  expect(changed.layers[0]).toBe(original[0]);
  expect(changed.layers[1]).toMatchObject({ scale: 0.4, distortion: 0.5 });
  expect(changed.scale).toBe(0.4);
  undo();
  expect(store.getState()).toMatchObject({ scale: 1.6, grain: 0.3 });
  expect(store.getState().layers[1].scale).toBe(1.6);
  redo();
  expect(store.getState()).toMatchObject({ scale: 0.4, grain: 0.1 });
  expect(store.getState().layers[1].scale).toBe(0.4);
});
