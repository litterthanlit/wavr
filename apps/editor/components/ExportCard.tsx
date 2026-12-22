import { useState } from "react";
import type { GradientEngine } from "@wavr/core";
import { findLook, pieceOf } from "@wavr/core/presets";
import { useGradientStore, type GradientState } from "../lib/store";
import { copyShareUrl } from "../lib/url";

const ACTIONS = {
  picture: { name: "Picture", detail: "PNG, twice the size on screen", verb: "Save", busy: "Saving…", done: "Saved" },
  video: { name: "Video", detail: "Five seconds, from this moment", verb: "Save", busy: "Recording…", done: "Saved" },
  link: { name: "Link", detail: "Opens the piece as it is now", verb: "Copy", busy: "Copying…", done: "Copied" },
  embed: { name: "Embed", detail: "An iframe for your own page", verb: "Copy", busy: "Copying…", done: "Copied" },
} as const;
type Action = keyof typeof ACTIONS;
type Outcome = { action: Action; phase: "busy" | "done" | "failed" };

const lookOf = (state: GradientState) => findLook(state.gradientType, state.colors, state.lookId);

/** What the file is called: wavr-aperture-dusk. */
function fileName(state: GradientState) {
  const look = lookOf(state);
  return ["wavr", pieceOf(look).name, look.label].join("-").toLowerCase().replace(/\W+/g, "-");
}

export default function ExportCard({
  source,
}: {
  source: () => {
    engine: GradientEngine | null;
    canvas: HTMLCanvasElement | null;
  };
}) {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  async function run(action: Action) {
    setOutcome({ action, phase: "busy" });
    const state = useGradientStore.getState();
    try {
      const { generateEmbedCode, exportPNG, exportVideo } = await import("../lib/export");
      if (action === "link") await copyShareUrl(state);
      else if (action === "embed") {
        const { encodeState } = await import("../lib/url-codec");
        const hash = encodeState(state);
        if (!hash) throw Error("This scene is too large for a link");
        await navigator.clipboard.writeText(generateEmbedCode(hash, pieceOf(lookOf(state)).alt));
      } else {
        const { canvas, engine } = source();
        if (!engine || !canvas) throw Error("Nothing has been drawn yet");
        if (action === "picture")
          await exportPNG({ canvas, frameSource: engine, scale: 2, filename: fileName(state) + ".png" });
        else await exportVideo(canvas, engine, fileName(state));
      }
      setOutcome({ action, phase: "done" });
    } catch (error) {
      console.warn("[wavr] export failed", error);
      setOutcome({ action, phase: "failed" });
    }
  }
  function row(action: Action) {
    const { name, detail, verb, busy, done } = ACTIONS[action];
    const phase = outcome?.action === action ? outcome.phase : null;
    return (
      <div className="line">
        <div>
          {name}
          <small>{detail}</small>
        </div>
        <button
          aria-label={verb + " " + name.toLowerCase()}
          disabled={outcome?.phase === "busy"}
          onClick={() => void run(action)}
        >
          {phase === "busy" ? busy : phase === "done" ? done : phase === "failed" ? "Try again" : verb}
        </button>
      </div>
    );
  }
  const said = outcome && ACTIONS[outcome.action];
  return (
    <>
      <h2>Export</h2>
      {row("picture")}
      {row("video")}
      <hr />
      {row("link")}
      {row("embed")}
      <p className="spoken" role="status">
        {said &&
          said.name +
            ": " +
            (outcome.phase === "busy" ? said.busy : outcome.phase === "done" ? said.done : "that didn't work. Try again")}
      </p>
    </>
  );
}
