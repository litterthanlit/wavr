"use client";

import { useEffect, useRef, useState } from "react";
import { OPENING_SECONDS } from "@/lib/opening";
import { buttonClassName } from "@/lib/litt-button-classes";
import type { PresetId } from "@/lib/preset-entry";

const MAX_PIXEL_RATIO = 1.5;

/**
 * A piece running live over the whole stage. Its poster paints first and stays
 * under the canvas, so a browser without WebGL 2 (or one whose shader fails)
 * keeps a picture. The engine loads once the page has hydrated and starts at
 * the poster's moment. A visitor who asked for less motion gets that moment as
 * a still; anyone else can pause it (WCAG 2.2.2).
 */
export function LandingHero({ preset, poster, alt }: { preset: PresetId; poster: string; alt: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const setPlayingRef = useRef<(playing: boolean) => void>(() => {});
  const [live, setLive] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let cleanup = () => {};

    void Promise.all([import("@wavr/core"), import("@wavr/core/presets")]).then(
      ([{ GradientEngine, attachPointer, prefersStill, resolveConfig, runOnPage }, { PRESET_CATALOG }]) => {
        const entry = PRESET_CATALOG.find((p) => p.id === preset);
        if (disposed || !entry) return;
        let engine: InstanceType<typeof GradientEngine>;
        try {
          engine = new GradientEngine(canvas, { powerPreference: "low-power" });
        } catch {
          return; // No WebGL 2: the poster stays.
        }
        engine.setMaxPixelRatio(MAX_PIXEL_RATIO);
        engine.setAdaptiveRenderScale({});
        engine.setElapsedTime(OPENING_SECONDS);
        let state = resolveConfig(entry.config);
        setPlayingRef.current = (playing) => {
          state = { ...state, playing };
          setPlaying(playing);
        };
        setPlayingRef.current(!prefersStill());

        const resizeObserver = new ResizeObserver(() => engine.resize(canvas.clientWidth, canvas.clientHeight));
        resizeObserver.observe(canvas);
        const detachPointer = attachPointer(canvas, engine);
        const frame = () => {
          if (engine.isReady(state)) setLive(true);
          return state;
        };
        const leavePage = runOnPage(canvas, engine, () => engine.startLoop(frame, undefined, () => setLive(false)), {
          onStill: () => setPlayingRef.current(false),
          onContextLost: () => setLive(false),
        });
        cleanup = () => {
          leavePage();
          resizeObserver.disconnect();
          detachPointer();
          engine.destroy();
        };
      },
      () => {}, // The chunk didn't load: the poster stays.
    );

    return () => {
      disposed = true;
      cleanup();
    };
  }, [preset]);

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- pre-rendered at one size (`pnpm thumbnails`); the optimizer would only re-encode it */}
      <img src={poster} alt={alt} fetchPriority="high" className="absolute inset-0 size-full object-cover" />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={
          "absolute inset-0 size-full touch-pan-y transition-opacity duration-1000 " + (live ? "opacity-100" : "opacity-0")
        }
      />
      {live && (
        <div className="absolute top-[calc(var(--litt-gutter)/2+env(safe-area-inset-top,0px))] right-[calc(var(--litt-gutter)/2)] z-10 flex h-litt-control-md items-center">
          <button
            type="button"
            className={buttonClassName({ variant: "ghost", size: "sm" }) + " pointer-coarse:h-litt-control-md"}
            onClick={() => setPlayingRef.current(!playing)}
          >
            <span className="litt-trim">{playing ? "Pause" : "Play"}</span>
          </button>
        </div>
      )}
    </>
  );
}
