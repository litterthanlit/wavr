import { LIGHT_GRADIENT_PALETTES } from "../layers";
import { GradientConfig } from "../types";

// The light modes (gradients.glsl, "Light gradients"). Their palettes run from
// the deepest shadow to the brightest light, so each preset carries one.

// Graphite and steel mirror metal.
export const liquidChrome: GradientConfig = {
  layers: [{
    type: "liquidChrome",
    colors: LIGHT_GRADIENT_PALETTES.liquidChrome,
    speed: 0.4,
    complexity: 3,
    scale: 1,
    distortion: 0.3,
    softness: 0,
  }],
  grain: 0.04,
  vignette: 0.25,
};

export const goldChrome: GradientConfig = {
  layers: [{
    type: "liquidChrome",
    colors: [[0.039, 0.024, 0.012], [0.165, 0.102, 0.047], [0.478, 0.329, 0.125], [0.839, 0.635, 0.29], [1, 0.941, 0.8]],
    speed: 0.4,
    complexity: 3,
    scale: 1,
    distortion: 0.3,
    softness: 0,
  }],
  grain: 0.04,
  vignette: 0.25,
};

// Violet atmosphere over a dark planet, peach where the sun sits.
export const horizonGlow: GradientConfig = {
  layers: [{
    type: "horizonGlow",
    colors: LIGHT_GRADIENT_PALETTES.horizonGlow,
    speed: 0.4,
    complexity: 3,
    scale: 1,
    distortion: 0.3,
    softness: 0.5,
  }],
  grain: 0.06,
};

// First light: plum over the night side, orange where the sun is about to rise.
export const dawnHorizon: GradientConfig = {
  layers: [{
    type: "horizonGlow",
    colors: [[0.008, 0.012, 0.022], [0.04, 0.06, 0.13], [0.2, 0.09, 0.19], [0.78, 0.3, 0.16], [1, 0.82, 0.55]],
    speed: 0.4,
    complexity: 3,
    scale: 1,
    distortion: 0.3,
    softness: 0.5,
  }],
  grain: 0.06,
};

export const iceHorizon: GradientConfig = {
  layers: [{
    type: "horizonGlow",
    colors: [[0.008, 0.024, 0.047], [0.039, 0.208, 0.345], [0.094, 0.643, 0.706], [0.886, 0.984, 1]],
    speed: 0.4,
    complexity: 3,
    scale: 1,
    distortion: 0.3,
    softness: 0.5,
  }],
  grain: 0.06,
};

export const inkSmoke: GradientConfig = {
  layers: [{
    type: "inkSmoke",
    colors: LIGHT_GRADIENT_PALETTES.inkSmoke,
    speed: 0.4,
    complexity: 3,
    scale: 1,
    distortion: 0.4,
    softness: 0,
  }],
  grain: 0.05,
  vignette: 0.2,
};

// Milk in black water, with no hue at all.
export const boneSmoke: GradientConfig = {
  layers: [{
    type: "inkSmoke",
    colors: [[0.028, 0.027, 0.027], [0.11, 0.105, 0.1], [0.36, 0.34, 0.32], [0.74, 0.7, 0.65], [1, 0.97, 0.92]],
    speed: 0.4,
    complexity: 3,
    scale: 1,
    distortion: 0.4,
    softness: 0,
  }],
  grain: 0.05,
  vignette: 0.2,
};

export const roseSmoke: GradientConfig = {
  layers: [{
    type: "inkSmoke",
    colors: [[0.039, 0.02, 0.031], [0.165, 0.063, 0.133], [0.549, 0.184, 0.369], [0.941, 0.541, 0.478], [1, 0.941, 0.902]],
    speed: 0.4,
    complexity: 3,
    scale: 1,
    distortion: 0.4,
    softness: 0,
  }],
  grain: 0.05,
  vignette: 0.2,
};

export const plasmaOrb: GradientConfig = {
  layers: [{
    type: "plasmaOrb",
    colors: LIGHT_GRADIENT_PALETTES.plasmaOrb,
    speed: 0.52,
    complexity: 3,
    scale: 1,
    distortion: 0.3,
    softness: 0.5,
  }],
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1,
  grain: 0,
  realBloomEnabled: false,
};

// An alabaster lamp, lit from inside.
export const amberOrb: GradientConfig = {
  layers: [{
    type: "plasmaOrb",
    colors: [[0.05, 0.028, 0.022], [0.36, 0.09, 0.05], [0.95, 0.5, 0.14], [1, 0.86, 0.6]],
    speed: 0.52,
    complexity: 1,
    scale: 1,
    distortion: 0.12,
    softness: 0.85,
  }],
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1,
  grain: 0,
  realBloomEnabled: false,
};

export const limeOrb: GradientConfig = {
  layers: [{
    type: "plasmaOrb",
    colors: [[0.016, 0.071, 0.059], [0.059, 0.71, 0.627], [0.776, 0.957, 0.196], [0.957, 1, 0.816]],
    speed: 0.55,
    complexity: 5,
    scale: 0.91,
    distortion: 0.55,
    softness: 0.32,
  }],
};

export const flow: GradientConfig = {
  layers: [{
    type: "flow",
    colors: LIGHT_GRADIENT_PALETTES.flow,
    speed: 0.6,
    complexity: 3,
    scale: 1,
    distortion: 0.4,
    softness: 0.5,
  }],
  grain: 0.04,
  vignette: 0.2,
};

// Teal silk, its folds catching a pale green light from above.
export const flow2: GradientConfig = {
  layers: [{
    type: "flow2",
    colors: LIGHT_GRADIENT_PALETTES.flow2,
    speed: 0.36,
    complexity: 3,
    scale: 1,
    distortion: 0.4,
    softness: 0.5,
  }],
  grain: 0.04,
};

export const blueFlow2: GradientConfig = {
  layers: [{
    type: "flow2",
    colors: LIGHT_GRADIENT_PALETTES.flow,
    speed: 0.36,
    complexity: 3,
    scale: 1,
    distortion: 0.4,
    softness: 0.5,
  }],
  grain: 0.04,
};

// At speed 1 it breathes about six times a minute.
export const pulse: GradientConfig = {
  layers: [{
    type: "pulse",
    colors: LIGHT_GRADIENT_PALETTES.pulse,
    speed: 1,
    complexity: 3,
    scale: 1,
    distortion: 0.4,
    softness: 0.5,
  }],
  grain: 0.04,
};

// Its stops are shadow, then the film colours, then the pearl highlight.
export const iridescentFoil: GradientConfig = {
  layers: [{
    type: "iridescentFoil",
    colors: LIGHT_GRADIENT_PALETTES.iridescentFoil,
    speed: 0.4,
    complexity: 3,
    scale: 1,
    distortion: 0.3,
    softness: 0,
  }],
  grain: 0.04,
  vignette: 0.2,
};

export const midnightFoil: GradientConfig = {
  layers: [{
    type: "iridescentFoil",
    colors: [[0.02, 0.043, 0.11], [0.498, 0.69, 1], [1, 0.886, 0.612], [0.498, 0.902, 0.949], [0.918, 0.957, 1]],
    speed: 0.4,
    complexity: 3,
    scale: 1,
    distortion: 0.3,
    softness: 0,
  }],
  grain: 0.04,
  vignette: 0.2,
};

// Film grain catches the moving flare.
export const lightLeak: GradientConfig = {
  layers: [{
    type: "lightLeak",
    colors: LIGHT_GRADIENT_PALETTES.lightLeak,
    speed: 0.28,
    complexity: 3,
    scale: 1,
    distortion: 0.3,
    softness: 0.5,
  }],
  grain: 0.6,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1,
  realBloomEnabled: false,
};

export const violetLeak: GradientConfig = {
  layers: [{
    type: "lightLeak",
    colors: [[0.035, 0.014, 0.07], [0.165, 0.043, 0.29], [0.753, 0.165, 0.549], [1, 0.478, 0.416], [1, 0.89, 0.816]],
    speed: 0.26,
    complexity: 5,
    scale: 1,
    distortion: 0.52,
    softness: 0.26,
  }],
  grain: 0.6,
  toneMapMode: 2,
};
