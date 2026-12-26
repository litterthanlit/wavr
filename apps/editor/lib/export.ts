import { fitSize, type CaptureOptions } from "@wavr/core";
import { SITE_URL } from "./site";

/** `title` is what a screen reader says the frame holds. */
export function generateEmbedCode(stateHash: string, title: string): string {
  const baseUrl =
    typeof window !== "undefined" ? window.location.origin : SITE_URL;
  return `<iframe src="${baseUrl}/embed#${stateHash}" title="${title}" width="800" height="600" style="border:0;max-width:100%"></iframe>`;
}

export interface FrameSource {
  captureImageData(options?: CaptureOptions): ImageData | null;
  getElapsedTime(): number;
  getMaxCaptureSize(): number;
}

/**
 * A 2D canvas holding `frame`, in the frame's colour space: a Display P3 frame
 * stays P3 (a PNG of it carries a P3 profile), and drawing it onto an sRGB
 * canvas converts it.
 */
function imageDataToCanvas(frame: ImageData): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext("2d", { colorSpace: frame.colorSpace });
  if (!ctx) return null;
  ctx.putImageData(frame, 0, 0);
  return canvas;
}

/**
 * Render the engine's current frame into a 2D canvas. The WebGL canvas itself
 * can't be read reliably: with preserveDrawingBuffer off, its backbuffer is
 * cleared once a frame is presented, so a toBlob() from a click handler may
 * produce a blank image. Returns null if nothing has rendered yet or the
 * capture fails, so callers can fall back to reading the canvas.
 */
export function snapshotFrame(
  source: FrameSource,
  options?: CaptureOptions,
): HTMLCanvasElement | null {
  let frame: ImageData | null;
  try {
    frame = source.captureImageData(options);
  } catch (err) {
    console.warn(
      "[wavr] frame capture failed; falling back to the canvas",
      err,
    );
    return null;
  }
  return frame ? imageDataToCanvas(frame) : null;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  // Revoking synchronously can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface PngExportOptions {
  /** The live WebGL canvas; its size is the 1× export size. */
  canvas: HTMLCanvasElement;
  frameSource?: FrameSource | null;
  /** Resolution multiplier. Clamped to what the GPU can render. */
  scale?: number;
  filename?: string;
}

/** PNG size for a given scale, after clamping to the GPU's limit. */
export function pngExportSize(
  canvas: { width: number; height: number },
  scale: number,
  maxSize: number,
): { width: number; height: number } {
  return fitSize(canvas.width * scale, canvas.height * scale, maxSize);
}

export function exportPNG({
  canvas,
  frameSource,
  scale = 1,
  filename = "wavr-gradient.png",
}: PngExportOptions): Promise<void> {
  const size = frameSource
    ? pngExportSize(canvas, scale, frameSource.getMaxCaptureSize())
    : { width: canvas.width, height: canvas.height };
  const snapshot = frameSource ? snapshotFrame(frameSource, size) : null;

  // Last resort: read the WebGL canvas directly (may be blank; see snapshotFrame).
  const output = snapshot ?? document.createElement("canvas");
  if (!snapshot) {
    output.width = canvas.width;
    output.height = canvas.height;
    output.getContext("2d")?.drawImage(canvas, 0, 0);
  }

  return new Promise((resolve, reject) => {
    output.toBlob((blob) => {
      if (!blob) {
        reject(new Error("PNG encoding failed"));
        return;
      }
      downloadBlob(blob, filename);
      resolve();
    }, "image/png");
  });
}

/**
 * In order of how they treat a slow, dark gradient. Left to choose, Chromium
 * takes VP8, which turns a wall of light into 16 px blocks at any bitrate.
 */
const VIDEO_TYPES = ["video/webm;codecs=vp9", "video/mp4;codecs=avc1.640033", "video/mp4", "video/webm"];
const VIDEO_BITS_PER_SECOND = 20_000_000;
/** The recording runs in real time, so a larger picture would cost frames. */
const VIDEO_MAX_SIDE = 1920;

/** Saves five seconds from this moment on, drawn by an engine of its own so the live canvas keeps its size. */
export async function exportVideo(
  canvas: HTMLCanvasElement,
  engine: import("@wavr/core").GradientEngine,
  name: string,
) {
  const mimeType = VIDEO_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw Error("This browser records no video");
  const { GradientEngine, playClock } = await import("@wavr/core");
  const { useGradientStore } = await import("./store");
  const state = { ...useGradientStore.getState(), playing: true };
  const target = document.createElement("canvas");
  const size = pngExportSize(canvas, 1, VIDEO_MAX_SIDE);
  const renderer = new GradientEngine(target);
  let stream: MediaStream | undefined;
  let frame = 0;
  try {
    renderer.setMaxPixelRatio(1);
    renderer.resize(size.width, size.height);
    const clock = engine.getMotionClock();
    renderer.setMotionClock(clock);
    const deadline = performance.now() + 15000;
    while (!renderer.render(state)) {
      if (performance.now() > deadline) throw Error("Shader not ready");
      await new Promise(requestAnimationFrame);
    }
    stream = target.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: VIDEO_BITS_PER_SECOND });
    const chunks: Blob[] = [];
    await new Promise<void>((resolve, reject) => {
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onerror = () => reject(Error("Recording failed"));
      recorder.onstop = () =>
        chunks.length ? resolve() : reject(Error("Empty recording"));
      recorder.start();
      const start = performance.now();
      let last = start;
      function draw(now: number) {
        try {
          if (now - start >= 5000) {
            recorder.stop();
            return;
          }
          playClock(clock, Math.max(0, now - last) / 1000, state.layers);
          last = now;
          renderer.setMotionClock(clock);
          renderer.render(state);
          frame = requestAnimationFrame(draw);
        } catch (error) {
          reject(error);
        }
      }
      frame = requestAnimationFrame(draw);
    });
    const container = mimeType.split(";")[0];
    downloadBlob(new Blob(chunks, { type: container }), name + "." + container.split("/")[1]);
  } finally {
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach((t) => t.stop());
    renderer.destroy();
  }
}
