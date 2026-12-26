"use client";

import { useEffect, useRef, useState } from "react";
import { GradientEngine, attachPointer } from "@wavr/core";
import { attachHdrOutput } from "@/lib/attach-hdr-output";
import { useGradientStore } from "@/lib/store";
import { getEditorPerformanceSettings } from "@/lib/performance-settings";
import { createArrivals } from "@/lib/arrival";
import { applyEnginePerformanceSettings, createFrameSource } from "@/lib/frame-state";
import { createTextMaskSync } from "@/lib/text-mask";
import { setHdrStatus } from "@/lib/hdr-status";
import { useHdrDisplay } from "@/lib/useHdrDisplay";
interface CanvasProps {
  /** What the canvas shows, for someone who can't see it. */
  alt: string;
  /** A picture of the piece, for a browser that can't run it. */
  poster: string;
  /** WebGL 2 is missing or a shader failed: the poster took the canvas's place. */
  onUnavailable?: () => void;
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  onEngineReady?: (engine: GradientEngine) => void;
}

export default function Canvas({ alt, poster, onUnavailable, onCanvasReady, onEngineReady }: CanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hdrCanvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GradientEngine | null>(null);
  const hdrWanted = useGradientStore(state => state.hdrHeadroom > 0);
  const hdrDisplay = useHdrDisplay();
  const [error, setError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const initErrorRef = useRef<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let engine: GradientEngine;
    try {
      engine = new GradientEngine(canvas, { preserveDrawingBuffer: false });
    } catch (e) {
      initErrorRef.current = e instanceof Error ? e.message : "Failed to initialize WebGL";
      // Defer state update to avoid sync setState in effect
      requestAnimationFrame(() => setError(initErrorRef.current));
      return;
    }
    engineRef.current = engine;
    const applyPerformanceMode = () => {
      applyEnginePerformanceSettings(engine, getEditorPerformanceSettings(useGradientStore.getState().performanceMode));
    };
    applyPerformanceMode();
    onCanvasReady?.(canvas);
    onEngineReady?.(engine);

    const textMask = createTextMaskSync(engine, canvas);
    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      engine.resize(parent.clientWidth, parent.clientHeight);
      canvas.style.width = parent.clientWidth + "px";
      canvas.style.height = parent.clientHeight + "px";
      textMask.sync(useGradientStore.getState());
    };

    resize();

    const resizeObserver = new ResizeObserver(resize);
    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    const handleContextLost = (e: Event) => {
      e.preventDefault();

      setContextLost(true);
      engine.stopLoop();
    };

    const handleContextRestored = () => {
      try {
        engine.initProgram();
        // initProgram dropped the text mask texture along with everything else.
        textMask.invalidate();
        resize();
        startEngineLoop();
        setContextLost(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to restore WebGL context");
      }
    };

    const frames = createFrameSource(useGradientStore.getState);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const arrive = createArrivals(engine, () => reducedMotion.matches);
    const getFrameState = () => {
      const now = performance.now();
      const frame = arrive(frames.sample(now), now);
      if (engine.isReady(frame)) stageRef.current?.setAttribute("data-arrived", "");
      return frame;
    };
    const startEngineLoop = () => {

      frames.resetClock();
      // A shader that fails to compile surfaces here, from the first frame that needs it.
      engine.startLoop(getFrameState, undefined, (err) => setError(err.message));
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        engine.stopLoop();
        return;
      }
      startEngineLoop();
    };

    canvas.addEventListener("webglcontextlost", handleContextLost);
    canvas.addEventListener("webglcontextrestored", handleContextRestored);
    // The pointer reacts while it is over the canvas, not anywhere on the page.
    const detachPointer = attachPointer(canvas, {
      setMouse: (x, y) => engine.setMouse(x, y),
      setPointerActive: active => engine.setPointerActive(active),
      triggerRipple(x, y) {
        if (useGradientStore.getState().mouseReact > 0) engine.triggerRipple(x, y);
      },
    }, { ripple: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const unsubscribe = useGradientStore.subscribe((state, prev) => {
      const resolutionChanged = state.performanceMode !== prev.performanceMode;
      if (resolutionChanged) applyPerformanceMode();
      if (resolutionChanged || state.layers !== prev.layers || state.activeLayerIndex !== prev.activeLayerIndex) {
        textMask.sync(state);
      }
    });

    if (document.visibilityState === "visible") {
      startEngineLoop();
    }

    return () => {
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      canvas.removeEventListener("webglcontextrestored", handleContextRestored);
      resizeObserver.disconnect();
      detachPointer();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      unsubscribe();
      engine.destroy();
    };
  }, [onCanvasReady, onEngineReady]);

  // Attach after engine creation and reattach if the engine is rebuilt.
  useEffect(() => {
    const engine = engineRef.current;
    const glCanvas = canvasRef.current;
    const hdrCanvas = hdrCanvasRef.current;
    if (!hdrWanted || hdrDisplay !== true || contextLost || !engine || !glCanvas || !hdrCanvas) {
      setHdrStatus("off");
      return;
    }
    return attachHdrOutput(engine, glCanvas, hdrCanvas, async signal => {
      const { createWebGPUHdrOutput } = await import("@wavr/core/webgpu-hdr-output");
      return createWebGPUHdrOutput(hdrCanvas, useGradientStore.getState().colorProfile, signal);
    });
  }, [hdrWanted, hdrDisplay, contextLost, onCanvasReady, onEngineReady]);

  // Reduced motion: pause by default
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      useGradientStore.setState({ playing: false });
    }
  }, []);

  useEffect(() => {
    if (!error) return;
    console.error("Wavr can't render: " + error);
    onUnavailable?.();
  }, [error, onUnavailable]);

  if (error) {
    return (
      <div className="relative h-full">
        {/* eslint-disable-next-line @next/next/no-img-element -- a pre-rendered thumbnail (`pnpm thumbnails`) */}
        <img src={poster} alt={alt} className="size-full object-cover" />
        <p
          role="alert"
          className="absolute bottom-(--litt-gutter) left-(--litt-gutter) mr-(--litt-gutter) max-w-[48ch] rounded-litt-control bg-litt-canvas/80 px-4 py-3 text-litt-body text-litt-fg"
        >
          This is a picture of the piece. To see it move, open it in a browser with WebGL 2 turned on.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={stageRef}
      className="relative flex-1 h-full overflow-hidden opacity-0 transition-opacity duration-1000 data-[arrived]:opacity-100 motion-reduce:duration-300"
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={alt}
        className="block"
      />
      <canvas
        ref={hdrCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden h-full w-full"
      />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-litt-canvas/80">
          <p role="status" className="text-litt-fg-muted text-litt-body">
            The graphics card reset. The piece will be back in a moment.
          </p>
        </div>
      )}
    </div>
  );
}
