"use client";

import { useRef, useState } from "react";
import { useGradientStore } from "@/lib/store";
import { useEditorFields } from "@/lib/useEditorFields";
import type { Keyframe, PlaybackMode } from "@/lib/timeline";
import { Button } from "@/components/litt/button";
import { PlusIcon, TrashIcon, XIcon } from "@/components/litt/icons";
import Segmented from "@/components/ui/Segmented";
import { LazySelect } from "@/components/lazy";

const MODE_OPTIONS: { value: PlaybackMode; label: string }[] = [
  { value: "loop", label: "Loop" },
  { value: "bounce", label: "Bounce" },
  { value: "once", label: "Once" },
];

const DURATION_OPTIONS = [5, 10, 20, 30].map((s) => ({ value: String(s), label: `${s}s` }));

// Playback only moves these two elements. Keep the markers and controls
// independent of the cursor, even for long, densely keyed projects.
function TimeReadout({ duration }: { duration: number }) {
  const seconds = useGradientStore(state => state.timelinePosition.toFixed(1));
  return <span className="whitespace-nowrap text-litt-caption text-litt-fg-muted tabular-nums">{seconds}s / {duration}s</span>;
}

function Playhead({ duration, seek }: { duration: number; seek: (time: number) => void }) {
  const position = useGradientStore(state => state.timelinePosition);
  return (
    <input
      type="range"
      min={0}
      max={duration}
      step={0.05}
      value={position}
      aria-label="Timeline position"
      aria-valuetext={`${position.toFixed(2)} seconds`}
      onChange={event => seek(event.currentTarget.valueAsNumber)}
      className="timeline-playhead"
    />
  );
}

function Track({ duration, frames }: { duration: number; frames: Keyframe[] }) {
  const [selected, setSelected] = useState<Keyframe | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const selectedIndex = selected ? frames.indexOf(selected) : -1;
  const { setTimelinePosition, removeKeyframe } = useGradientStore.getState();

  function remove(index: number) {
    if (index < 0) return;
    removeKeyframe(index);
    setSelected(null);
    track.current?.querySelector("input")?.focus({ preventScroll: true });
  }

  return (
    <div className="timeline-track flex items-center gap-4 border-t border-litt-line px-3">
      <div ref={track} className="relative mx-2 h-6 min-w-0 flex-1 rounded-litt-control bg-litt-surface-2">
        <Playhead duration={duration} seek={time => {
          setSelected(null);
          setTimelinePosition(time);
        }} />
        {frames.map((frame, i) => {
          const label = `Keyframe at ${frame.time.toFixed(2)} seconds`;
          return (
            <button
              type="button"
              key={frame.time}
              className="timeline-marker absolute top-1/2 grid size-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-litt-control"
              style={{ left: `${Math.min(1, frame.time / duration) * 100}%` }}
              aria-label={label}
              aria-pressed={i === selectedIndex}
              aria-keyshortcuts="Delete Backspace"
              title={`${label} · Double-click or press Delete to remove`}
              onClick={() => {
                setSelected(frame);
                setTimelinePosition(frame.time);
              }}
              onDoubleClick={() => remove(i)}
              onKeyDown={event => {
                if (event.key === "Delete" || event.key === "Backspace") {
                  event.preventDefault();
                  remove(i);
                }
              }}
            >
              <span aria-hidden className="size-2.5 rotate-45 rounded-xs bg-litt-fg" />
            </button>
          );
        })}
      </div>
      <Button
        iconOnly size="sm" variant="ghost"
        disabled={selectedIndex < 0}
        aria-label={selectedIndex < 0 ? "Remove selected keyframe" : `Remove keyframe at ${selected?.time.toFixed(2)} seconds`}
        title={selectedIndex < 0 ? "Select a keyframe to remove it" : "Remove selected keyframe"}
        onClick={() => remove(selectedIndex)}
      >
        <TrashIcon />
      </Button>
    </div>
  );
}

export default function Timeline() {
  const store = useEditorFields(
    "timelineEnabled", "timelineDuration", "timelinePlaybackMode", "keyframes",
    "addKeyframe", "setTimelineDuration", "setTimelinePlaybackMode", "toggleTimeline",
  );

  if (!store.timelineEnabled) {
    return (
      <div className="flex items-center justify-center">
        <Button size="sm" variant="ghost" icon={<PlusIcon />} onClick={store.toggleTimeline}>
          Add motion timeline
        </Button>
      </div>
    );
  }

  const { keyframes, timelineDuration, timelinePlaybackMode } = store;

  return (
    <>
      <div className="timeline-actions flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <Button iconOnly size="sm" variant="ghost" onClick={store.toggleTimeline} aria-label="Close timeline">
            <XIcon />
          </Button>
          <Button size="sm" variant="ghost" icon={<PlusIcon />} onClick={store.addKeyframe}>
            Keyframe
          </Button>
          <TimeReadout duration={timelineDuration} />
        </div>
        <div className="flex items-center gap-2">
          <div className="timeline-mode-wide w-56">
            <Segmented label="Playback" value={timelinePlaybackMode} options={MODE_OPTIONS} onChange={store.setTimelinePlaybackMode} />
          </div>
          <div className="timeline-mode-small w-28">
            <LazySelect
              aria-label="Playback mode"
              size="sm"
              value={timelinePlaybackMode}
              options={MODE_OPTIONS}
              onValueChange={(v: string) => {
                const mode = MODE_OPTIONS.find(option => option.value === v);
                if (mode) store.setTimelinePlaybackMode(mode.value);
              }}
            />
          </div>
          <div className="w-20">
            <LazySelect
              aria-label="Duration"
              size="sm"
              value={String(timelineDuration)}
              options={DURATION_OPTIONS}
              onValueChange={(v: string) => store.setTimelineDuration(Number(v))}
            />
          </div>
        </div>
      </div>
      <Track duration={timelineDuration} frames={keyframes} />
    </>
  );
}
