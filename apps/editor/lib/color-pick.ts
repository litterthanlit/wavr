import type { Rgb } from "./color-stops";

/** Hue 0–360, saturation and value 0–1, of the numbers a scene stores. */
export type Hsv = { h: number; s: number; v: number };

export function toRgb({ h, s, v }: Hsv): Rgb {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255) / 255;
  };
  return [channel(5), channel(3), channel(1)];
}

const hexed = (color: Rgb) => color.map((c) => Math.round(c * 255)).join();

/**
 * `color` as the picker shows it. A grey has no hue and black no saturation
 * either, and rounding shifts both in the dark, so while `last` still names
 * this colour it stands. Otherwise the handles would jump under the hand.
 */
export function toHsv(color: Rgb, last?: Hsv): Hsv {
  if (last && hexed(toRgb(last)) === hexed(color)) return last;
  const [r, g, b] = color;
  const v = Math.max(r, g, b);
  const range = v - Math.min(r, g, b);
  if (range === 0) return { h: last?.h ?? 0, s: 0, v };
  const h = v === r ? (g - b) / range : v === g ? 2 + (b - r) / range : 4 + (r - g) / range;
  return { h: (h * 60 + 360) % 360, s: range / v, v };
}

/** `#rrggbb` as r g b in 0..1. */
export function fromHex(hex: string): Rgb {
  const n = parseInt(hex.replace("#", ""), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((c) => c / 255) as Rgb;
}

/** An sRGB colour in Display P3 coordinates, for a scene that reads its numbers as P3. */
export function srgbToP3(color: Rgb): Rgb {
  const [r, g, b] = color.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return [
    0.8224621 * r + 0.177538 * g,
    0.0331941 * r + 0.9668058 * g,
    0.0170827 * r + 0.0723974 * g + 0.9105199 * b,
  ].map((c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)) as Rgb;
}
