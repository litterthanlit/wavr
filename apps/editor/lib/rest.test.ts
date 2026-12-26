import { describe, expect, it } from "vitest";
import { isTap, mayRest, reachesForControls, type Presence } from "./rest";

const watching: Presence = {
  immersed: false,
  playing: true,
  panelOpen: false,
  focusVisible: false,
  overControls: false,
  byPointer: true,
  keepsControls: false,
};

describe("the controls leave the picture", () => {
  it("while someone with a pointer is only watching", () => {
    expect(mayRest(watching)).toBe(true);
  });

  it.each([
    ["a panel is open", { panelOpen: true }],
    ["keyboard focus is on a control", { focusVisible: true }],
    ["the mouse is on a control", { overControls: true }],
  ])("but not while %s, even in full screen", (_, state) => {
    expect(mayRest({ ...watching, ...state })).toBe(false);
    expect(mayRest({ ...watching, ...state, immersed: true })).toBe(false);
  });

  it.each([
    ["the piece is paused", { playing: false }],
    ["the last input was a key", { byPointer: false }],
    ["the person asked for less motion or more contrast", { keepsControls: true }],
  ])("nor on its own when %s, though asking for full screen still works", (_, state) => {
    expect(mayRest({ ...watching, ...state })).toBe(false);
    expect(mayRest({ ...watching, ...state, immersed: true })).toBe(true);
  });
});

describe("the controls come back", () => {
  it("for any movement in a window, and only near their edges in full screen", () => {
    expect(reachesForControls(false, 400, 800)).toBe(true);
    expect(reachesForControls(true, 400, 800)).toBe(false);
    expect(reachesForControls(true, 20, 800)).toBe(true);
    expect(reachesForControls(true, 760, 800)).toBe(true);
  });

  it("for a tap, not for a finger drawn or held on the light", () => {
    expect(isTap(120, 3)).toBe(true);
    expect(isTap(900, 3)).toBe(false);
    expect(isTap(120, 60)).toBe(false);
  });
});
