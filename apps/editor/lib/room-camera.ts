import type { EngineState } from "@wavr/core";

// A drag carries the view with it. Hover only leans it a little. Input and
// camera state belong to this visit, never to the saved layer or timeline.
export class RoomCamera {
  private yaw = 0;
  private pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private leanX = 0;
  private leanY = 0;
  private previous?: number;
  private cached?: { input: EngineState; frame: EngineState };
  private drift = 0;
  private drag?: { id: number; x: number; y: number; moved: boolean };
  suppressClick = false;

  turn(dx: number, dy: number) {
    this.targetYaw += dx;
    this.targetPitch = Math.max(-0.3, Math.min(0.28, this.targetPitch + dy));
    this.cached = undefined;
  }

  centre() {
    this.targetYaw = this.yaw - Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    this.targetPitch = this.leanX = this.leanY = 0;
    this.cached = undefined;
  }

  project(input: EngineState, now: number, reduced: boolean): EngineState {
    const dt = Math.min(0.08, (now - (this.previous ?? now)) / 1000);
    this.previous = now;
    if (this.cached?.input === input && !input.playing) return this.cached.frame;
    if (input.playing && !reduced) this.drift += dt;

    // Integrate in seconds. A paused room can be inspected without restarting it.
    const blend = reduced || !input.playing ? 1 : 1 - Math.exp(-10 * dt);
    this.yaw += (this.targetYaw + this.leanX - this.yaw) * blend;
    this.pitch += (this.targetPitch + this.leanY - this.pitch) * blend;

    // Chamber already traces rays through a vaulted room. Fade the circular
    // projection away in proportion to its contribution during a transition.
    let vault = 0;
    for (const layer of input.layers) {
      if (!layer.visible) continue;
      vault += ((layer.gradientType === "chamber" ? 1 : 0) - vault) * layer.opacity;
    }
    // Tiny, slow head motion supplies depth even with the pointer at rest.
    // Reuse the projection of a stable scene rather than copying all editor
    // fields on every tick. A new input always gets its own projection.
    if (this.cached?.input !== input) {
      this.cached = { input, frame: { ...input, mouseReact: 0 } };
    }
    const { frame } = this.cached;
    frame.roomDepth = 1 - vault;
    frame.roomYaw = this.yaw + 0.058 * Math.sin(this.drift * 0.31);
    frame.roomPitch = this.pitch - 0.023 * Math.sin(this.drift * 0.23);
    return frame;
  }

  attach(canvas: HTMLCanvasElement, reduced: boolean) {
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return;
      this.suppressClick = false;
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const drag = this.drag;
      if (!drag) {
        if (e.pointerType === "mouse" && !reduced) {
          this.leanX = (e.offsetX / Math.max(canvas.clientWidth, 1) - 0.5) * 0.23;
          this.leanY = (0.5 - e.offsetY / Math.max(canvas.clientHeight, 1)) * 0.12;
        }
        return;
      }
      if (e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved && dx * dx + dy * dy < 25) return;
      drag.moved = this.suppressClick = true;
      this.turn(-dx * 2.2 / Math.max(1, canvas.clientWidth), dy / Math.max(1, canvas.clientHeight));
      drag.x = e.clientX;
      drag.y = e.clientY;
    };
    const up = (e: PointerEvent) => {
      if (this.drag?.id === e.pointerId) this.drag = undefined;
    };
    const leave = () => { this.leanX = this.leanY = 0; };
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      switch (event.key.toLowerCase()) {
        case "a": this.turn(-0.13, 0); break;
        case "d": this.turn(0.13, 0); break;
        case "w": this.turn(0, 0.07); break;
        case "s": this.turn(0, -0.07); break;
        case "0": this.centre(); break;
      }
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("lostpointercapture", up);
    window.addEventListener("keydown", key);
    return () => {
      if (this.drag && canvas.hasPointerCapture(this.drag.id)) canvas.releasePointerCapture(this.drag.id);
      this.drag = undefined;
      this.suppressClick = false;
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("lostpointercapture", up);
      window.removeEventListener("keydown", key);
    };
  }
}
