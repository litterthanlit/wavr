"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { FIRST_LOOK_MS, REST_AFTER_IMMERSED_MS, REST_AFTER_MS, isTap, mayRest, reachesForControls } from "./rest";

const KEEPS_CONTROLS = "(prefers-reduced-motion: reduce), (prefers-contrast: more), (forced-colors: active)";

/**
 * Fades the controls inside `stage` while nobody uses them (see rest.ts), and
 * runs full screen: `immersed` is the browser's full screen where it has one,
 * and otherwise only the controls leaving. The screen stays awake while a
 * piece plays in it.
 */
export function useRest(stage: RefObject<HTMLElement | null>, playing: boolean) {
  const [resting, setResting] = useState(false);
  const [immersed, setImmersed] = useState(false);
  const loadedAt = useRef<number | null>(null);

  useEffect(() => {
    loadedAt.current ??= performance.now();
    const keeps = window.matchMedia(KEEPS_CONTROLS);
    let timer = 0;
    let byPointer = true;
    let mouse = false;
    let at = { x: 0, y: 0 };
    let press: { x: number; y: number; at: number } | null = null;

    const settle = () => {
      const ui = stage.current;
      const rest = !!ui && mayRest({
        immersed,
        playing,
        panelOpen: ui.querySelector('[aria-expanded="true"]') !== null,
        focusVisible: ui.querySelector(":focus-visible") !== null,
        overControls: mouse && ui.querySelector(".rail:hover, .signature:hover, .corner:hover") !== null,
        byPointer,
        keepsControls: keeps.matches,
      });
      setResting(rest);
      if (!rest) timer = window.setTimeout(settle, 1000);
    };
    const wake = () => {
      setResting(false);
      clearTimeout(timer);
      const firstLook = loadedAt.current! + FIRST_LOOK_MS - performance.now();
      timer = window.setTimeout(settle, immersed ? REST_AFTER_IMMERSED_MS : Math.max(REST_AFTER_MS, firstLook));
    };

    const onMove = (event: PointerEvent) => {
      const moved = Math.hypot(event.clientX - at.x, event.clientY - at.y);
      if (moved < 4) return;
      at = { x: event.clientX, y: event.clientY };
      mouse = event.pointerType === "mouse";
      byPointer = true;
      if (!press && reachesForControls(immersed, event.clientY, window.innerHeight)) wake();
    };
    const onDown = (event: PointerEvent) => {
      mouse = event.pointerType === "mouse";
      byPointer = true;
      press = { x: event.clientX, y: event.clientY, at: event.timeStamp };
      if (!immersed || stage.current?.querySelector(".instrument")?.contains(event.target as Node)) wake();
    };
    const onUp = (event: PointerEvent) => {
      const from = press;
      press = null;
      if (!from) return;
      if (!immersed || isTap(event.timeStamp - from.at, Math.hypot(event.clientX - from.x, event.clientY - from.y))) wake();
    };
    const onKey = () => {
      byPointer = false;
      wake();
    };

    wake();
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("pointercancel", onUp, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey);
    };
  }, [stage, playing, immersed]);

  useEffect(() => {
    const onChange = () => setImmersed(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleImmersed = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (!immersed && document.fullscreenEnabled) {
      document.documentElement.requestFullscreen().catch(() => setImmersed(true));
    } else {
      setImmersed(!immersed);
    }
  }, [immersed]);

  // The lock is dropped by the browser whenever the tab is hidden.
  useEffect(() => {
    if (!immersed || !playing || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      const next = await navigator.wakeLock.request("screen").catch(() => null);
      if (done) void next?.release();
      else lock = next;
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [immersed, playing]);

  return { resting, immersed, toggleImmersed };
}
