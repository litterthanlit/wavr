import type { GradientEngine, LayerParams } from "@wavr/core";
import type { GradientState } from "./store";

type MaskTarget = Pick<GradientEngine, "updateTextMaskTexture" | "clearTextMaskTexture">;

/** The editor has one text texture, populated from the active layer. Keep the
 * scratch canvas and its GPU texture alive only while a layer uses the mask. */
export function createTextMaskSync(engine: MaskTarget, canvas: HTMLCanvasElement) {
  let scratch: HTMLCanvasElement | undefined;
  let previous: LayerParams | undefined;
  let previousRatio = 0;

  function sync({ layers, activeLayerIndex }: Pick<GradientState, "layers" | "activeLayerIndex">) {
    if (!layers.some(layer => layer.textMaskEnabled)) {
      if (scratch) engine.clearTextMaskTexture();
      scratch = undefined;
      previous = undefined;
      return;
    }

    const layer = layers[activeLayerIndex];
    const { width, height, clientWidth } = canvas;
    const ratio = clientWidth ? width / clientWidth : 1;
    if (scratch && scratch.width === width && scratch.height === height &&
        ratio === previousRatio && previous && sameText(previous, layer)) {
      previous = layer;
      return;
    }

    scratch ??= document.createElement("canvas");
    if (scratch.width !== width) scratch.width = width;
    if (scratch.height !== height) scratch.height = height;
    const ctx = scratch.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, width, height);
    if (layer.textMaskEnabled && layer.textMaskContent) {
      const size = layer.textMaskFontSize * ratio;
      ctx.fillStyle = "white";
      ctx.font = `${layer.textMaskFontWeight} ${size}px system-ui, sans-serif`;
      ctx.textBaseline = "middle";
      ctx.textAlign = layer.textMaskAlign;
      const inset = size / 2;
      const x = ctx.textAlign === "left" ? inset : ctx.textAlign === "right" ? width - inset : width / 2;
      ctx.fillText(layer.textMaskContent, x, height / 2);
    }
    engine.updateTextMaskTexture(scratch);
    previous = layer;
    previousRatio = ratio;
  }

  return { sync, invalidate() { previous = undefined; } };
}

function sameText(a: LayerParams, b: LayerParams) {
  return a.textMaskEnabled === b.textMaskEnabled &&
    a.textMaskContent === b.textMaskContent &&
    a.textMaskFontSize === b.textMaskFontSize &&
    a.textMaskFontWeight === b.textMaskFontWeight &&
    a.textMaskAlign === b.textMaskAlign;
}
