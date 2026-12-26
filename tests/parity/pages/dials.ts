// Dials page, driven by tests/parity/dials.test.ts: how much of the picture
// each dial in Tune changes, end to end.

import { GradientEngine, resolveConfig } from "@wavr/core";
import { PIECES } from "@wavr/core/presets";
import { complexitySlider, controlRange, shaderControls } from "../../../apps/editor/lib/shader-controls";

export interface DialReach {
  look: string;
  dial: string;
  /** Share of the frame that moves by more than 8 of 255 between the dial's two ends, at the best of three moments. */
  seen: number;
}

declare global {
  interface Window {
    __wavrLooks: string[];
    __wavrDials: (look: string) => DialReach[];
  }
}

const SIZE = { width: 240, height: 150 };
const TIMES = [4, 23, 61];
const LOOKS = PIECES.flatMap(({ name, looks }) => looks.map((look) => ({ ...look, name: `${name}, ${look.label}` })));

window.__wavrLooks = LOOKS.map(({ id }) => id);

window.__wavrDials = (id) => {
  const look = LOOKS.find((entry) => entry.id === id)!;
  const state = { ...resolveConfig(look.config), grain: 0 };
  const layer = state.layers[0]!;
  const engine = new GradientEngine(Object.assign(document.createElement("canvas"), SIZE));
  try {
    const levels = complexitySlider(layer.gradientType, layer.complexity);
    // Speed changes nothing at a given moment, by design.
    const dials = shaderControls(layer.gradientType).filter(({ key }) => key !== "speed");
    return dials.map(({ key, label }) => {
      const range = controlRange(layer.gradientType, key, levels.max);
      const fromDial = key === "complexity" ? levels.fromSlider : (range.fromDial ?? ((value: number) => value));
      const shoot = (value: number, time: number) => {
        engine.setElapsedTime(time);
        return engine.capturePixels({ ...state, layers: [{ ...layer, [key]: fromDial(value) }] });
      };
      const seen = TIMES.map((time) => {
        const low = shoot(range.min, time);
        const high = shoot(range.max, time);
        let moved = 0;
        for (let i = 0; i < low.length; i += 4) {
          const change = [0, 1, 2].reduce((sum, c) => sum + Math.abs(low[i + c]! - high[i + c]!), 0) / 3;
          if (change > 8) moved++;
        }
        return moved / (low.length / 4);
      });
      return { look: look.name, dial: label, seen: Math.max(...seen) };
    });
  } finally {
    engine.destroy();
  }
};
