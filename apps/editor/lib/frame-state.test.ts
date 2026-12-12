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
      keyframes: [{ time: 0, params: { brightness: 0 } }, { time: 10, params: { brightness: 1 } }],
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
});
