// Pointer model. Two critically damped followers of the pointer, each with a
// position and an eased presence: the finger, for what happens right under the
// pointer (the warps, the press on Light wall's glass), and the body, for what
// the whole piece does in answer (a tilt, a viewpoint, a light that moves). A
// room that turns as fast as a cursor weighs nothing. Pure maths, no GL, so it
// is unit-testable and shared by the engine and its tests. All times are real
// seconds and all rates rad/s: a follower is within 2% of a jump after
// 5.83 / rate, never overshoots it, and trails a pointer moving at V by 2V / rate.

/** The finger stays glued to the cursor (146 ms). What it pressed takes 1.5 s to recover. */
export const POINTER_OMEGA = 40;
export const PRESENCE_OMEGA_IN = 20;
export const PRESENCE_OMEGA_OUT = 4;
/**
 * The body arrives in 1.2 s and lets go over 2.3 s. Slower than about 3 it moves
 * against a hand that sways once every two seconds, which reads as a fault.
 */
export const BODY_OMEGA = 5;
export const BODY_PRESENCE_OMEGA_IN = 5;
export const BODY_PRESENCE_OMEGA_OUT = 2.5;
/** Seconds the body stays with a pointer that came and went, or a tap would leave before it had answered. */
export const BODY_MIN_VISIT = 0.8;
/** Longest step integrated at once. A stalled frame (a background tab) advances this far and the rest follows over the next frames. */
export const MAX_POINTER_STEP = 0.25;
/** Cap on the velocity handed to shaders, canvas heights per second. */
export const MAX_POINTER_SPEED = 6;
/** Seconds a click ripple lives. Keep in step with resonanceGradient in gradients.glsl. */
export const RIPPLE_DURATION = 1.6;
/** Entering with less than this much presence jumps a follower to the pointer instead of sweeping across the canvas. */
export const SNAP_PRESENCE = 0.02;

const EPS_POSITION = 2e-4;
const EPS_VELOCITY = 2e-3;
const EPS_PRESENCE = 2e-3;
const EPS_PRESENCE_VELOCITY = 1e-2;

/** A scalar and its rate of change, advanced by springStep. */
export interface Spring {
  value: number;
  velocity: number;
}

/**
 * Advances `spring` towards `target` by `dt` seconds with the exact solution
 * of a critically damped spring of natural frequency `omega`. Exact means the
 * result doesn't depend on how the time is split into steps (for a fixed
 * target), and it is stable at any `dt`.
 */
export function springStep(spring: Spring, target: number, omega: number, dt: number): void {
  const decay = Math.exp(-omega * dt);
  const offset = spring.value - target;
  const carry = (spring.velocity + omega * offset) * dt;
  spring.value = target + (offset + carry) * decay;
  spring.velocity = (spring.velocity - omega * carry) * decay;
}

export interface Follower {
  x: Spring;
  y: Spring;
  /** 0 while the pointer is absent, 1 while present, eased between. */
  presence: Spring;
}

interface FollowerRates {
  position: number;
  enter: number;
  leave: number;
}

const FINGER: FollowerRates = { position: POINTER_OMEGA, enter: PRESENCE_OMEGA_IN, leave: PRESENCE_OMEGA_OUT };
const BODY: FollowerRates = { position: BODY_OMEGA, enter: BODY_PRESENCE_OMEGA_IN, leave: BODY_PRESENCE_OMEGA_OUT };

/** The pointer, and by x, y and presence the finger that follows it. */
export interface PointerState extends Follower {
  /** Latest pointer position, uv (0..1, y up). */
  targetX: number;
  targetY: number;
  /** Whether the pointer is over the canvas. */
  active: boolean;
  /** Seconds since the pointer came, up to BODY_MIN_VISIT. */
  visit: number;
  body: Follower;
}

const createFollower = (): Follower => ({
  x: { value: 0.5, velocity: 0 },
  y: { value: 0.5, velocity: 0 },
  presence: { value: 0, velocity: 0 },
});

/** A pointer that hasn't been seen yet: absent, at the centre. */
export function createPointerState(): PointerState {
  return {
    targetX: 0.5,
    targetY: 0.5,
    active: false,
    visit: BODY_MIN_VISIT,
    ...createFollower(),
    body: createFollower(),
  };
}

/** The pointer is at (x, y) and present. */
export function setPointerTarget(state: PointerState, x: number, y: number): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  state.targetX = x;
  state.targetY = y;
  if (!state.active) {
    state.active = true;
    state.visit = 0;
    for (const follower of [state, state.body]) {
      if (follower.presence.value < SNAP_PRESENCE) {
        follower.x = { value: x, velocity: 0 };
        follower.y = { value: y, velocity: 0 };
      }
    }
  }
}

/** The pointer entered or left. Leaving keeps the position so the effect fades out where the pointer was. */
export function setPointerPresent(state: PointerState, present: boolean): void {
  state.active = present;
}

/** Advances the smoothers by `dt` real seconds. Returns whether anything is still changing. */
export function stepPointer(state: PointerState, dt: number): boolean {
  const step = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), MAX_POINTER_STEP) : 0;
  if (step > 0) {
    stepFollower(state, state, state.active, FINGER, step);
    stepFollower(state.body, state, state.active || state.visit < BODY_MIN_VISIT, BODY, step);
    state.visit = Math.min(state.visit + step, BODY_MIN_VISIT);
  }
  for (const follower of [state, state.body]) {
    if (isFollowerSettled(follower, state)) settleFollower(follower, state);
  }
  return !isPointerSettled(state);
}

function stepFollower(follower: Follower, pointer: PointerState, present: boolean, rates: FollowerRates, step: number): void {
  springStep(follower.x, pointer.targetX, rates.position, step);
  springStep(follower.y, pointer.targetY, rates.position, step);
  springStep(follower.presence, present ? 1 : 0, present ? rates.enter : rates.leave, step);
  // A critically damped spring can carry a little past its target after a reversal.
  follower.presence.value = Math.min(1, Math.max(0, follower.presence.value));
}

function isFollowerSettled({ x, y, presence }: Follower, pointer: PointerState): boolean {
  return (
    Math.abs(x.value - pointer.targetX) < EPS_POSITION &&
    Math.abs(y.value - pointer.targetY) < EPS_POSITION &&
    Math.abs(x.velocity) < EPS_VELOCITY &&
    Math.abs(y.velocity) < EPS_VELOCITY &&
    Math.abs(presence.value - (pointer.active ? 1 : 0)) < EPS_PRESENCE &&
    Math.abs(presence.velocity) < EPS_PRESENCE_VELOCITY
  );
}

function settleFollower(follower: Follower, pointer: PointerState): void {
  follower.x = { value: pointer.targetX, velocity: 0 };
  follower.y = { value: pointer.targetY, velocity: 0 };
  follower.presence = { value: pointer.active ? 1 : 0, velocity: 0 };
}

/** Whether position, velocity and presence have all come to rest at their targets. */
export function isPointerSettled(state: PointerState): boolean {
  return isFollowerSettled(state, state) && isFollowerSettled(state.body, state);
}

/** Jumps both followers and their presence to their targets, at rest. */
export function settlePointer(state: PointerState): void {
  settleFollower(state, state);
  settleFollower(state.body, state);
  state.visit = BODY_MIN_VISIT;
}

/**
 * Velocity of the finger in aspect-correct units: canvas heights per
 * second (x is scaled by width / height, so a circle on screen is a circle in
 * these units). Its length is capped at MAX_POINTER_SPEED.
 */
export function pointerVelocity(state: PointerState, aspect: number): [number, number] {
  const vx = state.x.velocity * aspect;
  const vy = state.y.velocity;
  const speed = Math.hypot(vx, vy);
  if (speed <= MAX_POINTER_SPEED) return [vx, vy];
  const scale = MAX_POINTER_SPEED / speed;
  return [vx * scale, vy * scale];
}
