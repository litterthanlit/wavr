import { useRef, type PointerEvent } from "react";
import { stepDecimals } from "../lib/units";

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
  display: string;
  min: number;
  max: number;
  step: number;
  onValue: (value: number) => void;
  commit: () => void;
}

export default function Knob({
  label,
  value,
  display,
  min,
  max,
  step,
  onValue,
  commit,
}: KnobProps) {
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    start: number;
  } | null>(null);
  const fraction = Math.min(1, Math.max(0, (value - min) / (max - min)));

  // Drag from the current value without jumping when the dial is grabbed.
  // Horizontal travel also lets touch users reach zero near the bottom edge.
  function begin(event: PointerEvent<HTMLInputElement>) {
    if (event.button !== 0 || drag.current) return;
    event.preventDefault();
    const input = event.currentTarget;
    input.focus({ preventScroll: true });
    input.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      start: value,
    };
  }
  function move(event: PointerEvent<HTMLInputElement>) {
    const origin = drag.current;
    if (!origin || event.pointerId !== origin.id) return;
    const pixels = origin.y - event.clientY + event.clientX - origin.x;
    const raw = origin.start + (pixels * (max - min)) / 145;
    const snapped = min + Math.round((raw - min) / step) * step;
    const next = Number(
      Math.min(max, Math.max(min, snapped)).toFixed(stepDecimals(step)),
    );
    if (next !== value) onValue(next);
  }
  function end(event: PointerEvent<HTMLInputElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    commit();
  }

  return (
    <label className="knob" title={label + " · Drag up or down"}>
      <svg viewBox="0 0 54 54" aria-hidden="true">
        <g
          transform="rotate(135 27 27)"
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
        >
          <circle
            cx="27"
            cy="27"
            r="23"
            stroke="var(--litt-line-control)"
            pathLength="100"
            strokeDasharray="75 100"
          />
          {fraction > 0 && (
            <circle
              cx="27"
              cy="27"
              r="23"
              stroke="currentColor"
              pathLength="100"
              strokeDasharray={75 * fraction + " 100"}
            />
          )}
        </g>
        <circle
          cx="27"
          cy="27"
          r="18"
          fill="var(--litt-surface-3)"
          stroke="var(--litt-line-strong)"
        />
        <line
          x1="27"
          y1="13"
          x2="27"
          y2="21"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          transform={"rotate(" + (-135 + 270 * fraction) + " 27 27)"}
        />
      </svg>
      <span>{captions[label] ?? label}</span>
      <output>{display}</output>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        aria-valuetext={display}
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onChange={(event) => onValue(event.currentTarget.valueAsNumber)}
        onKeyUp={commit}
        onBlur={commit}
      />
    </label>
  );
}
