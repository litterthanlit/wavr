import {
  LIGHT_FIELD_PALETTES,
  LIGHT_FIELD_PALETTE_ROLES,
  LIGHT_GRADIENT_PALETTES,
  defaultSoftnessForGradientType,
  rotateHue,
  type ColorProfile,
  type GradientType,
  type LayerParams,
} from "@wavr/core";
import { presetThumbnail } from "./preset-thumbnail";

export type GradientOption = {
  value: GradientType;
  label: string;
  description: string;
};

export const GRADIENT_OPTIONS: GradientOption[] = [
  {
    value: "aperture",
    label: "Aperture",
    description: `Light shifts behind a still opening. Move the pointer to guide it. ${LIGHT_FIELD_PALETTE_ROLES.aperture}`,
  },
  {
    value: "cove",
    label: "Cove",
    description: `Light pouring in from every edge of the frame round a dark core. ${LIGHT_FIELD_PALETTE_ROLES.cove}`,
  },
  {
    value: "chamber",
    label: "Chamber",
    description: `Layers of light drift above a rippling pool. Move the pointer to shift your view. ${LIGHT_FIELD_PALETTE_ROLES.chamber}`,
  },
  {
    value: "resonance",
    label: "Resonance",
    description: "Layers of clouds breathe in slow motion. Colours run from deep shadow to the brightest mist.",
  },
  {
    value: "halo",
    label: "Halo",
    description: "A ring of light in a dark room. Colours run from the room to the hottest light.",
  },
  {
    value: "corona",
    label: "Corona",
    description: "Streamers of light pouring out round a dark eye; scale up and they hang as curtains. Colours run from the dark to the hottest light.",
  },
  {
    value: "lightWall",
    label: "Light wall",
    description: `Moving lights refract through curved glass panels. ${LIGHT_FIELD_PALETTE_ROLES.lightWall}`,
  },
  {
    value: "horizonGlow",
    label: "Horizon glow",
    description: "A planet's rim lit against a dark sky. Colours run from the night to the brightest light.",
  },
  {
    value: "lightLeak",
    label: "Light leak",
    description: "A flare sweeps across film and catches the lens. Colours run from the dark frame to the hottest light.",
  },
  {
    value: "liquidChrome",
    label: "Liquid chrome",
    description: "Flowing mirror metal. Colours run from its deepest shadow to its brightest highlight.",
  },
  {
    value: "iridescentFoil",
    label: "Iridescent foil",
    description: "Holographic foil whose colour shifts across its folds. Colours run from the shadow to the brightest sheen.",
  },
  {
    value: "inkSmoke",
    label: "Ink smoke",
    description: "A plume of smoke curling through dark water. Colours run from the water to the brightest strand.",
  },
  {
    value: "plasmaOrb",
    label: "Orb",
    description: "Two ribbons of light turn inside a glass sphere. Colours run from the dark to the brightest light.",
  },
  {
    value: "flow",
    label: "Flow 1",
    description: "Ribbons of coloured light streaming across the frame like silk in a slow current. Colours run from the deepest fold to the brightest crest.",
  },
  {
    value: "flow2",
    label: "Flow 2",
    description: "Flow as lit silk: light rakes across its folds from above. Colours run from the deepest fold to the brightest crest.",
  },
  {
    value: "pulse",
    label: "Pulse",
    description: "A breathing light whose swells of colour roll out from the centre and fade. Colours run from the dark room to the brightest beat.",
  },
  {
    value: "image",
    label: "Image",
    description: "A picture you upload. The pointer warps it and the effects finish it.",
  },
];

export const COMMAND_GRADIENT_TYPES = GRADIENT_OPTIONS.flatMap(({ value }) => (value === "image" ? [] : [value]));

const CURATED_PALETTES = {
  ...LIGHT_GRADIENT_PALETTES,
  ...LIGHT_FIELD_PALETTES,
} satisfies Record<Exclude<GradientType, "image">, [number, number, number][]>;

export function curatedPalette(type: GradientType): [number, number, number][] | null {
  return type === "image" ? null : CURATED_PALETTES[type].map((c) => [...c] as [number, number, number]);
}

export function lookPatch(type: GradientType): Pick<LayerParams, "gradientType" | "softness"> & Partial<Pick<LayerParams, "colors">> {
  const colors = curatedPalette(type);
  return {
    gradientType: type,
    softness: defaultSoftnessForGradientType(type),
    ...(colors && { colors }),
  };
}

/** The thumbnail of the type's flagship preset, the one whose id is the type's. */
export function lookThumbnail(type: GradientType): string | null {
  return presetThumbnail(type);
}

export const RANDOM_GRADIENT_TYPES = Object.keys(CURATED_PALETTES) as (keyof typeof CURATED_PALETTES)[];

export function randomLook(
  random: () => number,
  colorProfile: ColorProfile,
): Pick<LayerParams, "gradientType" | "colors" | "softness"> {
  const gradientType = RANDOM_GRADIENT_TYPES[Math.floor(random() * RANDOM_GRADIENT_TYPES.length)];
  const degrees = random() * 360;
  return {
    gradientType,
    colors: CURATED_PALETTES[gradientType].map((color) => rotateHue(color, degrees, colorProfile === "display-p3")),
    softness: defaultSoftnessForGradientType(gradientType),
  };
}

/** The picker's name for a type ("Liquid chrome"), for anywhere a type is shown. */
export function gradientTypeLabel(type: LayerParams["gradientType"]): string {
  return GRADIENT_OPTIONS.find((option) => option.value === type)?.label ?? type;
}

export function defaultSoftnessForType(type: LayerParams["gradientType"]): number {
  return defaultSoftnessForGradientType(type);
}
