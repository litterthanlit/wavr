import type { EngineState, GradientEngine } from "@wavr/core";
import type { GradientState } from "./store";

/** Seconds spent in a room before the passage to the next begins. */
export const GALLERY_HOLD_SECONDS = 24;
/** Seconds a passage takes when the gallery moves on by itself. */
export const GALLERY_FADE_SECONDS = 6;
/** Seconds a passage takes when the visitor asks for it. */
export const GALLERY_SKIP_SECONDS = 4;

export interface GalleryRoom {
  id: string;
  name: string;
  state: EngineState;
}

/** Eases a passage in and out (smootherstep: no visible start or stop). */
export function easePassage(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** The globals a passage blends; every other one is taken from the nearer room, and must be the same in all rooms. */
export const GALLERY_BLENDED_KEYS = ["brightness", "saturation", "grain", "vignette", "hdrHeadroom"] as const;

/**
 * The frame for a passage `mix` (0..1, already eased) of the way from `a` to
 * `b`: `a`'s layer with `b`'s over it at opacity `mix`, the blended globals
 * between the two, and the cinematic bloom faded by amount, never switched.
 */
export function blendRooms(a: EngineState, b: EngineState, mix: number): EngineState {
  if (mix <= 0) return a;
  if (mix >= 1) return b;
  const frame: EngineState = { ...(mix < 0.5 ? a : b) };
  for (const key of GALLERY_BLENDED_KEYS) frame[key] = a[key] + (b[key] - a[key]) * mix;
  frame.layers = [
    ...a.layers,
    ...b.layers.map((layer) => ({ ...layer, opacity: layer.opacity * mix })),
  ];
  const bloomA = a.realBloomEnabled ? 1 : 0;
  const bloomB = b.realBloomEnabled ? 1 : 0;
  frame.realBloomEnabled = bloomA + bloomB > 0;
  frame.realBloomAmount = bloomA + (bloomB - bloomA) * mix;
  return frame;
}

type Renderer = Pick<GradientEngine, "isReady" | "freezeOutgoing" | "releaseOutgoing">;
type Direction = 1 | -1;

export interface GalleryStatus {
  phase: "off" | "loading" | "hold" | "waiting" | "blend" | "error";
  name?: string;
  next?: string;
  seconds?: number;
  preset?: string;
}

// Compare the authored engine fields once, before Play adds its pulse override.
function matchingRoom(edit: GradientState, rooms: GalleryRoom[]) {
  if (edit.scene3DEnabled || edit.customGLSL || (edit.timelineEnabled && edit.keyframes.length)) return -1;
  return rooms.findIndex(({ state }) => {
    if (edit.layers.length !== 1 || edit.layers[0].gradientType !== state.layers[0].gradientType) return false;
    return (Object.keys(state) as (keyof EngineState)[]).every(key => {
      if (key === "playing" || key === "builtinOnly") return true;
      if (key === "layers") return JSON.stringify(edit.layers) === JSON.stringify(state.layers);
      return edit[key as keyof GradientState] === state[key];
    });
  });
}

/** One session per editor. Only changes visible in the controls notify React. */
export class Gallery {
  private rooms: GalleryRoom[] = [];
  private index = -1;
  private first = true;
  private elapsed = 0;
  private previous?: number;
  private direction: Direction = 1;
  private fade = 0;
  private requested = false;
  private generation = 0;
  private renderer?: Renderer;
  private prepared?: GalleryRoom;
  private status: GalleryStatus = { phase: "off" };
  private listeners = new Set<() => void>();
  private pausedFrame?: EngineState;
  private settled?: { room: EngineState; frame: EngineState };
  overlay = 1;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  snapshot = () => this.status;
  // Warm up the output during the first hold, even for an SDR edit.
  wantsHdr = () => this.rooms.some(room => room.state.hdrHeadroom > 0);
  showingEdit = () => this.overlay > 0;

  private publish(status: GalleryStatus) {
    const old = this.status;
    if (old.phase === status.phase && old.name === status.name && old.seconds === status.seconds &&
        old.next === status.next && old.preset === status.preset) return;
    this.status = status;
    for (const listener of this.listeners) listener();
  }

  async toggle(edit: GradientState) {
    if (this.status.phase !== "off" && this.status.phase !== "error") return this.stop();
    this.stop();
    const generation = this.generation;
    this.publish({ phase: "loading" });
    try {
      const { galleryRooms } = await import("./gallery-rooms");
      if (generation === this.generation) this.start(edit, galleryRooms());
    } catch {
      if (generation === this.generation) this.publish({ phase: "error" });
    }
  }

  start(edit: GradientState, rooms: GalleryRoom[]) {
    if (!rooms.length) throw new Error("No gallery presets");
    this.rooms = rooms;
    this.index = matchingRoom(edit, rooms);
    this.first = true;
    this.resetInterval();
    this.publish({ phase: "hold", name: rooms[this.index]?.name ?? "Your edit" });
  }

  stop() {
    this.generation++;
    this.rooms = [];
    this.overlay = 1;
    this.resetInterval();
    this.renderer = undefined;
    this.publish({ phase: "off" });
  }

  resetClock() {
    this.previous = undefined;
    this.pausedFrame = undefined;
    this.settled = undefined;
  }

  private resetInterval() {
    this.prepared = undefined;
    this.renderer?.releaseOutgoing();
    this.resetClock();
    this.elapsed = this.fade = 0;
    this.direction = 1;
    this.requested = false;
  }

  skip(direction: Direction) {
    if (!this.rooms.length) return;
    if (!this.fade) this.direction = direction;
    this.requested = true;
    this.pausedFrame = undefined;
  }

  private destination() {
    if (this.index < 0) return this.direction === 1 ? 0 : this.rooms.length - 1;
    return (this.index + this.direction + this.rooms.length) % this.rooms.length;
  }

  // A local edit has no catalogue room. Keep frame-rate observers out of React.
  private onPassage?: (from: GalleryRoom | undefined, to: GalleryRoom | undefined, mix: number) => void;

  setPassageListener(listener?: Gallery["onPassage"]) {
    this.onPassage = listener;
  }

  sample(now: number, edit: GradientState, reduced: boolean, engine: Renderer): EngineState {
    const frame = this.render(now, edit, reduced, engine);
    this.onPassage?.(
      this.rooms[this.index],
      this.status.phase === "blend" ? this.rooms[this.destination()] : undefined,
      this.fade ? easePassage(this.elapsed / this.fade) : 0,
    );
    return frame;
  }

  private render(now: number, edit: GradientState, reduced: boolean, engine: Renderer): EngineState {
    if (!this.rooms.length) return edit;
    this.renderer = engine;
    const delta = this.previous === undefined || !edit.playing ? 0 : Math.max(0, now - this.previous);
    this.previous = now;
    const current = this.rooms[this.index];
    const base = this.first ? edit : current.state;
    if (this.status.phase === "error") return this.present(base, edit);
    const target = this.destination();
    if (target === this.index) return this.present(base, edit);
    const next = this.rooms[target];
    const name = current?.name ?? "Your edit";
    const manual = reduced || !edit.playing;
    const local = this.first && this.index < 0;

    try {
      // Begin compilation while the current room is still on screen.
      if (this.prepared !== next && engine.isReady(next.state)) this.prepared = next;
      if (!this.fade && !manual && !this.requested) {
        this.elapsed = Math.min(GALLERY_HOLD_SECONDS, this.elapsed + delta);
      }
      const due = this.requested || this.fade > 0 || (!manual && this.elapsed >= GALLERY_HOLD_SECONDS);
      if (!due) {
        this.publish({ phase: "hold", name, preset: current?.id, next: next.name,
          seconds: reduced ? undefined : Math.ceil(GALLERY_HOLD_SECONDS - this.elapsed) });
        return this.present(base, edit);
      }
      const cut = manual && this.requested;
      if (this.prepared !== next || (local && !cut && !engine.freezeOutgoing(base, next.state.colorProfile))) {
        this.publish({ phase: "waiting", name, next: next.name });
        return this.present(base, edit);
      }
      if (!this.fade) {
        this.fade = this.requested ? GALLERY_SKIP_SECONDS : GALLERY_FADE_SECONDS;
        this.elapsed = 0;
      } else {
        this.elapsed += delta;
        if (this.requested && this.fade > GALLERY_SKIP_SECONDS) {
          this.elapsed *= GALLERY_SKIP_SECONDS / this.fade;
          this.fade = GALLERY_SKIP_SECONDS;
        }
      }
      this.requested = false;
      if (cut || this.elapsed >= this.fade) {
        this.index = target;
        this.first = false;
        this.overlay = 0;
        this.resetInterval();
        this.previous = now;
        this.publish({ phase: "hold", name: next.name, preset: next.id,
          next: this.rooms[this.destination()].name, seconds: reduced ? undefined : GALLERY_HOLD_SECONDS });
        return this.present(next.state, edit);
      }
      this.publish({ phase: "blend", name, next: next.name });
      const mix = easePassage(this.elapsed / this.fade);
      this.overlay = local ? 1 - mix : 0;
      const frame = local
        ? { ...next.state, outgoingWeight: 1 - mix }
        : blendRooms(base, next.state, mix);
      return this.present(frame, edit);
    } catch {
      this.resetInterval();
      this.overlay = this.first ? 1 : 0;
      this.publish({ phase: "error", name });
      return this.present(base, edit);
    }
  }

  private present(frame: EngineState, edit: GradientState) {
    if (frame === edit) return edit;
    if (!edit.playing && this.pausedFrame) return this.pausedFrame;
    if (edit.playing && this.settled?.room === frame) return this.settled.frame;
    const result = {
      ...frame, playing: edit.playing, mouseReact: 0,
      rippleEnabled: edit.rippleEnabled, rippleIntensity: edit.rippleIntensity,
      realBloomEnabled: frame.realBloomEnabled && edit.performanceMode !== "battery",
    };
    if (!this.fade && edit.playing) this.settled = { room: frame, frame: result };
    this.pausedFrame = edit.playing ? undefined : result;
    return result;
  }
}
