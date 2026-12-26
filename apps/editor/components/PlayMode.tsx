"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Gallery } from "@/lib/gallery";
import type { Preview } from "@/lib/frame-state";
import { ArrowLeftIcon, ArrowRightIcon, ArrowUpRightIcon, BoxIcon, FrameIcon, PauseIcon, PlayIcon } from "@/components/litt/icons";
import { usePlaySound } from "./usePlaySound";
import { useHdrStatus } from "@/lib/hdr-status";
import { useGradientStore } from "@/lib/store";
import "./play-mode.css";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)");

export function usePlayMode() {
  const [preview, setPreview] = useState<Preview | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const from = useRef<DOMRect | undefined>(undefined);
  const opener = useRef<HTMLElement | null>(null);
  const active = preview !== null;

  const enter = useCallback(() => {
    const reduced = reducedMotion().matches;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    from.current = stage.current?.getBoundingClientRect();
    setPreview({ playing: !reduced, reduced, spatial: !reduced });
  }, []);

  const exit = useCallback(() => {
    from.current = stage.current?.getBoundingClientRect();
    setPreview(null);
  }, []);

  const toggle = useCallback(() => {
    setPreview(mode => mode && { ...mode, playing: !mode.playing });
  }, []);

  const toggleSpatial = useCallback(() => {
    setPreview(mode => mode && { ...mode, spatial: !mode.spatial });
  }, []);

  // Measure before switching layouts, then animate only the compositor.
  // The framebuffer and text masks resize once, even on a large display.
  useLayoutEffect(() => {
    const el = stage.current;
    const rect = from.current;
    from.current = undefined;
    if (!el || !rect) return;
    if (active) {
      el.focus({ preventScroll: true });
    } else {
      const target = opener.current?.isConnected ? opener.current : document.querySelector<HTMLElement>(".topbar-play");
      target?.focus({ preventScroll: true });
    }
    const to = el.getBoundingClientRect();
    if (reducedMotion().matches || !to.width || !to.height) return;
    const animation = el.animate([
      { transform: `translate(${rect.left - to.left}px, ${rect.top - to.top}px) scale(${rect.width / to.width}, ${rect.height / to.height})` },
      { transform: "none" },
    ], { duration: 400, easing: "cubic-bezier(.22, 1, .36, 1)" });
    return () => animation.cancel();
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const media = reducedMotion();
    const update = () => setPreview(mode => mode && {
      reduced: media.matches, playing: mode.playing && !media.matches,
      spatial: mode.spatial && !media.matches,
    });
    const onFullscreen = () => {
      if (!document.fullscreenElement) exit();
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    media.addEventListener("change", update);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      media.removeEventListener("change", update);
    };
  }, [active, exit]);

  return { preview, enter, exit, toggle, toggleSpatial, stage };
}

interface PlayControlsProps {
  gallery: Gallery;
  toggleGallery: () => void;
  toggleSpatial: () => void;
  getTime: () => number;
  preview: Preview;
  exit: () => void;
  toggle: () => void;
  pulse: () => void;
}

export function PlayControls({
  preview, exit, toggle, pulse, gallery, toggleGallery, toggleSpatial, getTime,
}: PlayControlsProps) {
  const room = useSyncExternalStore(gallery.subscribe, gallery.snapshot, gallery.snapshot);
  const hdr = useHdrStatus() === "on";
  const touring = useSyncExternalStore(gallery.subscribe, gallery.touring, gallery.touring);
  const failed = room.phase === "error" || room.phase === "off";
  const [idle, setIdle] = useState(false);
  const sound = usePlaySound(gallery, preview.playing, getTime);
  const editCanPulse = useGradientStore(state => state.layers.some(
    layer => layer.visible && (layer.gradientType !== "resonance" || layer.sonarEnabled !== false),
  ));
  const canPulse = preview.playing && !preview.reduced && (!gallery.showingEdit() || editCanPulse);

  useEffect(() => {
    let timer: number;
    const fade = () => {
      setIdle(true);
    };
    const wake = () => {
      window.clearTimeout(timer);
      setIdle(false);
      timer = window.setTimeout(fade, 3000);
    };
    timer = window.setTimeout(fade, 3000);
    const events = ["pointermove", "pointerdown", "keydown", "focusin"];
    for (const event of events) window.addEventListener(event, wake);
    return () => {
      window.clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, wake);
    };
  }, []);

  const pending = room.phase === "loading" || room.phase === "waiting";
  return (
    <div className="play-controls" data-idle={idle && preview.playing && !failed && !pending}
      role="group" aria-label="Playback">
      <div className="play-top">
        <button onClick={exit} aria-keyshortcuts="Escape" className="play-edit">
          <ArrowLeftIcon /> Edit
        </button>
        <div className="play-options">
          <button onClick={toggleSpatial} aria-keyshortcuts="V" aria-label="Room view"
            aria-pressed={!!preview.spatial} title="Switch between room and flat view (V)">
            {preview.spatial ? <><BoxIcon /> Room</> : <><FrameIcon /> Flat</>}
          </button>
          <button onClick={sound.toggle} aria-keyshortcuts="M" aria-label="Sound" aria-pressed={sound.enabled}>
            <span className="play-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>
            Sound {sound.enabled ? "on" : "off"}
          </button>
        </div>
      </div>
      {sound.failed && <span className="sound-error" role="alert">Sound unavailable</span>}

      <div className="play-bottom">
        <section className="gallery-caption" aria-label="Current scene">
          <div className="gallery-title" aria-live="polite">
            {room.name ?? "Your edit"}
            {room.preset && room.phase === "hold" && !gallery.showingEdit() && (
              <a href={`/editor?preset=${encodeURIComponent(room.preset)}`} target="_blank" rel="noopener"
                aria-label={`Edit ${room.name} in a new tab`} title="Edit this scene in a new tab">
                <ArrowUpRightIcon />
              </a>
            )}
          </div>
          <div className="gallery-next">
            {hdr && "HDR · "}
            {failed ? "Tour unavailable" : pending ? "Preparing scene…" :
              room.phase === "blend" ? `To ${room.next}` :
              room.seconds !== undefined ? `Next · ${room.next} in ${room.seconds}s` :
              preview.spatial ? "Drag to look around" : "Flat view"}
          </div>
        </section>

        <div className="play-dock">
          <button aria-label="Previous scene" title="Previous scene (←)" onClick={() => gallery.skip(-1)} disabled={!room.next}>
            <ArrowLeftIcon />
          </button>
          <button onClick={toggle} aria-label={preview.playing ? "Pause" : "Resume"} title="Pause or resume (Space)">
            {preview.playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <button aria-label="Next scene" title="Next scene (→)" onClick={() => gallery.skip(1)} disabled={!room.next}>
            <ArrowRightIcon />
          </button>
          {(failed || !preview.reduced) && (
            <button onClick={toggleGallery} aria-keyshortcuts="G" aria-pressed={touring} disabled={pending}>
              {failed ? "Retry" : touring ? "Stop tour" : "Auto tour"}
            </button>
          )}
          {canPulse && (
            <button aria-label="Pulse" onClick={pulse}>
              <span className="pulse-ring" aria-hidden="true" />
              Pulse
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
