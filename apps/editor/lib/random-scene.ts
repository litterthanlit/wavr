import { randomPalette } from "@wavr/core";
import { LOOKS, PIECES, type PresetEntry } from "@wavr/core/presets";

/** Another piece in colors nobody has seen: one of its looks, with the light turned to a new hue. */
export function randomScene(current: PresetEntry, random: () => number = Math.random): PresetEntry {
  const piece = PIECES.find(({ looks }) => looks.some(({ id }) => id === current.id));
  const others = LOOKS.filter((look) => !piece?.looks.includes(look));
  let look = others[0];
  // Two of three angles hold for most looks, so this ends in a draw or two.
  for (let tries = 0; tries < 50; tries++) {
    look = others[Math.floor(random() * others.length)];
    const [layer] = look.config.layers;
    const colors = randomPalette(layer.colors, random, look.config.colorProfile === "display-p3");
    if (colors) return { ...look, config: { ...look.config, layers: [{ ...layer, colors }] } };
  }
  return look;
}
