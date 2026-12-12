import { describe, expect, it } from "vitest";
import { sampleTimeline, normalizeTimelineTime } from "./timeline";

describe("timeline helpers", () => {
  it("normalizes loop playback time into the visible duration", () => {
    expect(normalizeTimelineTime(12.25, 10, "loop")).toBe(2.25);
  });

  it("normalizes bounce playback time on the return leg", () => {
    expect(normalizeTimelineTime(12, 10, "bounce")).toBe(8);
  });

  it("clamps once playback time at the duration", () => {
    expect(normalizeTimelineTime(12, 10, "once")).toBe(10);
  });
});

describe("keyframe sampling", () => {
  const keys = Object.freeze([
    { time: 6, params: { brightness: 6 } },
    { time: 2, params: { brightness: 2 } },
    { time: 4, params: { brightness: 4 } },
    { time: 4, params: { brightness: 5 } },
  ]);

  it("handles unsorted imports and preserves stable order at coincident markers", () => {
    const at = (time: number) => sampleTimeline(keys, time).globals.brightness;
    expect([0, 3, 4, 5, 9].map(at)).toEqual([2, 3, 5, 5.5, 6]);
  });

  it("picks up a replacement keyframe array without invalidating the old snapshot", () => {
    const revised = [...keys, { time: 5, params: { brightness: 8 } }];
    expect(sampleTimeline(revised, 5).globals).toEqual({ brightness: 8 });
    expect(sampleTimeline(keys, 5).globals).toEqual({ brightness: 5.5 });
  });
});
