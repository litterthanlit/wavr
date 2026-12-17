// Parity test runner page. Bundled via tsup into runner.js and loaded by
// runner.html. Exposes the contract described in specs/0002-parity-harness.md §3:
//
//   window.__wavrReady   : Promise<void>    resolves after shader warmup
//   window.__wavrRender  : (config, time) => Promise<Uint8Array>  raw RGBA bytes
//
// Spec §3 said pause + setTime + rAF, then readPixels. That path is racy:
// startLoop skips render() while paused, and waiting on rAF after a presented
// frame clears the backbuffer when preserveDrawingBuffer is false — every
// fixture then hashed identically. captureFrame() is the follow-up the spec
// called out (engine.renderNow + readPixels in the same turn).
//
// __wavrReady also compiles the layer program of every gradient type (see the
// warmup loop), so it rejects if any shader fails to compile.

import { GradientEngine, resolveConfig, GRADIENT_TYPES, createGradient, type GradientConfig, type GradientHandle } from "@wavr/core";

declare global {
  interface Window {
    __wavrPointer: (configs: GradientConfig[]) => { changed: boolean; disabled: boolean; restored: boolean }[];
    __wavrReady: Promise<void>;
    __wavrSonar: () => { early: number; late: number; settled: boolean; quiet: boolean; toggled: boolean };
    __wavrRoom: (config: GradientConfig, width: number, height: number) =>
      { changed: number; seam: number; restored: boolean };
    __wavrDissolve: (config: GradientConfig, spatial: boolean) => { contrast: number; error: number; restored: boolean };
    __wavrRender: (config: GradientConfig, time: number) => Promise<Uint8Array>;
  }
}

const CANVAS_SIZE = 512;

function whenDocumentReady(): Promise<void> {
  return new Promise((resolve) => {
    if (document.readyState === "complete" || document.readyState === "interactive") {
      resolve();
      return;
    }
    document.addEventListener("DOMContentLoaded", () => resolve(), { once: true });
  });
}

function bootstrap(): Promise<{ canvas: HTMLCanvasElement; handle: GradientHandle }> {
  return new Promise((resolve, reject) => {
    try {
      const canvas = document.getElementById("wavr") as HTMLCanvasElement | null;
      if (!canvas) throw new Error("runner: #wavr canvas not found in runner.html");
      // Lock backing-store size so devicePixelRatio can't re-scale us.
      canvas.width = CANVAS_SIZE;
      canvas.height = CANVAS_SIZE;

      // Minimal valid config — gets overwritten on first __wavrRender call.
      const seed: GradientConfig = {
        layers: [
          {
            type: "lightWall",
            colors: [
              [0, 0, 0],
              [1, 1, 1],
            ],
            speed: 0,
            complexity: 1,
            distortion: 0,
          },
        ],
      };

      const handle = createGradient(canvas, seed, {
        preserveDrawingBuffer: true,
        maxPixelRatio: 1,
        onError: (err) => {
          // Surface to the page so Playwright's console capture picks it up.
          // eslint-disable-next-line no-console
          console.error("[wavr runner] engine error", err);
        },
      });
      handle.resize(CANVAS_SIZE, CANVAS_SIZE);

      resolve({ canvas, handle });
    } catch (err) {
      reject(err as Error);
    }
  });
}

const log = (msg: string): void => {
  // eslint-disable-next-line no-console
  console.log(`[wavr runner] ${msg}`);
};

const ready = (async () => {
  // Yield so the HTML parser can fire DOMContentLoaded before shader compile.
  // Synchronous compile inside the classic script blocked page.goto().
  await whenDocumentReady();
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

  log("bootstrap:start");
  const { handle } = await bootstrap();
  log("bootstrap:done");

  handle.setSpeed(0);
  handle.pause();
  log("engine:paused");

  // Layer programs compile lazily, one per gradient type, so a shader that
  // fails to compile only shows when something draws that type. Draw every
  // type once before declaring ready: captureFrame() waits for the program to
  // link and throws with the info log if it didn't, which fails __wavrReady
  // (and so the parity run) instead of surfacing mid-suite or never.
  for (const type of GRADIENT_TYPES) {
    const started = performance.now();
    handle.update({
      layers: [
        {
          type,
          colors: [
            [0, 0, 0],
            [1, 1, 1],
          ],
          speed: 0,
        },
      ],
    });
    handle.pause();
    handle.captureFrame();
    log(`warmup:${type} ${Math.round(performance.now() - started)}ms`);
  }
  log("exposing __wavrRender");

  window.__wavrRender = async (config: GradientConfig, time: number): Promise<Uint8Array> => {
    handle.update(config);
    handle.setSpeed(0);
    handle.pause();
    handle.setTime(time);
    return handle.captureFrame();
  };
})().catch((err: Error) => {
  // eslint-disable-next-line no-console
  console.error("[wavr runner] bootstrap failed", err);
  throw err;
});

window.__wavrReady = ready;

// Exercise the actual post shader and texture binding. A custom shader on two
// layers should survive a passage through a built-in room unmodified.
window.__wavrDissolve = (config, spatial) => {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 32;
  const engine = new GradientEngine(canvas);
  try {
    const state = resolveConfig(config);
    const camera = spatial ? { roomYaw: 0.43, roomPitch: -0.18, roomDepth: 1 } : {};
    const edit = { ...state, ...camera, layers: [...state.layers, ...state.layers] };
    const custom = engine.setCustomShader("return vec3(uv.x, uv.y, 0.1);");
    if (!custom.success) throw new Error(custom.error);
    const a = engine.capturePixels(edit);
    if (!engine.freezeOutgoing(edit)) throw new Error("Missing outgoing frame");
    const room = { ...state, ...camera, builtinOnly: true };
    const b = engine.capturePixels(room);
    const mid = engine.capturePixels({ ...room, outgoingWeight: 0.5 });
    engine.releaseOutgoing();
    const after = engine.capturePixels(edit);
    let error = 0;
    let contrast = 0;
    for (let i = 0; i < mid.length; i++) {
      error = Math.max(error, Math.abs(mid[i]! - (a[i]! + b[i]!) / 2));
      contrast = Math.max(contrast, Math.abs(a[i]! - b[i]!));
    }
    return { contrast, error, restored: after.every((value, i) => value === a[i]) };
  } finally {
    engine.destroy();
  }
};

// Freeze the clouds and measure the distance of the click response from
// an off-centre target. readPixels and triggerRipple both use y up.
window.__wavrSonar = () => {
  const canvas = document.createElement("canvas");
  const width = canvas.width = 288;
  const height = canvas.height = 180;
  const engine = new GradientEngine(canvas);
  try {
    const on = resolveConfig({ layers: [{ type: "resonance", speed: 0, colors: [[0, 0, 0], [1, 1, 1]] }] });
    const off = { ...on, layers: [{ ...on.layers[0]!, sonarEnabled: false }] };
    const base = engine.capturePixels(on);
    const clouds = engine.capturePixels(off);
    const same = (a: Uint8Array, b: Uint8Array) => a.every((value, i) => value === b[i]);
    const x = 0.32;
    const y = 0.68;
    const distance = () => {
      const frame = engine.capturePixels(on);
      let weighted = 0;
      let total = 0;
      for (let i = 0; i < width * height; i++) {
        const change = Math.abs(frame[4 * i]! - base[4 * i]!);
        weighted += change * Math.hypot(i % width - x * width, Math.floor(i / width) - y * height);
        total += change;
      }
      return weighted / total / height;
    };

    engine.triggerRipple(x, y);
    engine.advancePointer(0.3);
    const early = distance();
    const quiet = same(clouds, engine.capturePixels(off));
    engine.advancePointer(0.7);
    const late = distance();
    engine.advancePointer(0.7);
    return { early, late, quiet, settled: same(base, engine.capturePixels(on)), toggled: !same(base, clouds) };
  } finally {
    engine.destroy();
  }
};

// Compare at a fixed clock so only the pointer can change the frame.
window.__wavrPointer = (configs) => {
  const canvas = document.createElement("canvas");
  canvas.width = 224;
  canvas.height = 160;
  const engine = new GradientEngine(canvas);
  try {
    engine.setElapsedTime(2.4);
    return configs.map(config => {
      const state = resolveConfig({ ...config, grain: 0, mouseReact: 0.5 });
      const base = engine.capturePixels(state);
      const same = (pixels: Uint8Array) => pixels.every((v, i) => v === base[i]);
      engine.setMouse(0.63, 0.61);
      engine.settlePointer();
      const changed = !same(engine.capturePixels(state));
      const disabled = same(engine.capturePixels({ ...state, mouseReact: 0 }));
      engine.setPointerActive(false);
      engine.settlePointer();
      return { changed, disabled, restored: same(engine.capturePixels(state)) };
    });
  } finally {
    engine.destroy();
  }
};

// A complete turn must meet the first frame with no visible seam. Leaving
// Play must also clear the camera uniforms on the very next flat draw.
window.__wavrRoom = (config, width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const engine = new GradientEngine(canvas);
  try {
    const state = resolveConfig(config);
    const flat = engine.capturePixels(state);
    const look = (roomYaw: number) => engine.capturePixels({ ...state, roomYaw, roomDepth: 1 });
    const front = look(0);
    const side = look(0.33);
    const back = look(2 * Math.PI);
    const after = engine.capturePixels(state);
    let seam = 0;
    let changed = 0;
    for (let i = 0; i < front.length; i++) {
      if (Math.abs(side[i]! - front[i]!) > 8) changed++;
      seam = Math.max(seam, Math.abs(back[i]! - front[i]!));
    }
    return { changed, seam, restored: after.every((value, i) => value === flat[i]) };
  } finally {
    engine.destroy();
  }
};
