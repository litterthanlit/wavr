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
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  onEngineReady?: (engine: GradientEngine) => void;
}

export default function Canvas({ onCanvasReady, onEngineReady }: CanvasProps) {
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

  if (error) {
    return (
      <div className="relative flex-1 h-full overflow-hidden flex items-center justify-center bg-litt-canvas">
        <div className="text-center max-w-sm px-4">
          <p className="text-litt-fg text-litt-body font-litt-title mb-2">Unable to render</p>
          <p className="text-litt-fg-subtle text-litt-small">{error}</p>
          <p className="text-litt-fg-subtle text-litt-small mt-1">
            Please use a modern browser (Chrome, Firefox, Edge, Safari 15+).
          </p>
        </div>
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
        className="block"
      />
      <canvas
        ref={hdrCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden h-full w-full"
      />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-litt-canvas/80">
          <p className="text-litt-fg-muted text-litt-body">Recovering WebGL context...</p>
        </div>
      )}
    </div>
  );
}
