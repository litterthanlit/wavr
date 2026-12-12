"use client";

import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { GradientEngine, attachPointer, type EngineMetrics } from "@wavr/core";
import type { WebGPUHdrOutput } from "@wavr/core/webgpu-hdr-output";
import type { Gallery } from "@/lib/gallery";
import { useGradientStore } from "@/lib/store";
import { getEditorPerformanceSettings } from "@/lib/performance-settings";
import { applyEnginePerformanceSettings, createFrameSource, type Preview } from "@/lib/frame-state";
import { createTextMaskSync } from "@/lib/text-mask";
import { setHdrStatus } from "@/lib/hdr-status";
import { useHdrDisplay } from "@/lib/useHdrDisplay";
import { renderStatsShown, useRenderStats } from "@/lib/useRenderStats";
import Toast from "@/components/ui/Toast";

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface CanvasProps {
  gallery: Gallery;
  preview: Preview | null;
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  onEngineReady?: (engine: GradientEngine) => void;
}

export default function Canvas({ gallery, preview, onCanvasReady, onEngineReady }: CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hdrCanvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GradientEngine | null>(null);
  const hdrWanted = useGradientStore((state) => state.hdrHeadroom > 0);
  const hdrDisplay = useHdrDisplay();
  const showStats = useRenderStats();
  const [fps, setFps] = useState(0);
  const [metrics, setMetrics] = useState<EngineMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const degradedRef = useRef(false);
  const initErrorRef = useRef<string | null>(null);

  const previewRef = useRef<Preview | null>(null);
  const framesRef = useRef<ReturnType<typeof createFrameSource> | null>(null);
  const inPlay = preview !== null;
  useLayoutEffect(() => {
    if (!inPlay) return;
    const restore = engineRef.current?.beginPreview();
    return () => {
      gallery.stop();
      restore?.();
    };
  }, [inPlay, gallery]);

  useLayoutEffect(() => {
    previewRef.current = preview;
    framesRef.current?.setPreview(preview);
    gallery.resetClock();
    if (preview) engineRef.current?.resetMotionDelta();
  }, [preview, gallery]);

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
      gallery.stop();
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

    const handleFps = (newFps: number) => {
      if (renderStatsShown()) {
        setFps(newFps);
        setMetrics(engine.getMetrics());
      }

      // In auto mode the engine lowers its render scale on its own when frames
      // run late (and raises it again later). The user's settings are not
      // touched; tell them once why the picture may be softer.
      if (!degradedRef.current && engine.getRenderScale() < 1 && useGradientStore.getState().performanceMode === "auto") {
        degradedRef.current = true;
        setToastMsg("Lowered render resolution to keep playback smooth");
      }
    };

    // Gradient types compile the first time they are drawn. Frames are skipped
    // until then (the last one stays on screen); only hint at it when a
    // compile takes noticeable time.
    let compilingSince = 0;
    let compilingShown = false;
    const trackCompiling = () => {
      if (!engine.isCompiling()) {
        compilingSince = 0;
        if (compilingShown) {
          compilingShown = false;
          setCompiling(false);
        }
        return;
      }
      const now = performance.now();
      if (compilingSince === 0) compilingSince = now;
      if (!compilingShown && now - compilingSince > 300) {
        compilingShown = true;
        setCompiling(true);
      }
    };

    const frames = createFrameSource(useGradientStore.getState);
    framesRef.current = frames;
    const stage = canvas.parentElement?.parentElement;
    let overlay = 1;
    const getFrameState = () => {
      trackCompiling();
      const now = performance.now();
      const edit = frames.sample(now);
      const mode = previewRef.current;
      const frame = mode ? gallery.sample(now / 1000, edit, mode.reduced, engine) : edit;
      if (overlay !== gallery.overlay) {
        overlay = gallery.overlay;
        stage?.style.setProperty("--scene-opacity", String(overlay));
      }
      return frame;
    };

    const startEngineLoop = () => {
      gallery.resetClock();
      frames.resetClock();
      // A shader that fails to compile surfaces here, from the first frame that needs it.
      engine.startLoop(getFrameState, handleFps, (err) => setError(err.message));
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
        const mode = previewRef.current;
        if (!mode || (mode.playing && !mode.reduced)) engine.triggerRipple(x, y);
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
  }, [gallery, onCanvasReady, onEngineReady]);

  // HDR: while the scene asks for headroom and the screen can show it, frames
  // go to an extended-range WebGPU canvas laid over the WebGL one (which the
  // engine then only packs frames onto). The WebGL canvas stays in place,
  // invisible, so it keeps the layout and the pointer. Attaching and detaching
  // draw a frame at once, so the swap shows no blank frame. The effect runs
  // after the engine's own, and again whenever that rebuilds the engine.
  useEffect(() => {
    const engine = engineRef.current;
    const glCanvas = canvasRef.current;
    const hdrCanvas = hdrCanvasRef.current;
    if (!hdrWanted || hdrDisplay !== true || !engine || !glCanvas || !hdrCanvas) {
      setHdrStatus("off");
      return;
    }
    let cancelled = false;
    let output: WebGPUHdrOutput | null = null;
    const detach = () => {
      engine.setHdrOutput(null);
      glCanvas.style.opacity = "";
      hdrCanvas.style.display = "";
    };
    setHdrStatus("starting");
    import("@wavr/core/webgpu-hdr-output")
      .then(({ createWebGPUHdrOutput }) => createWebGPUHdrOutput(hdrCanvas, useGradientStore.getState().colorProfile))
      .then((created) => {
        if (cancelled) {
          created?.dispose();
          return;
        }
        if (!created) {
          setHdrStatus("unsupported");
          return;
        }
        output = created;
        created.onLost = () => {
          detach();
          setHdrStatus("lost");
        };
        engine.setHdrOutput(created);
        hdrCanvas.style.display = "block";
        glCanvas.style.opacity = "0";
        setHdrStatus("on");
      })
      .catch(() => {
        if (!cancelled) setHdrStatus("unsupported");
      });
    return () => {
      cancelled = true;
      if (output) {
        detach();
        output.dispose();
      }
    };
  }, [hdrWanted, hdrDisplay, onCanvasReady, onEngineReady]);

  // Reduced motion: pause by default
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      useGradientStore.getState().set({ playing: false });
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
    <div className="relative flex-1 h-full overflow-hidden">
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
      {compiling && !contextLost && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <p className="rounded-litt-control bg-litt-surface-1/70 px-2 py-1 text-litt-small text-litt-fg-muted">Compiling shader...</p>
        </div>
      )}
      {!inPlay && showStats && (
        <div className="absolute bottom-4 left-4 text-litt-caption font-normal tabular-nums text-litt-fg-subtle bg-litt-surface-1/70 px-2 py-1 rounded-litt-control">
          {fps} FPS
          {metrics && (
            <> · {metrics.lastCpuFrameMs.toFixed(1)}ms CPU · {metrics.framebufferCount} FBO · {formatBytes(metrics.estimatedBytes)}</>
          )}
          {metrics && metrics.renderScale < 1 && <> · {Math.round(metrics.renderScale * 100)}% res</>}
        </div>
      )}
      <Toast
        message={toastMsg ?? ""}
        visible={!inPlay && toastMsg !== null}
        onDismiss={() => setToastMsg(null)}
      />
    </div>
  );
}
