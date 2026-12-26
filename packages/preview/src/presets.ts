import { PIECES } from "@wavr/core/presets";
import { presets as allPresets } from "@wavr/core/presets/all";
import type { GradientConfig } from "@wavr/core";

export const presets: Record<string, GradientConfig> = allPresets;

export const PRESET_OPTIONS = PIECES.map(p=>({id:p.looks[0].id,label:p.name}));

export function getPreset(id: string): GradientConfig | undefined {
  return presets[id];
}
