import { stepDecimals } from "./units";
import type { DialRange } from "./shader-controls";

type Travel = Pick<DialRange, "min" | "max" | "step" | "power">;

/** Pixels of drag from one end of a dial to the other. */
export const DIAL_TRAVEL_PX = 145;
/** How much of a drag counts while Shift is held. */
const FINE = 0.2;

/** Where on its travel (0-1) a dial stands for `value`. */
export function dialPosition(value: number, { min, max, power = 1 }: Travel): number {
  const share = Math.min(1, Math.max(0, (value - min) / (max - min)));
  return Math.pow(share, 1 / power);
}

/** The value at `position` (0-1) of the travel, on the dial's step. */
export function dialValue(position: number, { min, max, step, power = 1 }: Travel): number {
  const share = Math.pow(Math.min(1, Math.max(0, position)), power);
  const value = min + Math.round((share * (max - min)) / step) * step;
  return Number(Math.min(max, value).toFixed(stepDecimals(step)));
}

/**
 * Moves `position` by one pointer step. Up and right turn a dial up, and the
 * axis that moved further decides, so a diagonal drag never cancels itself.
 */
export function turnDial(position: number, dx: number, dy: number, fine: boolean): number {
  const pixels = Math.abs(dx) > Math.abs(dy) ? dx : -dy;
  return Math.min(1, Math.max(0, position + (pixels / DIAL_TRAVEL_PX) * (fine ? FINE : 1)));
}
