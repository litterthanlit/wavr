export interface Keyframe {
  time: number; // seconds
  // Older projects also stored the selected layer's values in params.
  params: KeyframeParams;
  layers?: Record<number, LayerKeys>;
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

export const LAYER_KEYS = ["speed", "complexity", "scale", "distortion"] as const;
export const GLOBAL_KEYS = ["brightness", "saturation", "hueShift", "noiseIntensity", "vignette"] as const;
type LayerKey = typeof LAYER_KEYS[number];
type GlobalKey = typeof GLOBAL_KEYS[number];
type LayerKeys = Pick<KeyframeParams, LayerKey>;

export function bindLegacyFrame(frame: Keyframe, index: number): Keyframe {
  if (frame.layers || !LAYER_KEYS.some(key => frame.params[key] !== undefined)) return frame;
  const { speed, complexity, scale, distortion, ...params } = frame.params;
  return { time: frame.time, params, layers: { [index]: { speed, complexity, scale, distortion } } };
}

/** The layer stack is positional. Move its keys in the same history entry. */
export function remapFrames(frames: Keyframe[], order: number[]): Keyframe[] {
  return frames.flatMap(frame => {
    if (!frame.layers) return [frame];
    const layers: Record<number, LayerKeys> = {};
    order.forEach((previous, index) => {
      const keys = frame.layers?.[previous];
      if (keys) layers[index] = keys;
    });
    if (!Object.keys(layers).length && !Object.keys(frame.params).length) return [];
    return [{ ...frame, layers }];
  });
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

type Point = { time: number; value: number };
type Track = { points: Point[] } & (
  | { key: GlobalKey; layer?: undefined }
  | { key: LayerKey; layer: number }
);

// A marker may contain several targets. Compile independent property tracks
// once so unrelated markers never interrupt an interpolation segment.
const cache = new WeakMap<readonly Keyframe[], { legacyIndex: number; tracks: Track[] }>();

export function timelineTracks(frames: readonly Keyframe[], legacyIndex: number): Track[] {
  const cached = cache.get(frames);
  if (cached?.legacyIndex === legacyIndex) return cached.tracks;
  const tracks: Track[] = [];
  const sorted = frames.map(frame => bindLegacyFrame(frame, legacyIndex)).sort((a, b) => a.time - b.time);
  const indices = new Set<number>();
  for (const frame of sorted) {
    for (const index in frame.layers) indices.add(Number(index));
  }
  for (const layer of indices) {
    for (const key of LAYER_KEYS) {
      const points: Point[] = [];
      for (const frame of sorted) {
        const value = frame.layers?.[layer]?.[key];
        if (value !== undefined) points.push({ time: frame.time, value });
      }
      if (points.length) tracks.push({ layer, key, points });
    }
  }
  for (const key of GLOBAL_KEYS) {
    const points: Point[] = [];
    for (const { time, params } of sorted) {
      const value = params[key];
      if (value !== undefined) points.push({ time, value });
    }
    if (points.length) tracks.push({ key, points });
  }
  cache.set(frames, { legacyIndex, tracks });
  return tracks;
}

function sample(points: Point[], time: number) {
  let left = 0;
  let right = points.length - 1;
  if (time <= points[left].time) return points[left].value;
  if (time >= points[right].time) return points[right].value;

  while (right - left > 1) {
    const mid = Math.floor((left + right) / 2);
    if (points[mid].time <= time) left = mid;
    else right = mid;
  }
  const a = points[left];
  const b = points[right];
  const t = (time - a.time) / (b.time - a.time);
  const eased = t * t * (3 - 2 * t);
  return a.value + (b.value - a.value) * eased;
}

export function sampleTimeline(frames: readonly Keyframe[], time: number, legacyIndex = 0) {
  const globals: Pick<KeyframeParams, GlobalKey> = {};
  const layers: LayerKeys[] = [];
  for (const track of timelineTracks(frames, legacyIndex)) {
    const value = sample(track.points, time);
    if (track.layer === undefined) globals[track.key] = value;
    else (layers[track.layer] ??= {})[track.key] = value;
  }
  return { globals, layers };
}
