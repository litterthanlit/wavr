import { PRESETS } from "./index";

// Lead with distinct silhouettes before showing colour variations of the same shader.
// This is an editor ordering only. Export names and catalogue order remain stable.
const featuredIds = ["resonance", "chamber", "plasmaOrb", "lightWall", "aperture", "lightLeak"];
const byId = new Map(PRESETS.map(preset => [preset.id, preset]));
const remaining = PRESETS.filter(preset => !featuredIds.includes(preset.id));

export const PRESET_GROUPS = [
  {
    label: "Featured",
    presets: featuredIds.flatMap(id => byId.get(id) ?? []),
  },
  {
    label: "Light and space",
    presets: remaining.filter(preset => preset.category === "lightFields"),
  },
  {
    label: "Motion and texture",
    presets: remaining.filter(preset => preset.category === "light"),
  },
];
