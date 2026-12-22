import {
  colorRole,
  complexitySlider,
  controlRange,
  shaderControls,
  type ShaderControlKey,
} from "../lib/shader-controls";
import { defaultFormat, percent } from "../lib/units";
import { useState } from "react";
import { resolveConfig, type ColorProfile, type LayerParams } from "@wavr/core";
import { PIECES, findLook, type PresetEntry } from "@wavr/core/presets";
import Knob from "./Knob";
import GradientBar from "./ui/GradientBar";
import { cssColor } from "../lib/css-color";
import {
  MAX_STOPS,
  insertStop,
  type Rgb,
} from "../lib/color-stops";

type Controls = Pick<
  LayerParams,
  ShaderControlKey | "colors" | "sonarEnabled" | "gradientType"
> & {
  mouseReact: number;
  grain: number;
  realBloomEnabled: boolean;
  colorProfile: ColorProfile;
  oklabEnabled: boolean;
  lookId?: string;
};
export interface Model {
  state: Controls;
  change: (patch: Partial<Controls>, continuous?: boolean) => void;
  commit: () => void;
  load: (entry: PresetEntry) => void;
  thumbnail: (id: string) => string;
}
export function selection(s: Controls) {
  return findLook(s.gradientType, s.colors, s.lookId);
}

export function Pieces({ state, load, thumbnail }: Model) {
  const active = selection(state);
  const current = PIECES.find((p) => p.looks.includes(active))!;
  function tile(
    entry: PresetEntry,
    title: string,
    selected: boolean,
    count = 1,
  ) {
    return (
      <button
        key={entry.id}
        data-preset={entry.id}
        aria-pressed={selected}
        onClick={() => load(entry)}
      >
        <span
          className="thumb"
          style={{ backgroundImage: "url(" + thumbnail(entry.id) + ")" }}
        />
        <span>
          {title}
          {count > 1 && <small>{count}</small>}
        </span>
      </button>
    );
  }
  return (
    <>
      <h2>Pieces</h2>
      <div className="pieces">
        {PIECES.map((p) =>
          tile(p.looks[0], p.name, p === current, p.looks.length),
        )}
      </div>
      <hr />
      <h2>Looks · {current.name}</h2>
      <div className="looks">
        {current.looks.map((l) => tile(l, l.label, l === active))}
      </div>
    </>
  );
}

function Hex({ color, save }: { color: string; save: (hex: string) => void }) {
  const [value, set] = useState(color);
  return (
    <input
      aria-label="Hex color"
      className="hex"
      value={value}
      maxLength={7}
      onChange={(e) => set(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={() => {
        if (/^#?[a-f0-9]{6}$/i.test(value)) save(value);
        else set(color);
      }}
    />
  );
}

function brightest(colors: Rgb[]) {
  const light = colors.map(([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b);
  return light.indexOf(Math.max(...light));
}

export function Colors({ state: s, change, commit }: Model) {
  const colors = s.colors;
  // Open on the light, not the wall: the first change should be one you can see.
  const [index, select] = useState(() => brightest(colors));
  const i = Math.min(index, colors.length - 1);
  const role = (stop: number) => colorRole(s.gradientType, stop, colors.length);
  const hex = cssColor(colors[i]).toUpperCase();
  function edit(value: string, continuous = false) {
    const n = parseInt(value.replace("#", ""), 16);
    const next = colors.slice();
    next[i] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => v / 255) as Rgb;
    change({ colors: next }, continuous);
  }
  function add() {
    const slot = Math.min(i + 1, colors.length - 1);
    const color = colors[slot].map(
      (v, j) => (v + colors[slot - 1][j]) / 2,
    ) as Rgb;
    change({ colors: insertStop(colors, slot, color) });
    select(slot);
  }
  return (
    <>
      <div className="heading">
        <h2>
          Colors <span>/ {role(i)}</span>
        </h2>
        <button
          onClick={() => {
            const original = structuredClone(selection(s).config.layers[0].colors);
            change({ colors: original });
            select(brightest(original));
          }}
        >
          Reset
        </button>
      </div>
      <GradientBar
        colors={colors}
        selected={i}
        roleForStop={role}
        onSelect={select}
        onColorsChange={(colors) => change({ colors })}
        colorProfile={s.colorProfile}
        softness={s.softness}
        oklab={s.oklabEnabled}
      />
      <div className="line">
        <input
          type="color"
          aria-label="Stop color"
          value={hex}
          onChange={(e) => edit(e.currentTarget.value, true)}
          onBlur={commit}
        />
        <Hex key={hex + i} color={hex} save={edit} />
        <button
          disabled={colors.length <= 2}
          onClick={() => {
            change({ colors: colors.filter((_, k) => k !== i) });
            select(Math.max(0, i - 1));
          }}
          aria-label="Remove stop"
        >
          −
        </button>
        <button
          disabled={colors.length >= MAX_STOPS}
          onClick={add}
          aria-label="Add stop"
        >
          +
        </button>
      </div>
    </>
  );
}

export function Dials({
  state: s,
  change,
  commit,
  finish,
}: Model & { finish: boolean }) {
  const levels = complexitySlider(s.gradientType, s.complexity);
  const look = resolveConfig(selection(s).config).layers[0];
  function knob(key: ShaderControlKey, label: string) {
    const range = controlRange(s.gradientType, key, levels.max);
    const { min, max, step, format = defaultFormat(min, max, step) } = range;
    const toDial = (value: number) =>
      key === "complexity" ? complexitySlider(s.gradientType, value).value : range.toDial?.(value) ?? value;
    const fromDial = key === "complexity" ? levels.fromSlider : range.fromDial;
    const value = toDial(s[key]);
    return (
      <Knob
        key={key}
        label={label}
        range={range}
        value={value}
        home={toDial(look[key])}
        display={format(value)}
        commit={commit}
        onValue={(next) => change({ [key]: fromDial?.(next) ?? next }, true)}
      />
    );
  }
  function slider(label: string, key: "grain" | "mouseReact") {
    const display = percent(s[key]);
    return (
      <label className="dial">
        <span>
          {label}
          <output>{display}</output>
        </span>
        <input
          aria-label={label}
          aria-valuetext={display}
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={s[key]}
          onChange={(e) =>
            change({ [key]: e.currentTarget.valueAsNumber }, true)
          }
          onPointerUp={commit}
          onPointerCancel={commit}
          onKeyUp={commit}
          onBlur={commit}
        />
      </label>
    );
  }
  function toggle(name: string, on: boolean, click: () => void) {
    return (
      <button
        className="toggle"
        role="switch"
        aria-checked={on}
        onClick={click}
      >
        {name}
        <i />
      </button>
    );
  }
  return finish ? (
    <>
      <h2>Finish</h2>
      {toggle("Bloom", s.realBloomEnabled, () =>
        change({ realBloomEnabled: !s.realBloomEnabled }),
      )}
      {slider("Grain", "grain")}
      {slider("Pointer", "mouseReact")}
    </>
  ) : (
    <>
      {shaderControls(s.gradientType, s.sonarEnabled !== false).map(
        ({ key, label }) => knob(key, label),
      )}
      {s.gradientType === "resonance" &&
        toggle("Sonar", s.sonarEnabled !== false, () =>
          change({ sonarEnabled: s.sonarEnabled === false }),
        )}
    </>
  );
}
