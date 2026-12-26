import { LIGHT_FIELD_PALETTES, LIGHT_GRADIENT_PALETTES } from "../layers";
import { GradientConfig } from "../types";

// Light fields roll their own highlights towards white, so they bypass
// the global tone map. Display P3 keeps the saturated colours on wide-gamut
// screens. Reserve more HDR headroom for small, concentrated highlights.

// A tall opening in a slate wall: pale at its edges, through magenta and
// violet to a cornflower core.
export const aperture: GradientConfig = {
  layers: [{
    type: "aperture",
    colors: LIGHT_FIELD_PALETTES.aperture,
    speed: 0.3,
    complexity: 2,
    scale: 1.15,
    distortion: 0.26,
    softness: 0.9,
  }],
  grain: 0.03,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1.5,
  realBloomEnabled: true,
};

// A cobalt core paling to sky at its edges, in a slate room.
export const cobaltAperture: GradientConfig = {
  layers: [{
    type: "aperture",
    colors: [[0.15, 0.15, 0.2], [0.03, 0.36, 0.92], [0.16, 0.56, 0.98], [0.62, 0.84, 0.97]],
    speed: 0.3,
    complexity: 3,
    scale: 0.95,
    distortion: 0.24,
    softness: 0.95,
  }],
  grain: 0.03,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1.5,
  realBloomEnabled: true,
};

// A wide opening of ember light in a dark room, haze carrying it onto the wall.
export const duskAperture: GradientConfig = {
  layers: [{
    type: "aperture",
    colors: [[0.1, 0.06, 0.12], [0.92, 0.3, 0.2], [1, 0.55, 0.33], [1, 0.86, 0.66]],
    speed: 0.3,
    complexity: 5,
    scale: 0.9,
    distortion: 0.35,
    softness: 0.8,
  }],
  grain: 0.04,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1.5,
  realBloomEnabled: true,
};

// A square of morning sky in a sunlit plaster wall.
export const daylight: GradientConfig = {
  layers: [{
    type: "aperture",
    colors: [[0.56, 0.5, 0.43], [0.36, 0.6, 0.88], [0.6, 0.8, 0.96], [0.86, 0.95, 1]],
    speed: 0.3,
    complexity: 4,
    scale: 1.15,
    distortion: 0.12,
    softness: 1,
  }],
  grain: 0.03,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1,
  realBloomEnabled: true,
};

// Fog with no edge to rest on: an even coral light that turns, over minutes,
// between rose, ember and mauve.
export const ganzfeld: GradientConfig = {
  layers: [{
    type: "cove",
    colors: [[0.58, 0.2, 0.28], [0.76, 0.27, 0.22], [0.54, 0.22, 0.48], [0.72, 0.36, 0.26], [0.5, 0.36, 0.44]],
    speed: 0.35,
    complexity: 2,
    scale: 1.75,
    distortion: 1,
    softness: 1,
  }],
  grain: 0.03,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1,
};

// Light pouring in from every edge of the frame round a navy core: pools of
// cobalt, violet and periwinkle drifting under a pale rose rim. No grain and
// no bloom: the smoothness is the look.
export const cove: GradientConfig = {
  layers: [{
    type: "cove",
    colors: LIGHT_FIELD_PALETTES.cove,
    speed: 0.5,
    complexity: 3,
    scale: 1,
    distortion: 0.5,
    softness: 0.5,
  }],
  grain: 0,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1.5,
  realBloomEnabled: false,
};

// The cove at dusk: ember, amber and rose light round a dark core.
export const emberCove: GradientConfig = {
  layers: [{
    type: "cove",
    colors: [[0.06, 0.02, 0.03], [0.95, 0.25, 0.12], [1, 0.5, 0.15], [0.85, 0.15, 0.35], [1, 0.92, 0.8]],
    speed: 0.4,
    complexity: 4,
    scale: 1,
    distortion: 0.6,
    softness: 0.6,
  }],
  grain: 0,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1.5,
  realBloomEnabled: false,
};

// Copper folds slide past one another above a rippling reflection.
export const chamber: GradientConfig = {
  layers: [{
    type: "chamber",
    colors: LIGHT_FIELD_PALETTES.chamber,
    speed: 0.3,
    complexity: 5,
    scale: 1,
    distortion: 0.3,
    softness: 0.5,
  }],
  grain: 0,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1.5,
  realBloomEnabled: false,
};

// Cold shafts of light trace the folds in blue.
export const skyChamber: GradientConfig = {
  layers: [{
    type: "chamber",
    colors: [[0.015, 0.026, 0.076], [0.047, 0.082, 0.211], [0.089, 0.204, 0.566], [0.206, 0.443, 0.925], [0.434, 0.771, 0.977], [0.898, 0.98, 1]],
    speed: 0.26,
    complexity: 8,
    scale: 1.1,
    distortion: 0.5,
    softness: 0.7,
  }],
  grain: 0,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1,
  realBloomEnabled: false,
};

// Four pressure waves travel through the clouds with each slow breath.
export const resonance: GradientConfig = {
  layers: [{
    type: "resonance",
    colors: LIGHT_GRADIENT_PALETTES.resonance,
    speed: 0.5,
    complexity: 5,
    scale: 1,
    distortion: 0.55,
    softness: 0.5,
  }],
  grain: 0,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1,
  realBloomEnabled: false,
};

// The same clouds with the sun low behind them.
export const duskResonance: GradientConfig = {
  layers: [{
    type: "resonance",
    colors: [[0.02, 0.022, 0.045], [0.09, 0.11, 0.19], [0.32, 0.32, 0.42], [0.8, 0.55, 0.44], [1, 0.89, 0.72]],
    speed: 0.5,
    complexity: 5,
    scale: 1,
    distortion: 0.55,
    softness: 0.5,
  }],
  grain: 0,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1,
  realBloomEnabled: false,
};

// A loop of rose light in a dark, hazy room; its ends burn white.
export const halo: GradientConfig = {
  layers: [{
    type: "halo",
    colors: LIGHT_GRADIENT_PALETTES.halo,
    speed: 0.4,
    complexity: 3,
    scale: 1,
    distortion: 0.3,
    softness: 0.5,
  }],
  grain: 0.08,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 2,
  realBloomEnabled: true,
};

export const iceHalo: GradientConfig = {
  layers: [{
    type: "halo",
    colors: [[0.01, 0.01, 0.03], [0.07, 0.06, 0.25], [0.25, 0.2, 0.75], [0.55, 0.5, 1], [0.92, 0.93, 1]],
    speed: 0.4,
    complexity: 1,
    scale: 1,
    distortion: 0.15,
    softness: 1,
  }],
  grain: 0.05,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 2,
  realBloomEnabled: true,
};

// Blue light pouring out in fine streamers round a dark eye, like a long
// exposure through ribbed glass.
export const corona: GradientConfig = {
  layers: [{
    type: "corona",
    colors: LIGHT_GRADIENT_PALETTES.corona,
    speed: 0.4,
    complexity: 6,
    scale: 1,
    distortion: 0.3,
    softness: 0.3,
  }],
  grain: 0.08,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1.5,
  realBloomEnabled: true,
};

// The streamers in the light of an old filament bulb.
export const tungstenCorona: GradientConfig = {
  layers: [{
    type: "corona",
    colors: [[0.012, 0.008, 0.006], [0.11, 0.05, 0.024], [0.45, 0.23, 0.08], [0.9, 0.62, 0.3], [1, 0.95, 0.86]],
    speed: 0.4,
    complexity: 6,
    scale: 1,
    distortion: 0.3,
    softness: 0.3,
  }],
  grain: 0.08,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1.5,
  realBloomEnabled: true,
};

// Pale streamers hanging as curtains either side of the dark.
export const iceVeil: GradientConfig = {
  layers: [{
    type: "corona",
    colors: [[0.006, 0.008, 0.016], [0.035, 0.07, 0.16], [0.18, 0.34, 0.62], [0.5, 0.68, 0.9], [0.82, 0.9, 0.98], [0.98, 0.99, 1]],
    speed: 0.4,
    complexity: 6,
    scale: 1,
    distortion: 0.5,
    softness: 0.55,
    fill: 0.65,
    focus: 0.83,
  }],
  grain: 0.08,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1.5,
  realBloomEnabled: true,
};

// Magenta, coral and lavender light moving through curved glass.
export const lightWall: GradientConfig = {
  layers: [{
    type: "lightWall",
    colors: LIGHT_FIELD_PALETTES.lightWall,
    speed: 0.2,
    complexity: 5,
    scale: 1,
    distortion: 0.4,
    softness: 0.6,
  }],
  grain: 0.04,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1,
  realBloomEnabled: false,
};

export const lagoonWall: GradientConfig = {
  layers: [{
    type: "lightWall",
    colors: [[0.05, 0.12, 0.35], [0.1, 0.45, 0.95], [0.2, 0.85, 0.9], [0.55, 0.4, 1]],
    speed: 0.17,
    complexity: 4,
    scale: 0.83,
    distortion: 0.5,
    softness: 0.8,
  }],
  grain: 0.04,
  toneMapMode: 0,
  colorProfile: "display-p3",
  hdrHeadroom: 1,
  realBloomEnabled: true,
};
