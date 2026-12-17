import type { GradientConfig } from "./schema";
import type { PropertyCostHint, PropertySchema, PropertyValueType } from "./property-schema";

export type EffectId =
  | "realBloom"
  | "deband";

export type EffectCategory =
  | "color"
  | "blur"
  | "distort"
  | "stylize"
  | "light"
  | "interaction"
  | "utility";

export type EffectPassType = "single-pass" | "multi-pass";

export interface EffectNode {
  id: string;
  type: EffectId;
  enabled: boolean;
  params: Record<string, unknown>;
}

export interface EffectDefinition {
  id: EffectId;
  label: string;
  category: EffectCategory;
  defaultParams: Record<string, unknown>;
  properties: readonly PropertySchema[];
  passType: EffectPassType;
  compatibility: readonly string[];
}

type NumberPropertyOptions = {
  min: number;
  max: number;
  step?: number;
  animatable?: boolean;
  costHint?: PropertyCostHint;
};

function prop(
  name: string,
  label: string,
  type: PropertyValueType,
  value: unknown,
  options: Partial<PropertySchema> = {},
): PropertySchema {
  return {
    path: `params.${name}`,
    label,
    type,
    default: value,
    animatable: false,
    exposedInExport: true,
    affectsCompile: false,
    affectsLayout: false,
    ...options,
  };
}

function enabled(defaultValue = false): PropertySchema {
  return prop("enabled", "Enabled", "boolean", defaultValue, {
    affectsCompile: true,
  });
}

function number(
  name: string,
  label: string,
  value: number,
  options: NumberPropertyOptions,
): PropertySchema {
  return prop(name, label, "number", value, {
    min: options.min,
    max: options.max,
    step: options.step ?? 0.01,
    animatable: options.animatable ?? true,
    costHint: options.costHint,
  });
}

function defaultsFrom(properties: readonly PropertySchema[]): Record<string, unknown> {
  const defaults: Record<string, unknown> = {};
  for (const property of properties) {
    const key = property.path.replace(/^params\./, "");
    defaults[key] = property.default;
  }
  return defaults;
}

function defineEffect(
  definition: Omit<EffectDefinition, "defaultParams"> & {
    defaultParams?: Record<string, unknown>;
  },
): EffectDefinition {
  return {
    ...definition,
    defaultParams: definition.defaultParams ?? defaultsFrom(definition.properties),
  };
}

export const EFFECT_DEFINITIONS: readonly EffectDefinition[] = [
  defineEffect({
    id: "realBloom",
    label: "Real Bloom",
    category: "light",
    passType: "multi-pass",
    compatibility: [],
    properties: [
      enabled(),
    ],
  }),
  defineEffect({
    id: "deband",
    label: "Deband",
    category: "color",
    passType: "single-pass",
    compatibility: [],
    properties: [
      enabled(true),
      number("strength", "Strength", 1, { min: 0, max: 2 }),
    ],
  }),
] as const;

export const EFFECT_REGISTRY: Record<EffectId, EffectDefinition> = EFFECT_DEFINITIONS.reduce(
  (registry, definition) => {
    registry[definition.id] = definition;
    return registry;
  },
  {} as Record<EffectId, EffectDefinition>,
);

export function getEffectDefinition(id: EffectId): EffectDefinition {
  const definition = EFFECT_REGISTRY[id];
  if (!definition) {
    throw new Error(`Unknown Wavr effect: ${id}`);
  }
  return definition;
}

export function defaultParamsForEffect(id: EffectId): Record<string, unknown> {
  return { ...getEffectDefinition(id).defaultParams };
}

export function listAnimatableEffectPaths(id: EffectId): string[] {
  const definition = getEffectDefinition(id);
  return definition.properties
    .filter((property) => property.animatable)
    .map((property) => `effects.${definition.id}.${property.path}`);
}

export function effectNodesFromGradientConfig(config: GradientConfig): EffectNode[] {
  const record = config as unknown as Record<EffectId, Record<string, unknown> | undefined>;
  const nodes: EffectNode[] = [];

  for (const definition of EFFECT_DEFINITIONS) {
    const params = record[definition.id];
    if (!params) continue;
    nodes.push({
      id: definition.id,
      type: definition.id,
      enabled: Boolean(params.enabled),
      params: { ...params },
    });
  }

  return nodes;
}

export function applyEffectNodesToGradientConfig(
  config: GradientConfig,
  effects: readonly EffectNode[],
): GradientConfig {
  const next = { ...config } as unknown as Record<string, unknown>;

  for (const definition of EFFECT_DEFINITIONS) {
    delete next[definition.id];
  }

  for (const effect of effects) {
    if (!EFFECT_REGISTRY[effect.type]) continue;
    next[effect.type] = { ...effect.params, enabled: effect.enabled };
  }

  return next as GradientConfig;
}
