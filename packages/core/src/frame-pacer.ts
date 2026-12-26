// Decides which animation frames to draw under a frame rate cap. A display
// only shows a frame on a refresh, so the cap is met by drawing every n-th
// refresh. Comparing elapsed milliseconds with the cap's interval instead
// drops frames at random whenever the two are close (a 60 fps cap on a 60 Hz
// display), and uneven frames read as judder in slow motion.

/** Every refresh of a 60 or 75 Hz display, every second one of a 120 or 144 Hz one. */
export const DEFAULT_MAX_FPS = 75;

const GAPS = 32;
/** Longer than this is a stall or a hidden tab, not a refresh. */
const MAX_GAP_MS = 100;
/** Share of a refresh the cap's interval may exceed a whole number of them by: 59.94 Hz counts as 60. */
const TOLERANCE = 0.1;

export class FramePacer {
  private gaps: number[] = [];
  private next = 0;
  private lastMs: number | null = null;
  private refreshes = 0;

  constructor(public maxFps: number) {}

  /** Forgets the last callback, for a loop that starts again. */
  reset() {
    this.lastMs = null;
    this.refreshes = 0;
  }

  /** Call once per animation frame with its timestamp. Returns whether to draw it. */
  tick(timestampMs: number): boolean {
    const last = this.lastMs;
    this.lastMs = timestampMs;
    if (last === null) return true;

    const gap = timestampMs - last;
    if (gap > 0 && gap < MAX_GAP_MS) {
      this.gaps[this.next] = gap;
      this.next = (this.next + 1) % GAPS;
    }
    const refresh = this.refreshMs() ?? gap;
    if (!(refresh > 0)) return false;

    this.refreshes += Math.max(1, Math.round(gap / refresh));
    if (this.refreshes < Math.max(1, Math.ceil(1000 / this.maxFps / refresh - TOLERANCE))) return false;
    this.refreshes = 0;
    return true;
  }

  /** The display's refresh interval: a low quartile, since a busy GPU stretches the gaps after drawn frames. */
  private refreshMs(): number | null {
    if (this.gaps.length === 0) return null;
    const sorted = this.gaps.slice().sort((a, b) => a - b);
    return sorted[Math.floor((sorted.length - 1) / 4)];
  }
}
