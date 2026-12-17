import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONFIG,
  GradientConfig,
  compileRenderPlan,
  sceneDocumentFromGradientConfig,
} from "../src";

describe("compileRenderPlan", () => {
  it("turns layers and single-pass effects into explicit render passes", () => {
    const config = GradientConfig.parse({
      ...DEFAULT_CONFIG,
      layers: [
        DEFAULT_CONFIG.layers[0],
        {
          ...DEFAULT_CONFIG.layers[0],
          type: "plasmaOrb",
          opacity: 0.5,
          blendMode: "screen",
        },
      ],
      deband: { enabled: true, strength: 0.5 },
    });

    const plan = compileRenderPlan(sceneDocumentFromGradientConfig(config, { name: "Plan" }));

    expect(plan.passes.map((pass) => pass.id)).toEqual([
      "layer:layer-1",
      "layer:layer-2",
      "composite:layers",
      "post:deband",
      "output:screen",
    ]);
    expect(plan.resources.map((resource) => resource.id)).toContain("layer:layer-1");
    expect(plan.estimatedCost.drawPasses).toBe(5);
    expect(plan.compatibilityWarnings).toEqual([]);
  });

  it("expands real bloom into a multi-pass chain", () => {
    const config = GradientConfig.parse({
      ...DEFAULT_CONFIG,
      realBloom: { enabled: true },
    });

    const plan = compileRenderPlan(sceneDocumentFromGradientConfig(config, { name: "Bloom" }));

    expect(plan.passes.map((pass) => pass.id)).toEqual([
      "layer:layer-1",
      "post:realBloom:extract",
      "post:realBloom:blur-x",
      "post:realBloom:blur-y",
      "post:realBloom:composite",
      "output:screen",
    ]);
  });

  it("ignores unknown effect nodes until a plugin registry owns them", () => {
    const document = sceneDocumentFromGradientConfig(DEFAULT_CONFIG, { name: "Plugin" });
    document.postEffects.push({
      id: "plugin-effect",
      type: "plugin.effect",
      enabled: true,
      params: {},
    });

    const plan = compileRenderPlan(document);

    expect(plan.passes.map((pass) => pass.id)).toEqual([
      "layer:layer-1",
      "output:screen",
    ]);
  });
});
