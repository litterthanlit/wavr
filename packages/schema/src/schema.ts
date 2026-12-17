import { z } from "zod";
import { d } from "./descriptions.gen";
import { ColorProfile, ColorSpace } from "./primitives";
import { LayerConfig } from "./layer";
import {
  RealBloomEffect,
  DebandEffect,
} from "./effects";

export const GradientConfig = d(
  "GradientConfig",
  z.object({
    version: d("GradientConfig.version", z.literal("2.0.0")),
    colorSpace: d("GradientConfig.colorSpace", ColorSpace).default("linear"),
    layers: d("GradientConfig.layers", z.array(LayerConfig).min(1).max(4)),

    grain: d("GradientConfig.grain", z.number().min(0).max(1)).default(0),
    vignette: d("GradientConfig.vignette", z.number().min(0).max(1)).default(0),
    mouseReact: d("GradientConfig.mouseReact", z.number().min(0).max(1)).default(0.5),
    oklabEnabled: d("GradientConfig.oklabEnabled", z.boolean()).default(true),
    toneMapMode: d("GradientConfig.toneMapMode", z.number().int().min(0).max(3)).default(1),
    colorProfile: d("GradientConfig.colorProfile", ColorProfile).default("srgb"),
    hdrHeadroom: d("GradientConfig.hdrHeadroom", z.number().min(0).max(3)).default(0),

    realBloom: RealBloomEffect.optional(),
    deband: DebandEffect.optional(),
  }).strict()
);
export type GradientConfig = z.infer<typeof GradientConfig>;
