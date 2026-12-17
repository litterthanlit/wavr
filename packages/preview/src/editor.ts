import { h, render, type ComponentType } from "preact";
import { resolveConfig, type GradientConfig } from "@wavr/core";
import { findLook } from "@wavr/core/presets";
import Instrument from "../../../apps/editor/components/Instrument";
import {
  cloneConfig,
  patchActiveLayer,
  shouldShowEditor,
  formatReactSnippet,
} from "./config";

declare const INSTRUMENT_CSS: string;
declare const THUMBNAILS: Record<string, string>;

export interface WavrEditorOptions {
  config: GradientConfig;
  onChange?: (config: GradientConfig) => void;
  onApply?: (config: GradientConfig) => void | Promise<void>;
  onPlayback?: (playing: boolean) => void;
  visible?: boolean;
}
export interface WavrEditorHandle {
  update(config: GradientConfig): void;
  destroy(): void;
  getConfig(): GradientConfig;
}

type Snapshot = { config: GradientConfig; lookId?: string };
export function mountWavrEditor(
  host: HTMLElement,
  options: WavrEditorOptions,
): WavrEditorHandle {
  const root = document.createElement("div");
  root.dataset.wavrEditor = "root";
  root.style.cssText =
    "position:fixed;inset:0;pointer-events:none;z-index:2147483000";
  const shadow = root.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = INSTRUMENT_CSS;
  const mount = document.createElement("div");
  shadow.append(style, mount);
  const visible = shouldShowEditor(options.visible);
  if (visible)
    host.ownerDocument.body.appendChild(root);
  let current: Snapshot = { config: cloneConfig(options.config) };
  let playing = !window.matchMedia?.("(prefers-reduced-motion: reduce)")
    .matches;
  if (visible && !playing) options.onPlayback?.(false);
  const past: Snapshot[] = [],
    future: Snapshot[] = [];
  let dragging = false,
    dead = false;
  function put(next: Snapshot) {
    current = next;
    draw();
    options.onChange?.(cloneConfig(current.config));
  }
  function change(next: Snapshot, continuous = false) {
    if (!dragging || !continuous) past.push(current);
    if (past.length > 50) past.shift();
    future.length = 0;
    dragging = continuous;
    put(next);
  }
  function travel(from: Snapshot[], to: Snapshot[]) {
    const next = from.pop();
    if (!next) return;
    dragging = false;
    to.push(current);
    put(next);
  }
  function draw() {
    if (!visible) return;
    const scene = resolveConfig(current.config);
    const layer = scene.layers[0];
    const lookId = findLook(
      layer.gradientType,
      layer.colors,
      current.lookId,
    ).id;
    const props: Parameters<typeof Instrument>[0] = {
      state: { ...scene, ...layer, lookId },
      playing,
      thumbnail: (id) => THUMBNAILS[id],
      load: (entry) =>
        change({ config: cloneConfig(entry.config), lookId: entry.id }),
      play: () => {
        playing = !playing;
        options.onPlayback?.(playing);
        draw();
      },
      change: (
        { grain, mouseReact, realBloomEnabled, ...fields },
        continuous,
      ) => {
        const config = patchActiveLayer(current.config, fields);
        if (grain !== undefined) config.grain = grain;
        if (mouseReact !== undefined) config.mouseReact = mouseReact;
        if (realBloomEnabled !== undefined)
          config.realBloomEnabled = realBloomEnabled;
        change({ config, lookId }, continuous);
      },
      commit: () => {
        dragging = false;
      },
      undo: past.length ? () => travel(past, future) : undefined,
      redo: future.length ? () => travel(future, past) : undefined,
      apply: async () => {
        if (options.onApply) await options.onApply(cloneConfig(current.config));
        else
          await navigator.clipboard.writeText(
            formatReactSnippet(current.config),
          );
      },
    };
    render(
      h(Instrument as unknown as ComponentType<typeof props>, props),
      mount,
    );
  }
  draw();
  return {
    getConfig: () => cloneConfig(current.config),
    update(config) {
      if (dead) return;
      current = { config: cloneConfig(config) };
      past.length = future.length = 0;
      dragging = false;
      draw();
    },
    destroy() {
      dead = true;
      render(null, mount);
      root.remove();
    },
  };
}
