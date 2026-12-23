import { GradientConfig } from "../types";
import * as lightFields from "./light-fields";
import * as light from "./light";

export type PresetCategory = "lightFields" | "light";

export interface PresetEntry {
  /** Export name in @wavr/core/presets. */
  id: string;
  name: string;
  category: PresetCategory;
  config: GradientConfig;
}

/** Categories in display order, strongest first. */
export const PRESET_CATEGORIES: { id: PresetCategory; label: string }[] = [
  { id: "lightFields", label: "Light fields" },
  { id: "light", label: "Light" },
];

/** Every preset with its display name, in display order. */
export const PRESET_CATALOG: PresetEntry[] = [
  { id: "aperture", name: "Aperture", category: "lightFields", config: lightFields.aperture },
  { id: "cobaltAperture", name: "Cobalt aperture", category: "lightFields", config: lightFields.cobaltAperture },
  { id: "duskAperture", name: "Dusk aperture", category: "lightFields", config: lightFields.duskAperture },
  { id: "daylight", name: "Daylight", category: "lightFields", config: lightFields.daylight },
  { id: "ganzfeld", name: "Ganzfeld", category: "lightFields", config: lightFields.ganzfeld },
  { id: "cove", name: "Cove", category: "lightFields", config: lightFields.cove },
  { id: "emberCove", name: "Ember cove", category: "lightFields", config: lightFields.emberCove },
  { id: "chamber", name: "Chamber", category: "lightFields", config: lightFields.chamber },
  { id: "skyChamber", name: "Sky chamber", category: "lightFields", config: lightFields.skyChamber },
  { id: "resonance", name: "Resonance", category: "lightFields", config: lightFields.resonance },
  { id: "duskResonance", name: "Dusk resonance", category: "lightFields", config: lightFields.duskResonance },
  { id: "halo", name: "Halo", category: "lightFields", config: lightFields.halo },
  { id: "iceHalo", name: "Ice halo", category: "lightFields", config: lightFields.iceHalo },
  { id: "corona", name: "Corona", category: "lightFields", config: lightFields.corona },
  { id: "tungstenCorona", name: "Tungsten corona", category: "lightFields", config: lightFields.tungstenCorona },
  { id: "iceVeil", name: "Ice veil", category: "lightFields", config: lightFields.iceVeil },
  { id: "lightWall", name: "Light wall", category: "lightFields", config: lightFields.lightWall },
  { id: "lagoonWall", name: "Lagoon wall", category: "lightFields", config: lightFields.lagoonWall },
  { id: "liquidChrome", name: "Liquid chrome", category: "light", config: light.liquidChrome },
  { id: "goldChrome", name: "Gold chrome", category: "light", config: light.goldChrome },
  { id: "horizonGlow", name: "Horizon glow", category: "light", config: light.horizonGlow },
  { id: "dawnHorizon", name: "Dawn horizon", category: "light", config: light.dawnHorizon },
  { id: "iceHorizon", name: "Ice horizon", category: "light", config: light.iceHorizon },
  { id: "inkSmoke", name: "Ink smoke", category: "light", config: light.inkSmoke },
  { id: "boneSmoke", name: "Bone smoke", category: "light", config: light.boneSmoke },
  { id: "roseSmoke", name: "Rose smoke", category: "light", config: light.roseSmoke },
  { id: "plasmaOrb", name: "Orb", category: "light", config: light.plasmaOrb },
  { id: "amberOrb", name: "Amber orb", category: "light", config: light.amberOrb },
  { id: "limeOrb", name: "Lime orb", category: "light", config: light.limeOrb },
  { id: "flow", name: "Flow 1", category: "light", config: light.flow },
  { id: "flow2", name: "Flow 2", category: "light", config: light.flow2 },
  { id: "blueFlow2", name: "Blue flow 2", category: "light", config: light.blueFlow2 },
  { id: "pulse", name: "Pulse", category: "light", config: light.pulse },
  { id: "iridescentFoil", name: "Iridescent foil", category: "light", config: light.iridescentFoil },
  { id: "midnightFoil", name: "Midnight foil", category: "light", config: light.midnightFoil },
  { id: "lightLeak", name: "Light leak", category: "light", config: light.lightLeak },
  { id: "violetLeak", name: "Violet leak", category: "light", config: light.violetLeak },
];

export interface Look extends PresetEntry {
  /** Its name within the piece. */
  label: string;
}

export interface Piece {
  name: string;
  /** What someone who can't see it is told. True of every look, so it names no colour. */
  alt: string;
  /** What the piece offers, the one it opens on first. */
  looks: Look[];
  /** Looks no longer offered, which saved links still open under their own name. */
  retired: Look[];
}

function lookUp(labels: Record<string, string>): Look[] {
  return Object.entries(labels).map(([id, label]) => {
    const preset = PRESET_CATALOG.find((entry) => entry.id === id);
    if (!preset) throw new Error("Unknown Wavr look " + id);
    return { ...preset, label };
  });
}

function piece(name: string, alt: string, looks: Record<string, string>, retired: Record<string, string> = {}): Piece {
  return { name, alt, looks: lookUp(looks), retired: lookUp(retired) };
}

/** The collection, strongest first. Every preset is in it once. */
export const PIECES: Piece[] = [
  piece("Aperture", "A clean opening in a wall, with light drifting behind it.", { aperture: "Violet", daylight: "Daylight", cobaltAperture: "Cobalt", duskAperture: "Dusk" }),
  piece("Chamber", "Folds of light hang in the dark above still water, which mirrors them.", { chamber: "Copper", skyChamber: "Sky" }),
  piece("Light wall", "Lights move behind a wall of ribbed glass, which draws them into tall soft bands.", { lightWall: "Rose", lagoonWall: "Lagoon" }),
  piece("Light leak", "A glow creeps in from the side of a dark frame, as when light gets into a film camera.", { lightLeak: "Ember", violetLeak: "Violet" }),
  piece("Cove", "Light spreads in from every edge of the frame toward a quieter middle.", { cove: "Violet", emberCove: "Ember", ganzfeld: "Ganzfeld" }),
  piece("Corona", "Fine streamers of light pour outward from a dark centre.", { corona: "Blue", tungstenCorona: "Tungsten", iceVeil: "Ice veil" }),
  piece("Halo", "A thin ring of light floats in a dark room.", { halo: "Rose", iceHalo: "Ice" }),
  piece("Horizon", "Light gathers along the curved edge of a dark planet.", { horizonGlow: "Violet", dawnHorizon: "Dawn" }, { iceHorizon: "Ice" }),
  piece("Flow 1", "Broad ribbons of light stream across the dark.", { flow: "Blue" }),
  piece("Flow 2", "Soft ribbons of light drift through darkness like silk in slow water.", { flow2: "Teal", blueFlow2: "Blue" }),
  piece("Resonance", "Lit clouds open and close in slow motion.", { duskResonance: "Dusk", resonance: "Day" }),
  piece("Liquid", "Polished liquid metal folds over itself in the dark.", { liquidChrome: "Chrome" }, { goldChrome: "Gold", iridescentFoil: "Iridescent", midnightFoil: "Midnight" }),
  piece("Ink", "A plume of smoke curls through black water.", { boneSmoke: "Bone", inkSmoke: "Blue" }, { roseSmoke: "Rose" }),
  piece("Orb", "Light turns slowly inside a glass sphere.", { amberOrb: "Amber", plasmaOrb: "Violet" }, { limeOrb: "Lime" }),
  piece("Pulse", "A single light swells and fades in a dark room, like a breath.", { pulse: "Ember" }),
];

/** Every look the collection offers. */
export const LOOKS = PIECES.flatMap(({ looks }) => looks);
const EVERY_LOOK = PIECES.flatMap(({ looks, retired }) => [...looks, ...retired]);

/** The look a scene is, by id or by its colors, or the first one of its type once the colors have been changed. */
export function findLook(type: string, colors: number[][], id?: string): Look {
  const ofType = EVERY_LOOK.filter(({ config }) => config.layers[0].type === type);
  const same = (palette: number[][]) =>
    palette.length === colors.length && palette.every((c, i) => c.every((v, j) => Math.abs(v - colors[i][j]) < 0.0001));
  return (
    ofType.find((look) => look.id === id) ??
    ofType.find(({ config }) => same(config.layers[0].colors)) ??
    ofType[0] ??
    LOOKS[0]
  );
}

export function pieceOf({ id }: { id: string }): Piece {
  return PIECES.find(({ looks, retired }) => [...looks, ...retired].some((look) => look.id === id)) ?? PIECES[0];
}
