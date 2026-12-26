import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONFIG,
  GradientConfig,
  WavrSceneDocument,
  gradientConfigFromSceneDocument,
  parseSceneDocument,
  sceneDocumentFromGradientConfig,
} from "../src";

describe("WavrSceneDocument", () => {
  it("removes retired settings without dropping active or plugin effects", () => {
    const scene = sceneDocumentFromGradientConfig({ ...DEFAULT_CONFIG, realBloom: { enabled: true } });
    const parsed = parseSceneDocument({
      ...scene,
      globals: { ...scene.globals, brightness: 1.2 },
      postEffects: [
        ...scene.postEffects,
        { id: "old", type: "feedback", enabled: true, params: { decay: 0.6 } },
        { id: "plugin", type: "plugin.fx", enabled: true, params: {} },
      ],
    });
    expect(parsed.globals).toEqual(scene.globals);
    expect(parsed.postEffects.map(node => node.type)).toEqual(["realBloom", "plugin.fx"]);
  });

  it("presents a Display P3 scene on a P3 canvas, and reads it back", () => {
    const p3 = GradientConfig.parse({ ...DEFAULT_CONFIG, colorProfile: "display-p3" });
    const document = sceneDocumentFromGradientConfig(p3);
    expect(document.canvas.colorSpace).toBe("display-p3");
    expect(gradientConfigFromSceneDocument(document).colorProfile).toBe("display-p3");

    const srgb = sceneDocumentFromGradientConfig(GradientConfig.parse(DEFAULT_CONFIG));
    expect(srgb.canvas.colorSpace).toBe(DEFAULT_CONFIG.colorSpace);
    expect(gradientConfigFromSceneDocument(srgb).colorProfile).toBe("srgb");
  });

  it("carries the HDR headroom, and leaves it out of standard-range scenes", () => {
    const hdr = GradientConfig.parse({ ...DEFAULT_CONFIG, hdrHeadroom: 1.5 });
    const document = sceneDocumentFromGradientConfig(hdr);
    expect(document.globals.hdrHeadroom).toBe(1.5);
    expect(gradientConfigFromSceneDocument(document).hdrHeadroom).toBe(1.5);
    const sdr = sceneDocumentFromGradientConfig(GradientConfig.parse(DEFAULT_CONFIG));
    expect("hdrHeadroom" in sdr.globals).toBe(false);
    expect(gradientConfigFromSceneDocument(sdr).hdrHeadroom).toBe(0);
  });

  it("wraps the current GradientConfig in a canonical scene document", () => {
    const config = GradientConfig.parse({
      ...DEFAULT_CONFIG,
      realBloom: { enabled: true },
      deband: { enabled: false, strength: 1 },
    });

    const document = sceneDocumentFromGradientConfig(config, {
      name: "Hero shader",
      canvas: {
        width: 1920,
        height: 1080,
        background: "transparent",
      },
    });

    expect(() => WavrSceneDocument.parse(document)).not.toThrow();
    expect(document.version).toBe("wavr.scene.v1");
    expect(document.meta.name).toBe("Hero shader");
    expect(document.canvas.width).toBe(1920);
    expect(document.canvas.height).toBe(1080);
    expect(document.layers[0]).toMatchObject({
      id: "layer-1",
      name: "Layer 1",
      kind: "shader",
      visible: true,
      opacity: 1,
      blendMode: "normal",
      source: {
        kind: "gradient",
        gradient: config.layers[0],
      },
    });
    expect(document.postEffects.map((effect) => effect.type)).toEqual(["realBloom", "deband"]);
  });

  it("opens a saved document's retired gradient type as lightWall, with its colours", () => {
    const saved = JSON.parse(JSON.stringify(sceneDocumentFromGradientConfig(DEFAULT_CONFIG, { name: "Saved" })));
    saved.layers[0].source.gradient.type = "aurora";
    saved.globals.domainWarp = 0.3;
    expect(() => WavrSceneDocument.parse(saved)).toThrow();
    const opened = parseSceneDocument(saved);
    expect(opened.layers[0]?.source).toEqual({
      kind: "gradient",
      gradient: { ...DEFAULT_CONFIG.layers[0], type: "lightWall" },
    });
    expect(opened.globals).not.toHaveProperty("domainWarp");
  });

  it("round-trips scene documents back to GradientConfig without dropping global effects", () => {
    const config = GradientConfig.parse({
      ...DEFAULT_CONFIG,
      layers: [
        DEFAULT_CONFIG.layers[0],
        {
          ...DEFAULT_CONFIG.layers[0],
          type: "halo",
          opacity: 0.6,
          blendMode: "screen",
        },
      ],
      realBloom: { enabled: true },
    });

    const document = sceneDocumentFromGradientConfig(config, { name: "Round trip" });
    const roundTrip = gradientConfigFromSceneDocument(document);

    expect(GradientConfig.parse(roundTrip)).toEqual(config);
  });
});
