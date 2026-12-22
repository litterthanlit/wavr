import { describe, expect, it, vi } from "vitest";
import { GradientEngine, type EngineState } from "@wavr/core";
import { Gallery, blendRooms, GALLERY_BLENDED_KEYS } from "./gallery";
import { galleryRooms } from "./gallery-rooms";
import { RoomCamera } from "./room-camera";
import { useGradientStore } from "./store";
import { createFakeGL } from "./test-utils/fake-webgl";

const rooms = galleryRooms();
const initial = useGradientStore.getState();
const live = { ...initial, playing: true };
const local = { ...live, layers: [...live.layers, ...live.layers], scene3DEnabled: true };

function setup(edit = initial) {
  const gallery = new Gallery();
  gallery.start(edit, rooms);
  const engine = {
    isReady: vi.fn(() => true),
    freezeOutgoing: vi.fn(() => true),
    releaseOutgoing: vi.fn(),
  };
  const sample = (now: number, playing = true, reduced = false) =>
    gallery.sample(now, { ...edit, playing }, reduced, engine);
  return { gallery, engine, sample };
}

describe("Gallery in Play", () => {
  it("freezes the outgoing camera view once before dissolving a custom edit", () => {
    const { gallery, engine } = setup(local);
    const camera = new RoomCamera();
    const sample = (now: number) => gallery.sample(now, local, false, engine, camera);
    sample(0);
    camera.turn(0.7, 0);
    const view = sample(0.1);
    expect(view.roomYaw).toBeGreaterThan(0);
    gallery.skip(1);
    expect(sample(0.1).outgoingWeight).toBe(1);
    expect(engine.freezeOutgoing).toHaveBeenCalledWith(view, rooms[0].state.colorProfile);
    sample(0.2);
    expect(engine.freezeOutgoing).toHaveBeenCalledOnce();
  });

  it("requests HDR for the programme without changing the original SDR edit", () => {
    const edit = { ...local, hdrHeadroom: 0 };
    const { gallery, sample } = setup(edit);
    expect(gallery.wantsHdr()).toBe(true);
    expect(sample(0).hdrHeadroom).toBe(0);
    sample(24);
    expect(sample(27).hdrHeadroom).toBe(rooms[0].state.hdrHeadroom);
    gallery.stop();
    expect(gallery.wantsHdr()).toBe(false);
    expect(sample(31).hdrHeadroom).toBe(0);
  });

  it("keeps a brighter edit from overlighting the destination", () => {
    const { sample } = setup({ ...local, hdrHeadroom: 3 });
    sample(0);
    sample(24);
    expect(sample(29.99).hdrHeadroom).toBe(sample(30).hdrHeadroom);
    const a = rooms[0].state;
    const b = { ...rooms[1].state, hdrHeadroom: 2 };
    expect(blendRooms(a, b, 0.5).hdrHeadroom).toBe((a.hdrHeadroom + 2) / 2);
  });

  it("lets visitors stay on an edit, browse or turn on the tour without restarting", () => {
    const { gallery, sample, engine } = setup(local);
    gallery.start(local, rooms, false);
    sample(0);
    expect(sample(90).layers).toBe(local.layers);
    expect(gallery.snapshot().seconds).toBeUndefined();
    expect(engine.isReady).not.toHaveBeenCalled();
    expect(gallery.wantsHdr()).toBe(false);
    gallery.skip(1);
    sample(91);
    expect(sample(93).layers).toBe(rooms[0].state.layers);
    expect(sample(150).layers).toBe(rooms[0].state.layers);
    gallery.toggleTour();
    sample(151);
    sample(175);
    expect(gallery.snapshot().phase).toBe("blend");
    gallery.toggleTour();
    sample(176);
    expect(sample(183).layers).toBe(rooms[1].state.layers);
    expect(sample(240).layers).toBe(rooms[1].state.layers);
  });

  it("remembers a second navigation during a manual dissolve", () => {
    const { gallery, sample } = setup();
    gallery.skip(1);
    sample(0);
    gallery.skip(1);
    sample(0.5);
    expect(sample(2).layers).toBe(rooms[1].state.layers);
    sample(2.1);
    expect(sample(4).layers).toBe(rooms[2].state.layers);
  });

  it("only mixes compatible single-layer rooms", () => {
    const skip = new Set<string>(["layers", "realBloomEnabled", ...GALLERY_BLENDED_KEYS]);
    const globals = (room: EngineState) => Object.entries(room).filter(([key]) => !skip.has(key));
    expect(rooms.map(room => room.id)).toEqual([
      "aperture", "resonance", "chamber", "plasmaOrb", "cove", "lightLeak", "halo", "iceVeil", "corona", "lightWall",
    ]);
    for (const room of rooms) {
      expect(room.state.layers).toHaveLength(1);
      expect(room.state.colorProfile).toBe("display-p3");
      expect(globals(room.state)).toEqual(globals(rooms[0].state));
    }
    const a = rooms[0].state;
    expect(blendRooms(a, { ...a, realBloomEnabled: false }, 0.25).realBloomAmount).toBe(0.75);
  });

  it("starts on the authored Aperture and blends into its successor", () => {
    const { gallery, sample, engine } = setup();
    const update = vi.fn();
    gallery.subscribe(update);
    expect(sample(0).layers).toBe(initial.layers);
    expect(gallery.snapshot()).toMatchObject({ name: "Aperture", next: "Resonance", seconds: 24 });
    sample(0.5);
    expect(update).toHaveBeenCalledTimes(1);
    expect(sample(24).layers).toBe(initial.layers);
    expect(sample(27).layers[1].opacity).toBe(0.5);
    expect(sample(30).layers).toBe(rooms[1].state.layers);
    expect(gallery.snapshot()).toMatchObject({ preset: "resonance", next: "Chamber" });
    expect(engine.freezeOutgoing).not.toHaveBeenCalled();
  });

  it("holds the local scene for compilation, pauses mid-fade, then resumes without hidden time", () => {
    const { gallery, sample, engine } = setup(local);
    engine.isReady.mockReturnValue(false);
    sample(0);
    expect(sample(24).layers).toBe(local.layers);
    expect(gallery.snapshot().phase).toBe("waiting");
    engine.isReady.mockReturnValue(true);
    expect(sample(40).outgoingWeight).toBe(1);
    expect(sample(43).outgoingWeight).toBe(0.5);
    const paused = sample(44, false);
    expect(sample(46, false)).toBe(paused);
    gallery.resetClock();
    expect(sample(106).outgoingWeight).toBe(0.5);
    expect(sample(109).layers).toBe(rooms[0].state.layers);
    expect(gallery.overlay).toBe(0);
    gallery.stop();
    expect(gallery.overlay).toBe(1);
    expect(sample(110).layers).toBe(local.layers);
    expect(engine.releaseOutgoing).toHaveBeenCalled();
  });

  it("shortens an automatic transition without reversing or jumping", () => {
    const { gallery, sample } = setup(local);
    sample(0);
    sample(24);
    const mid = sample(27);
    gallery.skip(-1);
    expect(sample(27).outgoingWeight).toBe(mid.outgoingWeight);
    gallery.skip(1);
    expect(sample(29).layers).toBe(rooms[0].state.layers);
    gallery.skip(-1);
    sample(30);
    expect(sample(30.8).layers[1].opacity).toBeCloseTo(0.5);
    expect(sample(34).layers).toBe(rooms.at(-1)!.state.layers);
  });

  it("changes rooms immediately while paused or in reduced motion", () => {
    const { gallery, sample } = setup(local);
    sample(0, false);
    gallery.skip(1);
    expect(sample(1, false).layers).toBe(rooms[0].state.layers);
    gallery.skip(1);
    expect(sample(2, true, true).layers).toBe(rooms[1].state.layers);
    expect(sample(200, true, true).layers).toBe(rooms[1].state.layers);
  });

  it("keeps the last good room on compile failure and ignores a cancelled load", async () => {
    const { gallery, sample, engine } = setup(local);
    gallery.skip(1);
    sample(0, false);
    engine.isReady.mockImplementation(() => { throw new Error("compile"); });
    expect(sample(1).layers).toBe(rooms[0].state.layers);
    expect(gallery.snapshot().phase).toBe("error");
    const loading = gallery.open(initial);
    gallery.stop();
    await loading;
    expect(gallery.snapshot().phase).toBe("off");
  });

  it("retains a single outgoing texture and clears its mix on cancellation", () => {
    const { canvas, draws } = createFakeGL();
    const engine = new GradientEngine(canvas, {});
    try {
      expect(engine.freezeOutgoing(local)).toBe(true);
      const count = draws.length;
      expect(engine.freezeOutgoing(local)).toBe(true);
      expect(draws).toHaveLength(count);
      engine.render({ ...rooms[0].state, outgoingWeight: 0.5 });
      expect(draws.at(-1)?.uniforms.u_outgoingWeight).toBe(0.5);
      // A second snapshot holds the mix on screen, first piece included.
      expect(engine.refreezeOutgoing({ ...rooms[0].state, outgoingWeight: 0.5 })).toBe(true);
      expect(draws.at(-1)?.uniforms.u_outgoingWeight).toBe(0.5);
      engine.releaseOutgoing();
      engine.render(live);
      expect(draws.at(-1)?.uniforms.u_outgoingWeight).toBe(0);
    } finally {
      engine.destroy();
    }
  });
});

it("tracks the local dissolve, skip and return to Play on the visual clock", () => {
  const { gallery, sample } = setup(local);
  const passage = vi.fn();
  gallery.setPassageListener(passage);
  sample(0);
  expect(passage).toHaveBeenLastCalledWith(undefined, undefined, 0);
  sample(24);
  sample(27);
  expect(passage).toHaveBeenLastCalledWith(undefined, rooms[0], 0.5);
  sample(30);
  expect(passage).toHaveBeenLastCalledWith(rooms[0], undefined, 0);
  gallery.skip(1);
  sample(31);
  sample(31.8);
  expect(passage).toHaveBeenLastCalledWith(rooms[0], rooms[1], expect.closeTo(0.5));
  gallery.stop();
  sample(34);
  expect(passage).toHaveBeenLastCalledWith(undefined, undefined, 0);
  gallery.setPassageListener();
  passage.mockClear();
  sample(35);
  expect(passage).not.toHaveBeenCalled();
});
