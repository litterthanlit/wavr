// The animation clock. Each layer keeps its own time, the integral of its
// speed, so changing the speed changes how fast a piece moves and never which
// moment of it is on screen. Pure maths, no GL. All times are seconds.

export interface MotionClock {
  /** Time played, before any layer's speed. */
  elapsed: number;
  /** Each layer's own time, by layer index. A missing entry reads elapsed * speed. */
  layers: number[];
}

/** Critically damped rates (rad/s). Motion gathers over about 1.7 s, and holds within 0.6 s of Pause, soon enough to keep the moment pressed for. */
export const MOTION_START_OMEGA = 3.5;
export const MOTION_STOP_OMEGA = 10;
/** Below this rate the motion counts as stopped, and a paused loop can sleep. */
export const MOTION_AT_REST = 0.002;
/** Longest step one frame may advance. After a stall the piece goes on from where it was instead of leaping. */
export const MAX_MOTION_STEP = 0.1;

export function createMotionClock(): MotionClock {
  return { elapsed: 0, layers: [] };
}

export function copyMotionClock(clock: MotionClock): MotionClock {
  return { elapsed: clock.elapsed, layers: clock.layers.slice() };
}

/** The moment `elapsed`, as if every layer had run at its present speed from the start. Captures and exports seek like this. */
export function clockAt(elapsed: number): MotionClock {
  return { elapsed, layers: [] };
}

/** Moves every layer on by `dt` at its own speed. A `dt` of 0 pins the layers where they are, so a paused speed change holds still. */
export function advanceClock(clock: MotionClock, dt: number, layers: readonly { speed: number }[]): void {
  clock.layers.length = Math.min(clock.layers.length, layers.length);
  layers.forEach(({ speed }, i) => {
    clock.layers[i] = layerTime(clock, i, speed) + dt * speed;
  });
  clock.elapsed += dt;
}

/** Plays the clock for `dt` seconds at the pace the piece keeps on screen. */
export function playClock(clock: MotionClock, dt: number, layers: readonly { speed: number }[]): void {
  advanceClock(clock, dt * motionPace(clock.elapsed), layers);
}

export function layerTime(clock: MotionClock, index: number, speed: number): number {
  return clock.layers[index] ?? clock.elapsed * speed;
}

/**
 * How the pace of a piece ebbs and gathers around 1 (0.54 to 1.46): two slow
 * waves of 57 s and 166 s, so nothing beats like a metronome and stillness
 * comes and goes.
 */
export function motionPace(elapsed: number): number {
  return 1 + 0.28 * Math.sin(elapsed / 9.07) + 0.18 * Math.sin(elapsed / 26.4 + 0.7);
}
