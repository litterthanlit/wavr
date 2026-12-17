import { describe, expect, it, vi } from "vitest";
import { createFrameSource } from "./frame-state";
import { useGradientStore, type GradientState } from "./store";

describe("live frame sampling", () => {
  it("retains paused frame identity until an edit, even with a bloom override", () => {
    let state: GradientState = {
      ...useGradientStore.getState(), playing: false, performanceMode: "battery", realBloomEnabled: true,
    };
    const frames = createFrameSource(() => state);
    const first = frames.sample(0);
    expect(first.realBloomEnabled).toBe(false);
    expect(frames.sample(100)).toBe(first);
    expect(state.realBloomEnabled).toBe(true);
    state = { ...state, grain: 0.6 };
    expect(frames.sample(200).grain).toBe(0.6);
  });

  it("retains bounce direction, skips hidden time and accepts small external seeks", () => {
    const setTimelinePosition = vi.fn((timelinePosition: number) => {
      state = { ...state, timelinePosition };
    });
    let state: GradientState = {
      ...useGradientStore.getState(), playing: true, timelineEnabled: true,
      timelineDuration: 10, timelinePlaybackMode: "bounce", timelinePosition: 9,
      keyframes: [{ time: 0, params: { vignette: 0 } }, { time: 10, params: { vignette: 1 } }],
      setTimelinePosition,
    };
    const frames = createFrameSource(() => state);
    frames.sample(0);
    frames.sample(20);
    expect(setTimelinePosition).toHaveBeenCalledTimes(1);
    frames.sample(2000);
    expect(state.timelinePosition).toBeCloseTo(9);
    frames.resetClock();
    frames.sample(62000);
    expect(state.timelinePosition).toBeCloseTo(9);
    frames.sample(63000);
    expect(state.timelinePosition).toBeCloseTo(8);
    state = { ...state, timelinePosition: 8.01 };
    frames.sample(64000);
    expect(state.timelinePosition).toBeCloseTo(9.01);
  });

  it("forks a paused edit for ten round trips without publishing a cursor", () => {
    const state: GradientState = {
      ...useGradientStore.getState(), playing: false, timelineEnabled: true,
      timelineDuration: 10, timelinePosition: 2,
      keyframes: [{ time: 0, params: { vignette: 0 } }, { time: 10, params: { vignette: 1 } }],
      setTimelinePosition: vi.fn(),
    };
    const source = createFrameSource(() => state);
    const start = source.sample(0);
    for (let i = 0; i < 10; i++) {
      source.setPreview({ playing: true, reduced: false });
      const now = i * 10000;
      const first = source.sample(now);
      expect(first.vignette).toBe(start.vignette);
      expect(first.playing).toBe(true);
      expect(source.sample(now + 3000).vignette).toBeCloseTo(0.5);
      source.setPreview({ playing: false, reduced: false });
      const paused = source.sample(now + 4000);
      expect(paused.vignette).toBeCloseTo(0.5);
      expect(source.sample(now + 7000)).toBe(paused);
      source.setPreview(null);
      expect(source.sample(now + 8000)).toEqual(start);
    }
    expect(state.setTimelinePosition).not.toHaveBeenCalled();
  });

  it("resumes the return leg of Bounce without counting time in Play", () => {
    let state: GradientState = {
      ...useGradientStore.getState(), timelineEnabled: true, playing: true,
      timelineDuration: 10, timelinePlaybackMode: "bounce", timelinePosition: 9,
      keyframes: [{ time: 0, params: { vignette: 0 } }, { time: 10, params: { vignette: 1 } }],
      setTimelinePosition: timelinePosition => { state = { ...state, timelinePosition }; },
    };
    const source = createFrameSource(() => state);
    source.sample(0);
    const start = source.sample(3000);
    source.setPreview({ playing: true, reduced: false });
    expect(source.sample(4000).vignette).toBe(start.vignette);
    expect(source.sample(6000).vignette).toBeLessThan(start.vignette);
    expect(state.timelinePosition).toBe(8);
    source.setPreview(null);
    expect(source.sample(90000).vignette).toBe(start.vignette);
    source.sample(91000);
    expect(state.timelinePosition).toBe(7);
  });

  it("suppresses pointer interaction even after resuming with reduced motion", () => {
    const state = { ...useGradientStore.getState(), mouseReact: 0.6 };
    const source = createFrameSource(() => state);
    source.setPreview({ playing: false, reduced: true });
    expect(source.sample(1).playing).toBe(false);
    source.setPreview({ playing: true, reduced: true });
    expect(source.sample(2)).toMatchObject({ playing: true, mouseReact: 0 });
    source.setPreview(null);
    expect(source.sample(3)).toMatchObject({ mouseReact: 0.6 });
  });
});
