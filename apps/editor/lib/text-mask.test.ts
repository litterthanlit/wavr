import { afterEach, expect, it, vi } from "vitest";
import { createLayer } from "@wavr/core";
import { createTextMaskSync } from "./text-mask";

afterEach(() => { vi.unstubAllGlobals(); });

it("allocates only on demand and refreshes the text texture only when necessary", () => {
  const fillText = vi.fn();
  const context = { fillRect: vi.fn(), fillText };
  const createElement = vi.fn(() => ({ getContext: () => context }));
  vi.stubGlobal("document", { createElement });
  const canvas = { width: 800, height: 600, clientWidth: 400 } as HTMLCanvasElement;
  const engine = { updateTextMaskTexture: vi.fn(), clearTextMaskTexture: vi.fn() };
  const mask = createTextMaskSync(engine, canvas);
  const layer = createLayer({ textMaskEnabled: false, textMaskContent: "Light", textMaskAlign: "center" });
  const sync = (patch: Partial<typeof layer>) => mask.sync({ layers: [{ ...layer, ...patch }], activeLayerIndex: 0 });
  sync({});
  expect(createElement).not.toHaveBeenCalled();
  sync({ textMaskEnabled: true });
  expect(fillText).toHaveBeenCalledWith("Light", 400, 300);
  sync({ textMaskEnabled: true, scale: 3 });
  expect(engine.updateTextMaskTexture).toHaveBeenCalledTimes(1);
  canvas.width = 900;
  sync({ textMaskEnabled: true });
  expect(fillText).toHaveBeenLastCalledWith("Light", 450, 300);
  mask.invalidate();
  sync({ textMaskEnabled: true });
  expect(engine.updateTextMaskTexture).toHaveBeenCalledTimes(3);
  sync({});
  expect(engine.clearTextMaskTexture).toHaveBeenCalledOnce();
});
