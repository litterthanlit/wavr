export interface Keyframe {
  time: number; // seconds
  params: KeyframeParams;
}

export interface KeyframeParams {
  speed?: number;
  complexity?: number;
  scale?: number;
  distortion?: number;
  brightness?: number;
  saturation?: number;
  hueShift?: number;
  noiseIntensity?: number;
  vignette?: number;
}

export type PlaybackMode = "loop" | "bounce" | "once";

export const KEYFRAMEABLE_PARAMS: (keyof KeyframeParams)[] = [
  "speed", "complexity", "scale", "distortion",
  "brightness", "saturation", "hueShift",
  "noiseIntensity", "vignette",
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function normalizeTimelineTime(
  time: number,
  duration: number,
  mode: PlaybackMode
): number {
  const safeDuration = Math.max(1, duration);
  const safeTime = Math.max(0, time);

  if (mode === "loop") {
    return safeTime % safeDuration;
  }

  if (mode === "bounce") {
    const cycle = safeTime % (safeDuration * 2);
    return cycle > safeDuration ? safeDuration * 2 - cycle : cycle;
  }

  return Math.min(safeTime, safeDuration);
}

/** Editor actions replace keyframe arrays. Sort each revision once, even for
 * unsorted imports. A weak key lets discarded projects and undo entries go. */
const orderedFrames = new WeakMap<readonly Keyframe[], readonly Keyframe[]>();

function ordered(keyframes: readonly Keyframe[]): readonly Keyframe[] {
  let frames = orderedFrames.get(keyframes);
  if (!frames) {
    frames = [...keyframes].sort((a, b) => a.time - b.time);
    orderedFrames.set(keyframes, frames);
  }
  return frames;
}

export function interpolateKeyframes(
  keyframes: readonly Keyframe[],
  time: number,
  duration: number,
  mode: PlaybackMode
): KeyframeParams | null {
  if (keyframes.length === 0) return null;
  if (keyframes.length === 1) return { ...keyframes[0].params };

  const t = normalizeTimelineTime(time, duration, mode);
  const frames = ordered(keyframes);
  let left = 0;
  let right = frames.length - 1;
  if (t <= frames[left].time) return { ...frames[left].params };
  if (t >= frames[right].time) return { ...frames[right].params };

  // Keep the last frame at or before t, including coincident markers.
  while (right - left > 1) {
    const mid = Math.floor((left + right) / 2);
    if (frames[mid].time <= t) left = mid;
    else right = mid;
  }
  const prev = frames[left];
  const next = frames[right];

  // Interpolate
  const segmentDuration = next.time - prev.time;
  const progress = segmentDuration > 0 ? (t - prev.time) / segmentDuration : 0;
  // Smooth easing
  const eased = progress * progress * (3 - 2 * progress);

  const result: KeyframeParams = {};
  for (const key of KEYFRAMEABLE_PARAMS) {
    const a = prev.params[key];
    const b = next.params[key];
    if (a !== undefined && b !== undefined) {
      result[key] = lerp(a, b, eased);
    } else if (a !== undefined) {
      result[key] = a;
    } else if (b !== undefined) {
      result[key] = b;
    }
  }

  return result;
}
