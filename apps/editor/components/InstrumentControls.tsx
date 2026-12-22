import {
  colorRole,
  complexitySlider,
  controlRange,
  shaderControls,
  type ShaderControlKey,
} from "../lib/shader-controls";
import { defaultFormat, percent } from "../lib/units";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { resolveConfig, type ColorProfile, type LayerParams } from "@wavr/core";
import { PIECES, findLook, pieceOf, type PresetEntry } from "@wavr/core/presets";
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

/** Held arrow keys pass over tiles without loading (and compiling) each one. */
const KEY_REST_MS = 150;

type StripProps = {
  name: string;
  className: string;
  entries: { entry: PresetEntry; label: string }[];
  active: PresetEntry | undefined;
  opensHere?: boolean;
  thumbnail: (id: string) => string;
  load: (entry: PresetEntry) => void;
  close: () => void;
};

/** A row of tiles that is one Tab stop: arrow keys move and pick, Enter keeps the choice. */
function Strip({ name, className, entries, active, opensHere, thumbnail, load, close }: StripProps) {
  const row = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const chosen = entries.findIndex(({ entry }) => entry === active);
  useEffect(() => {
    if (opensHere) {
      const tile = row.current!.querySelector<HTMLElement>('[tabindex="0"]')!;
      tile.focus({ preventScroll: true });
      tile.scrollIntoView({ block: "nearest", inline: "center" });
    }
    return () => clearTimeout(timer.current);
  }, [opensHere]);
  function move(e: KeyboardEvent<HTMLElement>, index: number) {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const last = entries.length - 1;
    const to = {
      ArrowLeft: index ? index - 1 : last,
      ArrowUp: index ? index - 1 : last,
      ArrowRight: index === last ? 0 : index + 1,
      ArrowDown: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
      Enter: index,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    clearTimeout(timer.current);
    const { entry } = entries[to];
    if (e.key === "Enter") {
      if (entry !== active) load(entry);
      close();
      return;
    }
    const tile = row.current!.children[to] as HTMLElement;
    tile.focus({ preventScroll: true });
    tile.scrollIntoView({ block: "nearest", inline: "center" });
    timer.current = setTimeout(load, KEY_REST_MS, entry);
  }
  return (
    <div
      ref={row}
      className={className}
      role="radiogroup"
      aria-label={name}
      onWheel={(e) => {
        if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY;
      }}
    >
      {entries.map(({ entry, label }, i) => (
        <button
          key={entry.id}
          data-preset={entry.id}
          role="radio"
          aria-checked={i === chosen}
          tabIndex={i === Math.max(0, chosen) ? 0 : -1}
          title={label}
          onClick={() => load(entry)}
          onKeyDown={(e) => move(e, i)}
        >
          <span
            className="thumb"
            style={{ backgroundImage: "url(" + thumbnail(entry.id) + ")" }}
          />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

export function Pieces({ state, load, thumbnail, close }: Model & { close: () => void }) {
  const active = selection(state);
  const current = pieceOf(active);
  const shared = { thumbnail, load, close };
  return (
    <>
      <Strip
        {...shared}
        name="Pieces"
        className="pieces"
        opensHere
        active={current.looks[0]}
        entries={PIECES.map((p) => ({ entry: p.looks[0], label: p.name }))}
      />
      {current.looks.length > 1 && (
        <Strip
          {...shared}
          key={current.name}
          name={"Looks of " + current.name}
          className="looks"
          active={active}
          entries={current.looks.map((l) => ({ entry: l, label: l.label }))}
        />
      )}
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
