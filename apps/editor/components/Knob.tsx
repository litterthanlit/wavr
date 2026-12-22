import { useRef, useState, type PointerEvent } from "react";
import { dialPosition, dialValue, turnDial } from "../lib/dial";
import type { DialRange } from "../lib/shader-controls";

const captions: Record<string, string> = {
  "Panel density": "Panels",
  "Light spread": "Spread",
  "Glass blur": "Blur",
  Refraction: "Bend",
  "Core intensity": "Core",
  Turbulence: "Swirl",
  Softness: "Soft",
  "Opening width": "Width",
  "Light pools": "Pools",
  "Wave frequency": "Freq",
  "Fold density": "Folds",
  "Flare strength": "Flare",
  "Ripple density": "Ripples",
  "Strand density": "Strands",
  "Color blend": "Blend",
  "Ribbon density": "Ribbons",
  "Glow width": "Glow",
  "Ray detail": "Detail",
  "Star density": "Stars",
  "Wave density": "Waves",
};

interface KnobProps {
  label: string;
  value: number;
  /** The look's own value: marked on the arc, and where a double click returns. */
  home: number;
  display: string;
  range: DialRange;
  onValue: (value: number) => void;
  commit: () => void;
}

const START = -135;
const SWEEP = 270;

export default function Knob({ label, value, home, display, range: travel, onValue, commit }: KnobProps) {
  // A scene may open past the ends of the travel. The dial reaches that far for it, instead of jumping back at the first touch.
  const [opened] = useState(value);
  const range = { ...travel, min: Math.min(travel.min, opened), max: Math.max(travel.max, opened) };
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; position: number } | null>(null);
  const [held, hold] = useState(false);
  const position = dialPosition(value, range);
  const moved = Math.abs(value - home) >= range.step / 2;

  // The label takes the pointer and the range input only the keyboard. Were
  // the input to get touches as well, the browser's own slider would jump to
  // the finger while this one turns.
  function begin(event: PointerEvent<HTMLLabelElement>) {
    if (event.button !== 0 || drag.current) return;
    event.preventDefault();
    input.current?.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, position };
    hold(true);
  }
  function move(event: PointerEvent<HTMLLabelElement>) {
    const from = drag.current;
    if (!from || event.pointerId !== from.id) return;
    from.position = turnDial(from.position, event.clientX - from.x, event.clientY - from.y, event.shiftKey);
    from.x = event.clientX;
    from.y = event.clientY;
    const next = dialValue(from.position, range);
    if (next !== value) onValue(next);
  }
  function end(event: PointerEvent<HTMLLabelElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    hold(false);
    commit();
  }

  return (
    <label
      className="knob"
      data-held={held || undefined}
      title={label + " · Drag to turn, Shift for fine, double-click to reset"}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onDoubleClick={() => {
        onValue(home);
        commit();
      }}
    >
      <svg viewBox="0 0 54 54" aria-hidden="true">
        <g transform="rotate(135 27 27)" fill="none" strokeWidth="2.5" strokeLinecap="round">
          <circle cx="27" cy="27" r="23" stroke="var(--litt-line-control)" pathLength="100" strokeDasharray="75 100" />
          {position > 0 && (
            <circle cx="27" cy="27" r="23" stroke="currentColor" pathLength="100" strokeDasharray={75 * position + " 100"} />
          )}
        </g>
        <circle cx="27" cy="27" r="18" fill="var(--litt-surface-3)" stroke="var(--litt-line-strong)" />
        {moved && (
          <circle
            className="home"
            cx="27"
            cy="4"
            r="2"
            fill="var(--litt-surface-1)"
            stroke="currentColor"
            strokeWidth="1.2"
            transform={"rotate(" + (START + SWEEP * dialPosition(home, range)) + " 27 27)"}
          />
        )}
        <line
          x1="27"
          y1="13"
          x2="27"
          y2="21"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          transform={"rotate(" + (START + SWEEP * position) + " 27 27)"}
        />
      </svg>
      <span className="caption">
        <span>{captions[label] ?? label}</span>
        <output>{display}</output>
      </span>
      <input
        ref={input}
        type="range"
        min={range.min}
        max={range.max}
        step={range.step}
        value={value}
        aria-label={label}
        aria-valuetext={display}
        onChange={(event) => onValue(event.currentTarget.valueAsNumber)}
        onKeyUp={commit}
        onBlur={commit}
      />
    </label>
  );
}
