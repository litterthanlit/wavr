import type { GradientEngine } from "@wavr/core";
import type { GradientState } from "./store";
import { getEditorPerformanceSettings, type EditorPerformanceSettings } from "./performance-settings";
import { sampleTimeline, normalizeTimelineTime } from "./timeline";

/**
 * Applies a performance mode's engine settings: pixel ratio, frame cap and how
 * sharp the layers are drawn (a fixed render scale, or one the engine adapts to
 * the frame rate). Only the live view uses them: captures and exports render at
 * full resolution whatever these are.
 */
export function applyEnginePerformanceSettings(
  engine: Pick<GradientEngine, "setMaxPixelRatio" | "setMaxFrameRate" | "setRenderScale" | "setAdaptiveRenderScale">,
  settings: EditorPerformanceSettings,
) {
  engine.setMaxPixelRatio(settings.maxPixelRatio);
  engine.setMaxFrameRate(settings.maxFrameRate);
  const { renderScale } = settings;
  if (renderScale.mode === "adaptive") {
    engine.setAdaptiveRenderScale({ minScale: renderScale.minScale, targetFps: renderScale.targetFps });
  } else {
    engine.setRenderScale(renderScale.scale);
  }
}

/** Drops effects the current performance mode turns off. */
export function withPerformanceMode(state: GradientState): GradientState {
  const settings = getEditorPerformanceSettings(state.performanceMode);
  if (settings.realBloom === "off" && state.realBloomEnabled) {
    return { ...state, realBloomEnabled: false };
  }
  return state;
}

/**
 * `state` with its timeline keyframes applied at `timelineTime` seconds.
 * Unchanged when the timeline is off or has no keyframes.
 */
export function applyTimeline(state: GradientState, timelineTime: number): GradientState {
  if (!state.timelineEnabled || state.keyframes.length === 0) return state;
  const time = normalizeTimelineTime(timelineTime, state.timelineDuration, state.timelinePlaybackMode);
  const { globals, layers } = sampleTimeline(state.keyframes, time, state.activeLayerIndex);
  return {
    ...state,
    ...globals,
    ...layers[state.activeLayerIndex],
    layers: layers.length ? state.layers.map((layer, index) =>
      layers[index] ? { ...layer, ...layers[index] } : layer
    ) : state.layers,
  };
}

export type Preview = { playing: boolean; reduced: boolean; spatial?: boolean };

const CURSOR_INTERVAL_MS = 1000 / 15;

/**
 * One clock per canvas. Raw time preserves the return leg of a bounce.
 * Only the normalized cursor is published to the editor, at most 15 Hz.
 * Restarting the loop after a hidden tab must not advance the clock.
 */
export function createFrameSource(read: () => GradientState) {
  let previousMs: number | undefined;
  let cursor = read().timelinePosition;
  let elapsed = cursor;
  let lastPublish = -Infinity;
  let baseInput: GradientState | undefined;
  let baseFrame: GradientState | undefined;

  // Fork the raw clock (including the return leg of Bounce). No preview
  // samples reach the store, URL subscriber or undo stack.
  let preview: { state: GradientState; time: number; frame?: GradientState } | undefined;

  function setPreview(mode: Preview | null) {
    previousMs = undefined;
    if (!mode) {
      preview = undefined;
      baseInput = undefined;
      return;
    }
    const state = read();
    const start = state.timelinePosition === cursor ? elapsed : state.timelinePosition;
    preview = {
      time: preview?.time ?? start,
      state: {
        ...state,
        playing: mode.playing,
        rippleEnabled: mode.playing && !mode.reduced,
        rippleIntensity: Math.max(0.85, state.rippleIntensity),
        parallaxEnabled: state.parallaxEnabled && !mode.reduced,
        mouseReact: mode.reduced ? 0 : state.mouseReact,
      },
    };
  }

  function sample(nowMs: number): GradientState {
    const delta = previousMs === undefined ? 0 : (nowMs - previousMs) / 1000;
    previousMs = nowMs;

    if (preview) {
      if (preview.state.playing) preview.time += delta;
      if (!preview.frame || preview.state.playing) {
        preview.frame = withPerformanceMode(applyTimeline(preview.state, preview.time));
      }
      return preview.frame;
    }

    const state = read();
    if (!state.playing || !state.timelineEnabled || !state.keyframes.length) {
      elapsed = cursor = state.timelinePosition;
      // The engine sleeps when a paused frame retains its identity. Battery
      // mode can otherwise create a new bloom override on every idle tick.
      if (state !== baseInput || !baseFrame) {
        baseInput = state;
        baseFrame = withPerformanceMode(applyTimeline(state, cursor));
      }
      return baseFrame;
    }

    baseInput = undefined;
    baseFrame = undefined;
    if (state.timelinePosition !== cursor) {
      elapsed = cursor = state.timelinePosition;
    }
    elapsed += delta;
    if (nowMs - lastPublish >= CURSOR_INTERVAL_MS) {
      cursor = normalizeTimelineTime(elapsed, state.timelineDuration, state.timelinePlaybackMode);
      state.setTimelinePosition(cursor);
      lastPublish = nowMs;
    }
    return withPerformanceMode(applyTimeline(state, elapsed));
  }

  return { sample, setPreview, resetClock() { previousMs = undefined; } };
}
