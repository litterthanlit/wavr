"use client";

import { useState, useSyncExternalStore, useRef, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { usePlayMode, PlayControls } from "@/components/PlayMode";
import Canvas from "@/components/Canvas";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import MobileDrawer from "@/components/MobileDrawer";
import Timeline from "@/components/Timeline";
import {
  LazyExportModal,
  LazyShortcutsModal,
  LazyProjectsModal,
  LazyCommandPalette,
  LazyOnboarding,
  LazyToaster,
  prefetchEditorChunks,
} from "@/components/lazy";
import { Gallery } from "@/lib/gallery";
import { useGradientStore } from "@/lib/store";
import { toggleRenderStats } from "@/lib/useRenderStats";
import { applyHashToStore, initializeUrlSync, preloadUrlCodec } from "@/lib/url-sync";
import { hasSeenOnboarding } from "@/lib/onboarding";
import { useEverOpened } from "@/lib/useEverOpened";
import { GradientEngine } from "@wavr/core";
import { SIDEBAR_TABS, type SidebarTab } from "@/lib/types";
import type { SceneCapture } from "@/components/Scene3DCanvas";

// A shared link carries its state in the hash. Start fetching the decoder as
// soon as this module runs so it is ready by the time hydration applies the
// hash; without a hash the codec is only warmed later, when the browser is idle.
if (typeof window !== "undefined" && window.location.hash.length > 1) {
  preloadUrlCodec();
}

const Scene3DCanvas = dynamic(() => import("@/components/Scene3DCanvas"), {
  ssr: false,
  loading: () => null,
});

export default function EditorPage() {
  const [exportOpen, setExportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SidebarTab>("gradient");
  // Each modal's code loads the first time it opens (or earlier, on hover or
  // idle, see prefetchEditorChunks) and then stays mounted so its state survives.
  const exportMounted = useEverOpened(exportOpen);
  const shortcutsMounted = useEverOpened(shortcutsOpen);
  const projectsMounted = useEverOpened(projectsOpen);
  const paletteMounted = useEverOpened(paletteOpen);
  const [onboardingNeeded, setOnboardingNeeded] = useState(false);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const sceneCanvasElRef = useRef<HTMLCanvasElement | null>(null);
  const sceneCaptureRef = useRef<SceneCapture | null>(null);
  const engineRef = useRef<GradientEngine | null>(null);
  // Stable callbacks: Canvas and Scene3DCanvas re-run their setup effects (and
  // Scene3DCanvas clears these refs) whenever a callback identity changes, so
  // inline arrows would rebuild the WebGL engine on every page re-render, e.g.
  // each time a modal opens or the tab changes.
  const handleCanvasReady = useCallback((el: HTMLCanvasElement) => {
    canvasElRef.current = el;
  }, []);
  const handleEngineReady = useCallback((eng: GradientEngine) => {
    engineRef.current = eng;
  }, []);
  const handleSceneCanvasReady = useCallback((el: HTMLCanvasElement | null) => {
    sceneCanvasElRef.current = el;
  }, []);
  const handleSceneCaptureReady = useCallback((capture: SceneCapture | null) => {
    sceneCaptureRef.current = capture;
  }, []);
  const scene3DEnabled = useGradientStore((state) => state.scene3DEnabled);

  const getTime = useCallback(() => engineRef.current?.getElapsedTime() ?? 0, []);
  const { preview, enter, exit, toggle, toggleSpatial, stage } = usePlayMode();
  const inPlay = preview !== null;
  const [gallery] = useState(() => new Gallery());
  const showingEdit = useSyncExternalStore(gallery.subscribe, gallery.showingEdit, gallery.showingEdit);
  const toggleGallery = useCallback(() => {
    if (gallery.snapshot().phase === "error" || gallery.snapshot().phase === "off") {
      void gallery.open(useGradientStore.getState());
    } else if (!preview?.reduced) {
      gallery.toggleTour();
    }
  }, [gallery, preview?.reduced]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (inPlay) {
        if (e.key === "Escape") {
          exit();
          return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
        if (e.key.toLowerCase() === "g") toggleGallery();
        if (e.key.toLowerCase() === "v") toggleSpatial();
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          gallery.skip(e.key === "ArrowRight" ? 1 : -1);
        }
        if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          toggle();
        }
        return;
      }
      if (exportOpen || projectsOpen || shortcutsOpen) return;
      const isMeta = e.metaKey || e.ctrlKey;

      // ⌘K / Ctrl-K — open palette. Must come *before* the INPUT/SELECT/TEXTAREA
      // early-return so the palette works from inside text fields too (spec §3.5).
      if (isMeta && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (paletteOpen) return;
      const target = e.target;
      if (target instanceof Element && target.closest(
        'input, textarea, select, [contenteditable], [role="dialog"], [role="menu"], [role="listbox"]'
      )) return;

      if (isMeta && e.shiftKey && e.key === "z") {
        e.preventDefault();
        useGradientStore.getState().redo();
        return;
      }
      if (isMeta && e.key === "z") {
        e.preventDefault();
        useGradientStore.getState().undo();
        return;
      }

      if (isMeta || e.altKey || e.repeat) return;
      if (target instanceof Element && target.closest(
        'button, a, [role="switch"], [role="button"], [role="slider"], [role="tab"], [role="combobox"]'
      ) && (e.key === " " || e.key.startsWith("Arrow"))) return;
      if (e.key === "f") {
        enter();
        return;
      }
      switch (e.key) {
        case " ":
          e.preventDefault();
          useGradientStore.getState().set({
            playing: !useGradientStore.getState().playing,
          });
          break;
        case "r":
          useGradientStore.getState().randomize();
          break;
        case "e":
          setExportOpen(true);
          break;
        case "p":
          setProjectsOpen((prev) => !prev);
          break;
        case "?":
          setShortcutsOpen((prev) => !prev);
          break;
        case "s":
          if (!isMeta) toggleRenderStats();
          break;
        default: {
          const tab = SIDEBAR_TABS.find((_, i) => e.key === String(i + 1));
          if (tab) setActiveTab(tab.id);
        }
      }
    },
    [inPlay, enter, exit, toggle, toggleSpatial, gallery, toggleGallery, exportOpen, projectsOpen, paletteOpen, shortcutsOpen]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  // URL-state bridge: apply any incoming hash to the store, then install the
  // subscriber + popstate + beforeunload listeners. See apps/editor/lib/url-sync.ts.
  useEffect(() => {
    void applyHashToStore();
    const dispose = initializeUrlSync();
    // `?preset=<id>` (the landing's looks) opens on that preset once its module loads.
    const { search, hash } = window.location;
    if (search) {
      import("@/lib/preset-entry")
        .then((entry) => entry.openPresetFromSearch(search, hash))
        .catch((e) => console.info("[wavr] ?preset=: the preset module failed to load", e));
    }
    return dispose;
  }, []);

  useEffect(() => {
    if (!scene3DEnabled) {
      sceneCanvasElRef.current = null;
    }
  }, [scene3DEnabled]);

  // Warm the lazy chunks once startup has settled.
  useEffect(() => prefetchEditorChunks(), []);

  // The walkthrough only loads for first-time visitors. Deferred a frame so the
  // state update doesn't run synchronously inside the effect.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setOnboardingNeeded(!hasSeenOnboarding()));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    // Edge to edge: the canvas is the product, so it gets the whole window.
    // dvh, so a phone's browser bars don't push the timeline off screen.
    <div className="h-dvh w-full flex flex-col overflow-hidden bg-litt-canvas">
      <div className="editor-chrome" inert={inPlay}>
        <TopBar
          onPlay={enter}
          onExport={() => setExportOpen(true)}
          onShowShortcuts={() => setShortcutsOpen(true)}
          onProjects={() => setProjectsOpen(true)}
          onOpenPalette={() => setPaletteOpen(true)}
        />
      </div>
      <div className="flex flex-1 min-h-0">
        <div className="flex-1 min-w-0 flex flex-col min-h-0">
          <div className="relative flex flex-1 min-h-0">
            <div ref={stage} className="play-stage" data-play={inPlay} data-spatial={preview?.spatial} tabIndex={-1} aria-label="Shader preview">
              <Canvas
                gallery={gallery}
                preview={preview}
                onCanvasReady={handleCanvasReady}
                onEngineReady={handleEngineReady}
              />
              {scene3DEnabled && (
                <Scene3DCanvas
                  getTime={getTime}
                  previewPlaying={showingEdit ? preview?.playing : false}
                  onCanvasReady={handleSceneCanvasReady}
                  onCaptureReady={handleSceneCaptureReady}
                />
              )}
            </div>
          </div>
          <div className="editor-chrome" inert={inPlay}>
            <div className="editor-tools">
              <Timeline />
              <MobileDrawer activeTab={activeTab} onTabChange={setActiveTab} engineRef={engineRef} />
            </div>
          </div>
        </div>
        <div className="editor-chrome" inert={inPlay}>
          <Sidebar activeTab={activeTab} onTabChange={setActiveTab} engineRef={engineRef} />
        </div>
      </div>
      {exportMounted && (
        <LazyExportModal
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          canvasRef={canvasElRef}
          sceneCanvasRef={sceneCanvasElRef}
          sceneCaptureRef={sceneCaptureRef}
          engineRef={engineRef}
        />
      )}
      {shortcutsMounted && (
        <LazyShortcutsModal
          open={shortcutsOpen}
          onClose={() => setShortcutsOpen(false)}
        />
      )}
      {projectsMounted && (
        <LazyProjectsModal
          open={projectsOpen}
          onClose={() => setProjectsOpen(false)}
        />
      )}
      {paletteMounted && (
        <LazyCommandPalette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          ui={{
            openPlay: enter,
            openExport: () => setExportOpen(true),
            openProjects: () => setProjectsOpen(true),
            openShortcuts: () => setShortcutsOpen(true),
            setTab: setActiveTab,
          }}
        />
      )}
      <div className="editor-chrome" inert={inPlay}>
        {onboardingNeeded && <LazyOnboarding />}
        <LazyToaster />
      </div>
      {preview && (
        <PlayControls
          toggleSpatial={toggleSpatial}
          getTime={getTime}
          gallery={gallery}
          toggleGallery={toggleGallery}
          preview={preview}
          exit={exit}
          toggle={toggle}
          pulse={() => engineRef.current?.triggerRipple(0.5, 0.5)}
        />
      )}
    </div>
  );
}
