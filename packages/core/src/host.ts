import type { GradientEngine } from "./engine";

/** Whether the visitor asked for less motion. A piece then opens as a still. */
export function prefersStill(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export interface HostHooks {
  /** The visitor asked for less motion while the piece was running. */
  onStill?: () => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

/**
 * Runs a piece on somebody else's page. `start` starts the engine's loop. It
 * runs only while the canvas can be seen, and again after the browser has
 * taken the GPU away and given it back. Returns the function that ends it,
 * which does not destroy the engine.
 */
export function runOnPage(
  canvas: HTMLCanvasElement,
  engine: Pick<GradientEngine, "initProgram" | "stopLoop">,
  start: () => void,
  hooks: HostHooks = {},
): () => void {
  let lost = false;
  let away = false;
  let running = false;

  function settle() {
    const run = !lost && !away && document.visibilityState !== "hidden";
    if (run === running) return;
    running = run;
    if (run) start();
    else engine.stopLoop();
  }
  function onLost(event: Event) {
    // Without this the browser never gives the context back.
    event.preventDefault();
    lost = true;
    settle();
    hooks.onContextLost?.();
  }
  function onRestored() {
    engine.initProgram();
    lost = false;
    settle();
    hooks.onContextRestored?.();
  }
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  document.addEventListener("visibilitychange", settle);

  // A canvas that is in no page is somebody's texture, and is never on screen.
  const observer = typeof IntersectionObserver === "function"
    ? new IntersectionObserver(([entry]) => {
        away = canvas.isConnected && !entry.isIntersecting;
        settle();
      })
    : null;
  observer?.observe(canvas);

  const motion = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  const onMotion = () => {
    if (motion?.matches) hooks.onStill?.();
  };
  motion?.addEventListener("change", onMotion);

  settle();

  return () => {
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    document.removeEventListener("visibilitychange", settle);
    motion?.removeEventListener("change", onMotion);
    observer?.disconnect();
    engine.stopLoop();
  };
}
