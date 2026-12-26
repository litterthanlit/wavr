import { afterEach, describe, expect, it } from "vitest";
import { useGradientStore } from "./store";
import { PRESETS } from "./presets";
import { Gallery } from "./gallery";
import { galleryRooms } from "./gallery-rooms";
import { PRESET_GROUPS } from "./presets/groups";
import { activePreset, layerPreset } from "./presets/match";

const state = useGradientStore.getState;
const initial = state();

afterEach(() => useGradientStore.setState(initial));

describe("editor preset identity", () => {
  it("shows each preset once and leads with distinct shaders", () => {
    const groups = PRESET_GROUPS.flatMap(group => group.presets.map(preset => preset.id));
    expect(groups.sort()).toEqual(PRESETS.map(preset => preset.id).sort());
    const featured = PRESET_GROUPS[0].presets.map(preset => preset.data.gradientType);
    expect(new Set(featured).size).toBe(6);
    expect(featured).toContain("resonance");
  });

  it("recognises the initial scene and each applied catalogue preset", () => {
    expect(activePreset(state())?.id).toBe("aperture");
    for (const preset of PRESETS) {
      state().loadPreset(preset.data);
      expect(activePreset(state())?.id, preset.id).toBe(preset.id);
    }
  });

  it("continues from the selected preset when entering Play", () => {
    const rooms = galleryRooms();
    const gallery = new Gallery();
    for (const from of rooms) {
      for (const to of rooms) {
        state().loadPreset(PRESETS.find(p => p.id === from.id)!.data);
        state().loadPreset(PRESETS.find(p => p.id === to.id)!.data);
        gallery.start(state(), rooms, false);
        expect(gallery.snapshot().name, `${from.id} → ${to.id}`).toBe(to.name);
      }
    }
  });

  it("distinguishes layers with the same shader, clearing and restoring the match on edit and undo", () => {
    const cove = PRESETS.find(p => p.id === "cove")!;
    const ember = PRESETS.find(p => p.id === "emberCove")!;
    state().loadPreset(cove.data);
    state().addLayer();
    state().loadPreset(ember.data);
    expect(state().layers.map(layer => layerPreset(layer, state())?.name)).toEqual(["Cove", "Ember cove"]);
    state().setDiscrete({ speed: 1.7 });
    expect(activePreset(state())).toBeUndefined();
    state().undo();
    expect(activePreset(state())).toBe(ember);
    state().setColor(0, [0.1, 0.1, 0.1]);
    expect(activePreset(state())).toBeUndefined();
  });

  it("restores Resonance sonar on undo or reapplying the preset", () => {
    const resonance = PRESETS.find(p => p.id === "resonance")!;
    state().loadPreset(resonance.data);
    state().setDiscrete({ sonarEnabled: false });
    expect(state().layers[0].sonarEnabled).toBe(false);
    expect(activePreset(state())).toBeUndefined();
    state().undo();
    expect(state().sonarEnabled).toBe(true);
    expect(activePreset(state())).toBe(resonance);
    state().redo();
    expect(state().sonarEnabled).toBe(false);
    state().loadPreset(resonance.data);
    expect(state().layers[0].sonarEnabled).toBe(true);
  });

  it("clears the selection on changes to preset effects and ignores playback", () => {
    state().set({ playing: false, timelinePosition: 2 });
    expect(activePreset(state())?.id).toBe("aperture");
    state().setDiscrete({ grain: 0.2 });
    expect(activePreset(state())).toBeUndefined();
  });
});
