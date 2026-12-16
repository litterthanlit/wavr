"use client";

import { useId, useState } from "react";
import { useGradientStore } from "@/lib/store";
import type { Preset } from "@/lib/presets";
import { PRESET_GROUPS } from "@/lib/presets/groups";
import { activePreset } from "@/lib/presets/match";
import { CheckIcon } from "@/components/litt/icons";
import { cssColor } from "@/lib/css-color";

function PresetCard({ preset, selected, onLoad }: { preset: Preset; selected: boolean; onLoad: (preset: Preset) => void }) {
  // The preset's colours as a fade sit behind the picture while it loads.
  const placeholder = `linear-gradient(135deg, ${preset.data.colors!
    .map((c) => cssColor(c, preset.data.colorProfile))
    .join(", ")})`;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onLoad(preset)}
      className="litt-raised group flex min-w-0 flex-col aria-pressed:ring-2 aria-pressed:ring-litt-fg gap-1 p-1 text-left transition-colors duration-(--litt-dur-instant) ease-litt hover:bg-litt-surface-2"
    >
      <span className="relative block aspect-[4/3] w-full overflow-hidden rounded-litt-control" style={{ background: placeholder }}>
        {preset.thumbnail && (
          // eslint-disable-next-line @next/next/no-img-element -- pre-rendered, already-sized WebPs (`pnpm thumbnails`); the optimizer would only re-encode them
          <img
            src={preset.thumbnail}
            alt=""
            width={384}
            height={288}
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
      </span>
      <span className="flex w-full items-center gap-1 px-1 pb-1 text-litt-small text-litt-fg">
        <span className="min-w-0 flex-1 truncate">{preset.name}</span>
        {selected && <CheckIcon className="shrink-0" />}
      </span>
    </button>
  );
}

export default function PresetsPanel({ onEdit }: { onEdit: () => void }) {
  const id = useId();
  const selected = useGradientStore(activePreset);
  const loadPreset = useGradientStore((s) => s.loadPreset);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  const toggleCategory = (label: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-1 p-4">
      <p className="pb-2 text-litt-small text-litt-fg-muted">
        Choose a preset to apply its shader and effects.
      </p>
      {PRESET_GROUPS.map(({ label, presets }, index) => {
        if (presets.length === 0) return null;
        const isCollapsed = collapsed.has(label);
        const listId = `${id}-${index}`;

        return (
          <section key={label} aria-label={label}>
            <button
              type="button"
              onClick={() => toggleCategory(label)}
              aria-expanded={!isCollapsed}
              aria-controls={listId}
              className="flex items-center gap-2 w-full py-2 text-left"
            >
              <svg
                className={`w-3 h-3 text-litt-fg-subtle transition-transform duration-(--litt-dur-responsive) ease-litt-responsive ${
                  isCollapsed ? "" : "rotate-90"
                }`}
                viewBox="0 0 12 12"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M4 2l4 4-4 4z" />
              </svg>
              <span className="text-litt-caption font-litt-label text-litt-fg-subtle">
                {label}
              </span>
              <span className="text-litt-caption font-normal text-litt-fg-subtle ml-auto">
                {presets.length}
              </span>
            </button>

            <div id={listId} className={isCollapsed ? "hidden" : "grid grid-cols-2 gap-2 pb-3"}>
              {presets.map((preset) => (
                <PresetCard
                  key={preset.id}
                  preset={preset}
                  selected={selected === preset}
                  onLoad={(p) => {
                    if (p !== selected) loadPreset(p.data);
                    onEdit();
                  }}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
