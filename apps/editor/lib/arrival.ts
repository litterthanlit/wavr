import type { GradientEngine } from "@wavr/core";
import { findLook } from "@wavr/core/presets";
import type { GradientState } from "./store";

// How one piece gives way to the next. The piece on screen is held as it is,
// the new one comes up through it, and nothing in between is darker than both.

/** Seconds into a piece at which it opens: the moment its thumbnail shows (tests/parity/thumbnails.mjs). */
export const OPENING_SECONDS = 3;
/** Half of the new piece shows after 1.7 / rate seconds: 0.42 s, or 0.08 s for someone who asked for less motion. */
const RATE = 4;
const REDUCED_RATE = 20;
/** The old piece is let go once less of it is left than an 8-bit canvas can show. */
const GONE = 0.004;

type Renderer = Pick<GradientEngine, "isReady" | "refreezeOutgoing" | "releaseOutgoing" | "setElapsedTime">;
type Frame = GradientState & { outgoingWeight?: number };

export function outgoingWeight(seconds: number, rate = RATE): number {
  return (1 + rate * seconds) * Math.exp(-rate * seconds);
}

function lookOf(state: GradientState) {
  return findLook(state.gradientType, state.colors, state.lookId);
}

/** Passes the canvas's frames through, dissolving whenever the scene becomes another look. */
export function createArrivals(engine: Renderer, reducedMotion: () => boolean) {
  let shown: Frame | undefined;
  let since: number | undefined;

  return function arrive(next: GradientState, nowMs: number): Frame {
    if (!shown) engine.setElapsedTime(OPENING_SECONDS);
    else if (next !== shown && lookOf(next) !== lookOf(shown)) {
      const drawn = engine.isReady(shown);
      // Until the new piece has compiled, the one on screen plays on.
      if (drawn && !engine.isReady(next)) return shown;
      since = drawn && engine.refreezeOutgoing(shown, next.colorProfile) ? nowMs : undefined;
      engine.setElapsedTime(OPENING_SECONDS);
    }
    if (since === undefined) return (shown = next);
    const weight = outgoingWeight((nowMs - since) / 1000, reducedMotion() ? REDUCED_RATE : RATE);
    if (weight < GONE) {
      since = undefined;
      engine.releaseOutgoing();
      return (shown = next);
    }
    return (shown = { ...next, outgoingWeight: weight });
  };
}
