// When the controls leave the picture. The piece is what people came for, so
// the interface fades once nobody is using it, and never from someone who
// would have to hunt for it: a paused piece, a keyboard or switch user, anyone
// who asked for less motion or more contrast.

/** Without input for this long, the controls fade. */
export const REST_AFTER_MS = 6000;
/** In full screen the controls were asked to go, so they go sooner. */
export const REST_AFTER_IMMERSED_MS = 1500;
/** A first look at the controls before they may leave. */
export const FIRST_LOOK_MS = 10_000;

export interface Presence {
  /** Full screen, or its stand-in where the browser has none. */
  immersed: boolean;
  playing: boolean;
  panelOpen: boolean;
  /** Keyboard focus is showing on a control. */
  focusVisible: boolean;
  /** A mouse rests on a control. */
  overControls: boolean;
  /** The last input was a pointer, not a key. */
  byPointer: boolean;
  /** Reduced motion, more contrast or forced colours. */
  keepsControls: boolean;
}

export function mayRest(p: Presence): boolean {
  if (p.panelOpen || p.focusVisible || p.overControls) return false;
  return p.immersed || (p.playing && p.byPointer && !p.keepsControls);
}

/**
 * Whether a pointer at `y` of `height` calls the controls back. In a window
 * any movement does. In full screen the light is being played with, so only
 * reaching for an edge where the controls live counts.
 */
export function reachesForControls(immersed: boolean, y: number, height: number): boolean {
  return !immersed || y < 80 || y > height - 160;
}

/** A tap, as opposed to a finger drawn or held on the light. */
export function isTap(ms: number, distance: number): boolean {
  return ms < 250 && distance < 10;
}
