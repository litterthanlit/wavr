"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Gallery } from "@/lib/gallery";
import type { Preview } from "@/lib/frame-state";
import { ArrowLeftIcon, ArrowRightIcon, ArrowUpRightIcon, PauseIcon, PlayIcon } from "@/components/litt/icons";
import { usePlaySound } from "./usePlaySound";
import { useHdrStatus } from "@/lib/hdr-status";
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
    setPreview({ playing: !reduced, reduced });
  }, []);

  const exit = useCallback(() => {
    from.current = stage.current?.getBoundingClientRect();
    setPreview(null);
  }, []);

  const toggle = useCallback(() => {
    setPreview(mode => mode && { ...mode, playing: !mode.playing });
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

  return { preview, enter, exit, toggle, stage };
}

interface PlayControlsProps {
  gallery: Gallery;
  toggleGallery: () => void;
  preview: Preview;
  exit: () => void;
  toggle: () => void;
  pulse: () => void;
}

export function PlayControls({ preview, exit, toggle, pulse, gallery, toggleGallery }: PlayControlsProps) {
  const room = useSyncExternalStore(gallery.subscribe, gallery.snapshot, gallery.snapshot);
  const hdr = useHdrStatus() === "on";
  const failed = room.phase === "error";
  const active = room.phase !== "off" && !failed;
  const [idle, setIdle] = useState(false);
  const [hint, setHint] = useState(true);
  const sound = usePlaySound(gallery, preview.playing);
  const canPulse = preview.playing && !preview.reduced;

  useEffect(() => {
    let timer: number;
    const fade = () => {
      setIdle(true);
      setHint(false);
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

  return (
    <div className="play-controls" data-idle={idle && preview.playing && !failed} role="group" aria-label="Playback">
      <button className="play-edit" onClick={exit} aria-keyshortcuts="Escape">
        <ArrowLeftIcon /> Edit
      </button>
      <button className="play-motion" onClick={toggle}>
        {preview.playing ? <><PauseIcon /> Pause</> : <><PlayIcon /> Resume</>}
      </button>
      <button className="play-gallery" onClick={toggleGallery} aria-keyshortcuts="G">
        {failed ? "Retry gallery" : active ? "Stop gallery" : "Gallery"}
      </button>
      <button className="play-sound" onClick={sound.toggle} aria-keyshortcuts="M"
        aria-label="Sound" aria-pressed={sound.enabled}>
        Sound {sound.enabled ? "on" : "off"}
      </button>
      {sound.failed && <span className="sound-error" role="alert">Sound unavailable</span>}
      {room.phase === "loading" && <div className="gallery-caption" role="status">Preparing gallery…</div>}
      {failed && <div className="gallery-caption" role="alert">Room unavailable</div>}
      {active && room.name && (
        <section className="gallery-caption" aria-label="Gallery">
          <div className="gallery-title" aria-live="polite">
            <span key={room.name}>{room.name}</span>
            {room.phase === "blend" && <span aria-hidden="true"> → {room.next}</span>}
          </div>
          {room.next && (
            <>
              <div className="gallery-next" aria-hidden="true">
                {hdr && "HDR · "}
                {room.phase === "waiting" ? "Preparing" : room.phase === "blend" ? "Transition" : "Next"}
                {room.phase !== "blend" && ` · ${room.next}`}
                {room.seconds !== undefined && ` in ${room.seconds}s`}
              </div>
              <div className="gallery-nav">
                <button aria-label="Previous room" onClick={() => gallery.skip(-1)}><ArrowLeftIcon /></button>
                <button aria-label="Next room" onClick={() => gallery.skip(1)}><ArrowRightIcon /></button>
                {room.preset && room.phase === "hold" && (
                  <a href={`/editor?preset=${encodeURIComponent(room.preset)}`} target="_blank" rel="noopener">
                    Edit this room <ArrowUpRightIcon />
                  </a>
                )}
              </div>
            </>
          )}
        </section>
      )}
      {canPulse && (
        <button className="play-pulse" aria-label="Pulse" onClick={() => { setHint(false); pulse(); }}>
          <span className="pulse-ring" aria-hidden="true" />
          {hint ? <><span className="pulse-click">Click to pulse</span><span className="pulse-tap">Tap to pulse</span></> : "Pulse"}
        </button>
      )}
    </div>
  );
}
