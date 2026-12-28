import { afterEach, describe, expect, it, vi } from "vitest";
import { RoomCamera } from "./room-camera";
import { galleryRooms } from "./gallery-rooms";

const [, mist] = galleryRooms();
const scene = { ...mist.state, playing: true };

describe("room camera", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("steers without touching the edit and recentres by the shortest path", () => {
    const camera = new RoomCamera();
    const still = { ...scene, playing: false };
    const first = camera.project(still, 0, true);
    expect(camera.project(still, 100, true)).toBe(first);
    camera.turn(6.18, 30);
    const turned = camera.project(still, 200, true);
    expect(turned.roomDepth).toBe(1);
    expect(turned.roomYaw).toBeCloseTo(6.18);
    expect(turned.roomPitch).toBeCloseTo(0.28);
    expect(still.roomYaw).toBeUndefined();
    camera.centre();
    const centred = camera.project(still, 300, true);
    expect(centred.roomYaw).toBeCloseTo(Math.PI * 2);
    expect(centred.roomPitch).toBe(0);
  });

  it("suppresses automatic drift for reduced motion and limits jumps after a hidden tab", () => {
    const camera = new RoomCamera();
    camera.project(scene, 0, true);
    expect(camera.project(scene, 500, true).roomYaw).toBe(0);
    camera.turn(1, 0);
    const yaw = camera.project(scene, 60000, false).roomYaw!;
    expect(yaw).toBeGreaterThan(0);
    expect(yaw).toBeLessThan(0.6);
  });

  it("distinguishes a tap from dragging and releases the camera on exit", () => {
    vi.stubGlobal("window", new EventTarget());
    const canvas = Object.assign(new EventTarget(), {
      clientWidth: 400, clientHeight: 300, setPointerCapture: vi.fn(),
      hasPointerCapture: () => true, releasePointerCapture: vi.fn(),
    }) as unknown as HTMLCanvasElement;
    const camera = new RoomCamera();
    const detach = camera.attach(canvas, false);
    const fire = (type: string, x: number) => canvas.dispatchEvent(Object.assign(new Event(type), {
      isPrimary: true, button: 0, pointerId: 7, clientX: x, clientY: 100,
    }));
    fire("pointerdown", 10);
    fire("pointermove", 13);
    expect(camera.suppressClick).toBe(false);
    fire("pointermove", 65);
    expect(camera.suppressClick).toBe(true);
    detach();
    expect(canvas.releasePointerCapture).toHaveBeenCalledWith(7);
    expect(camera.suppressClick).toBe(false);
    fire("pointerdown", 80);
    expect(canvas.setPointerCapture).toHaveBeenCalledOnce();
  });
});
