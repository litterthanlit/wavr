import type { GradientEngine, HdrOutput } from "@wavr/core";
import { setHdrStatus } from "./hdr-status";

interface Display extends HdrOutput {
  onLost: (() => void) | null;
  onRangeChange: ((extended: boolean) => void) | null;
  dispose(): void;
}

/** Keep pointer input on WebGL. Swap visible canvases only after a frame is submitted. */
export function attachHdrOutput(
  engine: Pick<GradientEngine, "setHdrOutput">,
  glCanvas: HTMLCanvasElement,
  hdrCanvas: HTMLCanvasElement,
  create: (signal: AbortSignal) => Promise<Display | null>,
) {
  const controller = new AbortController();
  const { signal } = controller;
  let output: Display | null = null;

  function detach() {
    if (!output) return;
    output.onLost = output.onRangeChange = null;
    engine.setHdrOutput(null);
    glCanvas.style.opacity = "";
    hdrCanvas.style.display = "";
    output.dispose();
    output = null;
  }

  setHdrStatus("starting");
  create(signal).then(created => {
    if (signal.aborted) {
      created?.dispose();
      return;
    }
    if (!created) {
      setHdrStatus("unsupported");
      return;
    }
    output = created;
    created.onRangeChange = extended => {
      hdrCanvas.style.display = "block";
      glCanvas.style.opacity = "0";
      setHdrStatus(extended ? "on" : "off");
    };
    // A copy can fail inside render(). Finish both tiles before redrawing SDR.
    created.onLost = () => queueMicrotask(() => {
      if (signal.aborted) return;
      detach();
      setHdrStatus("lost");
    });
    engine.setHdrOutput(created);
  }).catch(() => {
    if (signal.aborted) return;
    detach();
    setHdrStatus("unsupported");
  });

  return () => {
    controller.abort();
    detach();
    setHdrStatus("off");
  };
}
