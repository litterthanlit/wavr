import { useCallback, useEffect, useRef, useState } from "react";
import type { Gallery, GalleryRoom } from "@/lib/gallery";
import { resonancePulse, roomTone, startGallerySound, type GallerySound, type RoomTone } from "@/lib/gallery-sound";
import { useGradientStore } from "@/lib/store";

export function usePlaySound(gallery: Gallery, playing: boolean, getTime: () => number) {
  const audio = useRef<GallerySound | null>(null);
  const [status, setStatus] = useState<"off" | "on" | "failed">("off");

  const stop = useCallback(() => {
    gallery.setPassageListener();
    audio.current?.stop();
    audio.current = null;
  }, [gallery]);

  useEffect(() => stop, [stop]);

  const sync = useCallback(() => {
    audio.current?.setSuspended(!playing || document.hidden);
  }, [playing]);

  useEffect(() => {
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [sync]);

  const toggle = useCallback(() => {
    if (audio.current) {
      stop();
      setStatus("off");
      return;
    }
    const fail = () => {
      stop();
      setStatus("failed");
    };
    const sound = startGallerySound(fail);
    if (!sound) return fail();
    audio.current = sound;
    setStatus("on");
    sync();

    // Hold one chord even when the editor timeline animates the palette.
    const state = useGradientStore.getState();
    const edit = roomTone(state.colors);
    const source = state.layers.find(layer => layer.visible && layer.gradientType === "resonance" && layer.sonarEnabled !== false);
    const editSpeed = state.customGLSL ? 0 : source?.speed ?? 0;
    const waveSpeed = (room: GalleryRoom) => {
      const layer = room.state.layers[0];
      return layer.gradientType === "resonance" && layer.sonarEnabled !== false ? layer.speed : 0;
    };
    const tones = new WeakMap<GalleryRoom, RoomTone>();
    const tone = (room: GalleryRoom) => {
      let value = tones.get(room);
      if (!value) {
        value = roomTone(room.state.layers[0].colors);
        tones.set(room, value);
      }
      return value;
    };
    gallery.setPassageListener((from, to, mix) => {
      try {
        sound.follow(from ? tone(from) : edit, to ? tone(to) : null, mix);
        const a = from ? waveSpeed(from) : editSpeed;
        const b = to ? waveSpeed(to) : 0;
        const time = getTime();
        sound.pulse((1 - mix) * resonancePulse(time, a) + mix * resonancePulse(time, b));
      } catch {
        fail();
      }
    });
  }, [gallery, getTime, stop, sync]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.toLowerCase() === "m") toggle();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return { toggle, enabled: status === "on", failed: status === "failed" };
}
