"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { resolveConfig, type GradientEngine } from "@wavr/core";
import { findLook, pieceOf } from "@wavr/core/presets";
import Link from "next/link";
import Canvas from "@/components/Canvas";
import Instrument from "@/components/Instrument";
import ExportCard from "@/components/ExportCard";

import { useGradientStore, canUndo, canRedo, clearHistory } from "@/lib/store";
import { applyHashToStore, initializeUrlSync } from "@/lib/url-sync";
import { openPresetFromSearch } from "@/lib/preset-entry";
import { useRest } from "@/lib/useRest";
import "./instrument.css";
import "./tray.css";

export default function EditorPage() {
  const state = useGradientStore();
  const stage = useRef<HTMLElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const { resting, immersed, toggleImmersed } = useRest(stage, state.playing);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const engine = useRef<GradientEngine | null>(null);
  const [still, setStill] = useState(false);
  const unavailable = useCallback(() => setStill(true), []);
  const look = findLook(state.gradientType, state.colors, state.lookId);
  const piece = pieceOf(look);
  const ready = useCallback((el: HTMLCanvasElement) => {
    canvas.current = el;
  }, []);
  const initialized = useCallback((eng: GradientEngine) => {
    engine.current = eng;
  }, []);
  useEffect(() => {
    // The piece lets go of a hand that has stopped, and answers it again at the next move.
    if (resting) engine.current?.setPointerActive(false);
  }, [resting]);
  useEffect(() => {
    let alive = true;
    const { search, hash } = location;
    const initial = applyHashToStore();
    const dispose = initializeUrlSync();
    void initial.then(() => {
      if (!alive) return;
      openPresetFromSearch(search, hash);
      clearHistory();
    });
    return () => {
      alive = false;
      dispose();
    };
  }, []);
  return (
    <main
      ref={stage}
      data-theme="dark"
      data-resting={resting || undefined}
      className="h-dvh w-full overflow-hidden bg-litt-canvas [&_canvas]:touch-pinch-zoom"
    >
      <h1 className="sr-only">Wavr</h1>
      <div ref={art} className="art h-full">
        <Canvas
          alt={`${piece.name}, ${look.label}. ${piece.alt}`}
          poster={`/presets/${look.id}.webp`}
          onUnavailable={unavailable}
          onCanvasReady={ready}
          onEngineReady={initialized}
        />
      </div>
      {!still && (
        <Instrument
          brand={<Link href="/">Wavr</Link>}
          state={state}
          art={art}
          playing={state.playing}
          play={() => useGradientStore.setState({ playing: !state.playing })}
          fullScreen={{ on: immersed, toggle: toggleImmersed }}
          undo={canUndo() ? state.undo : undefined}
          redo={canRedo() ? state.redo : undefined}
          thumbnail={(id) => "/presets/" + id + ".webp"}
          change={(patch, continuous) =>
            (continuous ? state.set : state.setDiscrete)({ ...patch, lookId: look.id })
          }
          commit={state.commitSet}
          load={({ id, config }) =>
            state.loadPreset({
              ...resolveConfig(config),
              lookId: id,
              playing: state.playing,
              activeLayerIndex: 0,
            })
          }
          exportPanel={
            <ExportCard
              source={() => ({ canvas: canvas.current, engine: engine.current })}
            />
          }
        />
      )}
    </main>
  );
}
