import type { GradientType, LayerParams } from "@wavr/core";
import { lookPatch } from "../gradient-types";
import type { ShaderControlKey } from "../shader-controls";
import { PRESET_CATALOG, PRESET_CATEGORIES, type PresetCategory } from "@wavr/core/presets";
import { presetToStorePatch, type PresetData } from "../preset-patch";
import { presetThumbnail } from "../preset-thumbnail";

// Presets are defined once, in @wavr/core/presets (catalog.ts). The editor
// loads them as flat patches; see presetToStorePatch. Each has a pre-rendered
// thumbnail (presetThumbnail).

export type { PresetCategory };

export interface Preset {
  id: string;
  name: string;
  category: PresetCategory;
  data: PresetData;
  /** URL of its pre-rendered 4:3 WebP, or null if it has none yet. */
  thumbnail: string | null;
}

export const CATEGORY_LABELS = Object.fromEntries(
  PRESET_CATEGORIES.map((category) => [category.id, category.label]),
) as Record<PresetCategory, string>;

export const CATEGORY_ORDER: PresetCategory[] = PRESET_CATEGORIES.map((category) => category.id);

export const PRESETS: Preset[] = PRESET_CATALOG.map((entry) => ({
  id: entry.id,
  name: entry.name,
  category: entry.category,
  data: presetToStorePatch(entry.config),
  thumbnail: presetThumbnail(entry.id),
}));

// A shader switch starts at its own proportions and pace. Only a preset
// should change the scene's effects, brightness or color profile.
export type ShaderLook = ReturnType<typeof lookPatch> & Partial<Pick<LayerParams, ShaderControlKey>>;

export function shaderLook(type: GradientType): ShaderLook {
  const look = lookPatch(type);
  const preset = PRESETS.find(p => p.id === type);
  if (!preset) return look;
  const { speed, scale, complexity, distortion, fill, focus, softness } = preset.data;
  return { ...look, speed, scale, complexity, distortion, fill, focus, softness: softness ?? look.softness };
}
