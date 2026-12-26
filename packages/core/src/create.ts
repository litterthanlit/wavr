import { GradientEngine } from "./engine";
import { GradientConfig, GradientHandle, CreateGradientOptions, AnimateOptions } from "./types";
import { resolveConfig } from "./config";
import { TweenManager } from "./animate";
import { prefersStill, runOnPage } from "./host";

/**
 * Runs a gradient on `canvas`. It draws while the canvas can be seen, and it
 * opens paused for a visitor who asked for less motion; play() starts it.
 */
export function createGradient(
  canvas: HTMLCanvasElement,
  config: GradientConfig,
  options?: CreateGradientOptions,
): GradientHandle {
  let currentConfig = { ...config };
  let playing = !prefersStill();
  let state = { ...resolveConfig(currentConfig), playing };
  let destroyed = false;

  const engine = new GradientEngine(canvas, {
    preserveDrawingBuffer: options?.preserveDrawingBuffer,
    powerPreference: options?.powerPreference,
  });
  if (options?.maxPixelRatio !== undefined) {
    engine.setMaxPixelRatio(options.maxPixelRatio);
  }
  if (options?.maxFrameRate !== undefined) {
    engine.setMaxFrameRate(options.maxFrameRate);
  }
  const tweenManager = new TweenManager();

  // Timeline progress support
  let timelineDuration = 10; // default timeline length in seconds
  let timelineMode = false;

  // Start render loop with tween tick. A render error (a shader that fails to
  // compile) stops the loop and is reported through onError.
  const start = () => engine.startLoop(
    () => {
      // Tick active animations
      const tweenUpdate = tweenManager.tick(currentConfig);
      if (tweenUpdate) {
        currentConfig = { ...currentConfig, ...tweenUpdate };
        if (tweenUpdate.layers) currentConfig.layers = tweenUpdate.layers;
        state = { ...resolveConfig(currentConfig), playing };
      }
      return state;
    },
    undefined,
    options?.onError, // without one, the error is thrown from the frame callback
  );
  function setPlaying(next: boolean) {
    playing = next;
    state = { ...state, playing };
  }
  const leavePage = runOnPage(canvas, engine, start, {
    onStill: () => setPlaying(false),
    onContextLost() {
      options?.onContextLost?.();
      options?.onError?.(new Error("WebGL context lost"));
    },
    onContextRestored: options?.onContextRestored,
  });

  const handle: GradientHandle = {
    update(partial: Partial<GradientConfig>) {
      if (destroyed) return;
      currentConfig = { ...currentConfig, ...partial };
      if (partial.layers) currentConfig.layers = partial.layers;
      state = { ...resolveConfig(currentConfig), playing };
    },

    play() {
      if (destroyed) return;
      timelineMode = false;
      setPlaying(true);
    },

    pause() {
      if (destroyed) return;
      setPlaying(false);
    },

    setMouse(x: number, y: number) {
      if (destroyed) return;
      engine.setMouse(x, y);
    },

    setPointerActive(active: boolean) {
      if (destroyed) return;
      engine.setPointerActive(active);
    },

    triggerRipple(x: number, y: number) {
      if (destroyed) return;
      engine.triggerRipple(x, y);
    },

    setTime(t: number) {
      if (destroyed) return;
      engine.setElapsedTime(t);
    },

    setSpeed(multiplier: number) {
      if (destroyed) return;
      engine.setSpeedMultiplier(multiplier);
    },

    setTimelineProgress(t: number) {
      if (destroyed) return;
      // t is 0-1 normalized, maps to elapsed time
      const clamped = Math.max(0, Math.min(1, t));
      engine.setElapsedTime(clamped * timelineDuration);
    },

    animateTo(targetConfig: Partial<GradientConfig>, animOptions: AnimateOptions) {
      if (destroyed) return;
      tweenManager.animateTo(currentConfig, targetConfig, animOptions);
    },

    resize(width: number, height: number) {
      if (destroyed) return;
      engine.resize(width, height);
    },

    captureFrame() {
      if (destroyed) return new Uint8Array(0);
      return engine.capturePixels(state);
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      tweenManager.cancel();
      leavePage();
      engine.destroy();
    },
  };

  return handle;
}
