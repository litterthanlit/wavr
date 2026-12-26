import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { ColorProfile } from "@wavr/core";
import { toHsv, toRgb, type Hsv } from "../lib/color-pick";
import type { Rgb } from "../lib/color-stops";
import { cssColor } from "../lib/css-color";
import { percent } from "../lib/units";

interface ColorFieldProps {
  color: Rgb;
  profile: ColorProfile;
  onColor: (color: Rgb) => void;
  commit: () => void;
}

/** The handle stays inside the field, so its travel ends this far from each edge. */
const EDGE = 9;

const along = (at: number, start: number, length: number) => clamp((at - start - EDGE) / (length - 2 * EDGE));
const place = (at: number) => `calc(${EDGE}px + (100% - ${2 * EDGE}px) * ${at})`;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const pure = (h: number, profile: ColorProfile) => cssColor(toRgb({ h, s: 1, v: 1 }), profile);

/**
 * A field of saturation across and brightness up, over a strip of hues. It is
 * part of the panel because the browser's own picker opens over the piece.
 */
export default function ColorField({ color, profile, onColor, commit }: ColorFieldProps) {
  const [last, setLast] = useState<Hsv>();
  const hsv = toHsv(color, last);
  const saturation = useRef<HTMLInputElement>(null);
  const pointer = useRef<number | null>(null);

  function pick(patch: Partial<Hsv>) {
    const next = { ...hsv, ...patch };
    setLast(next);
    onColor(toRgb(next));
  }
  function aim(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    pick({ s: along(e.clientX, box.left, box.width), v: 1 - along(e.clientY, box.top, box.height) });
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    commit();
  }
  // Both sliders are the one handle, so an arrow moves it the way it points, whichever has the focus.
  function arrow(e: KeyboardEvent<HTMLDivElement>) {
    const by = e.shiftKey ? 0.1 : 0.01;
    const move = {
      ArrowLeft: { s: clamp(hsv.s - by) },
      ArrowRight: { s: clamp(hsv.s + by) },
      ArrowUp: { v: clamp(hsv.v + by) },
      ArrowDown: { v: clamp(hsv.v - by) },
    }[e.key];
    if (!move) return;
    e.preventDefault();
    pick(move);
  }
  const axis = (label: string, key: "s" | "v") => (
    <input
      ref={key === "s" ? saturation : undefined}
      type="range"
      aria-label={label}
      aria-valuetext={percent(hsv[key])}
      min={0}
      max={1}
      step={0.01}
      value={hsv[key]}
      onChange={(e) => pick({ [key]: e.currentTarget.valueAsNumber })}
      onKeyUp={commit}
      onBlur={commit}
    />
  );
  const hues = Array.from({ length: 13 }, (_, i) => pure((i * 30) % 360, profile));
  return (
    <div className="picker">
      <div
        className="field"
        style={{ backgroundColor: pure(hsv.h, profile) }}
        onPointerDown={(e) => {
          if (e.button !== 0 || pointer.current !== null) return;
          e.preventDefault();
          saturation.current?.focus({ preventScroll: true });
          e.currentTarget.setPointerCapture(e.pointerId);
          pointer.current = e.pointerId;
          aim(e);
        }}
        onPointerMove={aim}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onKeyDown={arrow}
      >
        {axis("Saturation", "s")}
        {axis("Brightness", "v")}
        <i
          style={{
            left: place(hsv.s),
            top: place(1 - hsv.v),
            backgroundColor: cssColor(color, profile),
          }}
        />
      </div>
      <input
        className="hue"
        type="range"
        aria-label="Hue"
        aria-valuetext={Math.round(hsv.h) + "°"}
        min={0}
        max={359}
        step={1}
        value={hsv.h}
        style={{ "--hues": "linear-gradient(90deg, " + hues.join(", ") + ")", color: pure(hsv.h, profile) } as CSSProperties}
        onChange={(e) => pick({ h: e.currentTarget.valueAsNumber })}
        onPointerUp={commit}
        onPointerCancel={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
    </div>
  );
}
