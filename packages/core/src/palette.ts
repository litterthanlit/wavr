// Palette lookup table: `getGradientColor(t)` baked on the CPU into a 1D
// texture, one per layer. The shader used to evaluate the palette per pixel:
// up to 7 taps (softness), each interpolating two stops through
// sRGB -> linear -> Oklab and back, i.e. dozens of pow/cbrt per call. A palette
// only changes when the user edits colours, so it is evaluated once instead and
// the shader does a single texture fetch (`getGradientColor` in common.glsl).
//
// The curve through the stops is not a smoothstep from stop to stop: that
// brings the colour to rest at every stop and leaves each one a flat band.

type Rgb = readonly [number, number, number];

/**
 * Texels in the table: linear filtering between them must stay within one
 * 8-bit level of the exact function. Saturated stops in Oklab clip at the sRGB
 * gamut edge, which leaves kinks in the curve: the worst case measured (a
 * rainbow, 8 stops) is 11/255 at 128 texels, 5.4/255 at 256 and 0.46/255 at
 * 512. At 512 the table is 4 KB of half-float per layer and a bake is 512 x 7
 * colour evaluations, a fraction of a millisecond.
 * Must match PALETTE_TEXELS in common.glsl.
 */
export const PALETTE_SIZE = 512;

/** Stops a layer's `u_colors[]` holds. */
export const MAX_PALETTE_COLORS = 8;

/** Below this blend, getGradientColor is the single, unblended lookup. */
const BLEND_THRESHOLD = 0.01;

/** A tap of the blur: offset in units of `spread` and weight (the weights sum to 1). */
const TAPS: readonly (readonly [number, number])[] = [
  [0, 0.4],
  [-1, 0.15],
  [1, 0.15],
  [-2, 0.1],
  [2, 0.1],
  [-0.5, 0.05],
  [0.5, 0.05],
];

/** How far the colours melt into each other, from the layer's softness. */
export function effectiveBlend(softness: number): number {
  return softness * 0.85;
}

/**
 * The part of t beyond [0, 1] that the blend still reaches. With blur taps
 * `spread` apart, t = 1.1 averages colours from t = 0.95 and up, so the
 * function keeps changing until every tap is clamped, 2 * spread out.
 */
export function paletteReach(blend: number): number {
  return blend < BLEND_THRESHOLD ? 0 : blend * 0.15 * 2;
}

/**
 * Maps t to a coordinate along the table, `t * scale + bias`: the table covers
 * t in [-reach, 1 + reach]; outside it the palette is constant.
 */
export function paletteDomain(blend: number): { scale: number; bias: number } {
  const reach = paletteReach(blend);
  const span = 1 + 2 * reach;
  return { scale: 1 / span, bias: reach / span };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function srgbToLinear(c: number): number {
  return c >= 0.04045 ? Math.pow((c + 0.055) / 1.055, 2.4) : c / 12.92;
}

function linearToSrgb(c: number): number {
  return c >= 0.0031308 ? 1.055 * Math.pow(c, 1 / 2.4) - 0.055 : c * 12.92;
}

// Display P3 shares sRGB's transfer curve (srgbToLinear / linearToSrgb serve
// both); the two differ in their primaries, by these matrices between their
// linear values (D65 white in both, CSS Color 4). Oklab is defined on linear
// sRGB, so a P3 stop goes through P3_TO_SRGB on the way in and SRGB_TO_P3 on
// the way out; linear sRGB outside 0..1 is just a colour sRGB can't show.
const P3_TO_SRGB = [
  [1.2249401, -0.2249404, 0],
  [-0.0420569, 1.0420571, 0],
  [-0.0196376, -0.0786361, 1.0982735],
] as const;
const SRGB_TO_P3 = [
  [0.8224621, 0.177538, 0],
  [0.0331941, 0.9668058, 0],
  [0.0170827, 0.0723974, 0.9105199],
] as const;

function applyMatrix(m: typeof P3_TO_SRGB | typeof SRGB_TO_P3, r: number, g: number, b: number): [number, number, number] {
  return [
    m[0][0] * r + m[0][1] * g + m[0][2] * b,
    m[1][0] * r + m[1][1] * g + m[1][2] * b,
    m[2][0] * r + m[2][1] * g + m[2][2] * b,
  ];
}

/**
 * A Display P3 colour as the nearest sRGB one (channels clipped, as browsers
 * show P3 on an sRGB screen): for a fallback where P3 can't be shown.
 */
export function displayP3ToSrgb(color: Rgb): [number, number, number] {
  const lin = applyMatrix(P3_TO_SRGB, srgbToLinear(color[0]), srgbToLinear(color[1]), srgbToLinear(color[2]));
  return [
    linearToSrgb(Math.min(Math.max(lin[0], 0), 1)),
    linearToSrgb(Math.min(Math.max(lin[1], 0), 1)),
    linearToSrgb(Math.min(Math.max(lin[2], 0), 1)),
  ];
}

/** A stop's linear sRGB, from sRGB or (displayP3) Display P3 values. */
function stopToLinearSrgb(c: Rgb, displayP3: boolean): [number, number, number] {
  const r = srgbToLinear(c[0]);
  const g = srgbToLinear(c[1]);
  const b = srgbToLinear(c[2]);
  return displayP3 ? applyMatrix(P3_TO_SRGB, r, g, b) : [r, g, b];
}

function linearToOklab(r: number, g: number, b: number): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinear(L: number, a: number, b: number): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/**
 * The palette before the blend: stop j of n at t = j / (n - 1), joined by cubic
 * Hermite segments in the space the stops mix in. Inner stops take Catmull-Rom
 * tangents, as the light fields' lightStops does, so the colour keeps moving
 * through them; a channel that repeats, peaks or dips at a stop takes none, so
 * repeated stops hold their colour (stops have no positions, so repeating one
 * is how a colour is held longer). Flat at both ends, where pingPong() folds.
 */
export function stopCurve(stops: readonly Rgb[], oklab: boolean, displayP3 = false): (t: number, out: number[]) => void {
  const points = oklab ? stops.map((c): Rgb => linearToOklab(...stopToLinearSrgb(c, displayP3))) : stops;
  const last = points.length - 1;
  const tangents = points.map((point, j): Rgb => {
    if (j === 0 || j === last) return [0, 0, 0];
    const tangent = (c: number) => {
      const d0 = point[c] - points[j - 1][c];
      const d1 = points[j + 1][c] - point[c];
      return d0 * d1 > 0 ? 0.5 * (d0 + d1) : 0;
    };
    return [tangent(0), tangent(1), tangent(2)];
  });

  return (t, out) => {
    const scaled = clamp01(t) * last;
    const index = Math.floor(scaled);
    const next = Math.min(index + 1, last);
    const f = scaled - index;
    const step = f * f * (3 - 2 * f);
    const leave = f * (1 - f) * (1 - f);
    const arrive = f * f * (f - 1);
    const a = points[index];
    const b = points[next];
    const ta = tangents[index];
    const tb = tangents[next];
    for (let c = 0; c < 3; c++) out[c] = a[c] + (b[c] - a[c]) * step + ta[c] * leave + tb[c] * arrive;

    if (!oklab) {
      for (let c = 0; c < 3; c++) out[c] = Math.max(out[c], 0);
      return;
    }
    const srgb = oklabToLinear(out[0], out[1], out[2]);
    const lin = displayP3 ? applyMatrix(SRGB_TO_P3, srgb[0], srgb[1], srgb[2]) : srgb;
    out[0] = linearToSrgb(Math.max(lin[0], 0));
    out[1] = linearToSrgb(Math.max(lin[1], 0));
    out[2] = linearToSrgb(Math.max(lin[2], 0));
  };
}

/**
 * Bakes a layer's palette: RGBA float texels (alpha 1), texel i at
 * t = -reach + (1 + 2 * reach) * i / (PALETTE_SIZE - 1), each the colour
 * getGradientColor(t) used to compute. `blend` is effectiveBlend(); `oklab`
 * interpolates the stops in Oklab instead of directly. Writes into `out` when
 * given (PALETTE_SIZE * 4 floats), so a caller can reuse one buffer.
 * `displayP3`: the stops are Display P3 values, and so is the table.
 */
export function bakePalette(
  colors: readonly Rgb[],
  oklab: boolean,
  blend: number,
  out: Float32Array = new Float32Array(PALETTE_SIZE * 4),
  displayP3 = false,
): Float32Array {
  const stops = colors.length === 0 ? [[0, 0, 0] as Rgb] : colors.slice(0, MAX_PALETTE_COLORS);
  const sample = stopCurve(stops, oklab, displayP3);

  const reach = paletteReach(blend);
  const span = 1 + 2 * reach;
  const spread = blend * 0.15;
  const blended = blend >= BLEND_THRESHOLD;

  const tap: number[] = [0, 0, 0];
  for (let i = 0; i < PALETTE_SIZE; i++) {
    const t = -reach + (span * i) / (PALETTE_SIZE - 1);
    let r = 0;
    let g = 0;
    let b = 0;
    if (blended) {
      for (const [offset, weight] of TAPS) {
        sample(t + offset * spread, tap);
        r += tap[0] * weight;
        g += tap[1] * weight;
        b += tap[2] * weight;
      }
    } else {
      sample(t, tap);
      [r, g, b] = tap;
    }
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = 1;
  }
  return out;
}

/**
 * What a baked palette was made from, kept to tell whether a layer's palette
 * changed since. Compared field by field and updated in place, so checking
 * every frame allocates nothing.
 */
export interface PaletteKey {
  /** Stop colours, r g b per stop. */
  colors: number[];
  count: number;
  oklab: boolean;
  blend: number;
  displayP3: boolean;
}

export function createPaletteKey(): PaletteKey {
  return { colors: [], count: -1, oklab: false, blend: 0, displayP3: false };
}

/** Whether `key` describes exactly this palette. */
export function paletteKeyMatches(
  key: PaletteKey,
  colors: readonly Rgb[],
  oklab: boolean,
  blend: number,
  displayP3 = false,
): boolean {
  const count = Math.min(colors.length, MAX_PALETTE_COLORS);
  if (key.count !== count || key.oklab !== oklab || key.blend !== blend || key.displayP3 !== displayP3) return false;
  for (let i = 0; i < count; i++) {
    const c = colors[i];
    const k = i * 3;
    if (key.colors[k] !== c[0] || key.colors[k + 1] !== c[1] || key.colors[k + 2] !== c[2]) return false;
  }
  return true;
}

/** Makes `key` describe this palette. */
export function setPaletteKey(key: PaletteKey, colors: readonly Rgb[], oklab: boolean, blend: number, displayP3 = false) {
  const count = Math.min(colors.length, MAX_PALETTE_COLORS);
  key.count = count;
  key.oklab = oklab;
  key.blend = blend;
  key.displayP3 = displayP3;
  for (let i = 0; i < count; i++) {
    const c = colors[i];
    key.colors[i * 3] = c[0];
    key.colors[i * 3 + 1] = c[1];
    key.colors[i * 3 + 2] = c[2];
  }
}

/**
 * `color` with its hue turned by `degrees` in OkLCh, its lightness and chroma
 * kept. Where the turned colour falls outside the gamut (sRGB, or Display P3
 * with `displayP3`), it gives up only the chroma it must, so its hue and
 * lightness still hold.
 */
export function rotateHue(color: Rgb, degrees: number, displayP3 = false): [number, number, number] {
  const [L, a, b] = linearToOklab(...stopToLinearSrgb(color, displayP3));
  const turn = (degrees * Math.PI) / 180;
  const ta = a * Math.cos(turn) - b * Math.sin(turn);
  const tb = a * Math.sin(turn) + b * Math.cos(turn);
  const linearAt = (chroma: number) => {
    const lin = oklabToLinear(L, ta * chroma, tb * chroma);
    return displayP3 ? applyMatrix(SRGB_TO_P3, ...lin) : lin;
  };
  const inGamut = (c: readonly number[]) => c.every((v) => v >= -1e-7 && v <= 1 + 1e-7);
  let chroma = 1;
  if (!inGamut(linearAt(1))) {
    let lo = 0;
    for (let step = 0.5; step > 1e-6; step /= 2) if (inGamut(linearAt(lo + step))) lo += step;
    chroma = lo;
  }
  const lin = linearAt(chroma);
  return [linearToSrgb(clamp01(lin[0])), linearToSrgb(clamp01(lin[1])), linearToSrgb(clamp01(lin[2]))];
}

/**
 * Whether `after`, a turn of `before`, still looks like light: a dark or
 * middling yellow-green reads as olive mud, and a stop that lost half its
 * chroma to the gamut reads as grey.
 */
function staysLuminous(before: Rgb, after: Rgb, displayP3: boolean): boolean {
  const [, a0, b0] = linearToOklab(...stopToLinearSrgb(before, displayP3));
  const [L, a, b] = linearToOklab(...stopToLinearSrgb(after, displayP3));
  const chroma = Math.hypot(a, b);
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  const olive = chroma > 0.025 && L < 0.72 && hue > 85 && hue < 135;
  const original = Math.hypot(a0, b0);
  return !olive && !(original > 0.05 && chroma < original / 2);
}

/**
 * `colors` turned together by one random angle, so every stop keeps its part.
 * Null when the angle turns a stop to mud: draw again.
 */
export function randomPalette(colors: readonly Rgb[], random: () => number, displayP3 = false): [number, number, number][] | null {
  const degrees = 30 + random() * 300;
  const turned = colors.map((color) => rotateHue(color, degrees, displayP3));
  return turned.every((color, i) => staysLuminous(colors[i], color, displayP3)) ? turned : null;
}
