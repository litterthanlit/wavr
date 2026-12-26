import { describe, expect, it } from "vitest";
import { LOOKS, PIECES, PRESET_CATALOG, findLook, pieceOf } from "@wavr/core/presets";

describe("findLook", () => {
  it.each(PRESET_CATALOG.map(({ id, config }) => [id, config.layers[0]] as const))(
    "knows %s by its id and by its colors alone",
    (id, { type, colors }) => {
      expect(findLook(type, colors, id).id).toBe(id);
      expect(findLook(type, colors).id).toBe(id);
    },
  );

  it("opens a retired look under its own name without offering it", () => {
    const gold = PRESET_CATALOG.find(({ id }) => id === "goldChrome")!.config.layers[0];
    const look = findLook(gold.type, gold.colors);
    expect([pieceOf(look).name, look.label]).toEqual(["Liquid", "Gold"]);
    expect(LOOKS.map(({ id }) => id)).not.toContain("goldChrome");
  });

  it("takes a recolored scene for the first look of its type", () => {
    expect(findLook("halo", [[0, 0, 0], [0.2, 0.9, 0.1]]).id).toBe("halo");
  });
});

it("gives the looks of a piece different names", () => {
  for (const { looks, retired } of PIECES) {
    const labels = [...looks, ...retired].map(({ label }) => label);
    expect(new Set(labels).size).toBe(labels.length);
  }
});
