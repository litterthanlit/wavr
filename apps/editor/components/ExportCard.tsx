import { useState } from "react";
import { stateToConfig, type GradientEngine } from "@wavr/core";
import { useGradientStore } from "../lib/store";
import { copyShareUrl } from "../lib/url";

export default function ExportCard({
  source,
}: {
  source: () => {
    engine: GradientEngine | null;
    canvas: HTMLCanvasElement | null;
  };
}) {
  const [scale, setScale] = useState(1);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: string) {
    setBusy(true);
    setMessage("");
    const state = useGradientStore.getState();
    try {
      const { generateEmbedCode, exportPNG, exportWebM } =
        await import("../lib/export");
      if (action === "Link") await copyShareUrl(state);
      else if (action === "Embed") {
        const { encodeState } = await import("../lib/url-codec");
        const hash = encodeState(state);
        if (!hash) throw Error();
        await navigator.clipboard.writeText(generateEmbedCode(hash));
      } else if (action === "Copy") {
        const config = {
          ...stateToConfig(state),
          toneMapMode: state.toneMapMode,
          realBloomEnabled: state.realBloomEnabled,
          oklabEnabled: state.oklabEnabled,
        };
        await navigator.clipboard.writeText(
          'import { WavrGradient } from "@wavr/gradient";\n\nexport default function Background() {\n  return <WavrGradient config={' +
            JSON.stringify(config, null, 2) +
            '} style={{ position: "absolute", inset: 0 }} />;\n}',
        );
      } else {
        const { canvas, engine } = source();
        if (!engine || !canvas) throw Error();
        if (action === "PNG")
          await exportPNG({ canvas, frameSource: engine, scale });
        else {
          setMessage("Recording 5 seconds…");
          await exportWebM(canvas, engine, scale);
        }
      }
      setMessage(
        action === "PNG" || action === "WebM" ? "Downloaded" : "Copied",
      );
    } catch {
      setMessage(action + " unavailable. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const button = (name: string) => (
    <button disabled={busy} onClick={() => void run(name)}>
      {name}
    </button>
  );
  return (
    <>
      <div className="line">
        <div>
          React<small>@wavr/gradient config</small>
        </div>
        {button("Copy")}
      </div>
      <hr />
      <div className="line">
        <div>
          Embed &amp; Link<small>Shareable URL or iframe</small>
        </div>
        <div>
          {button("Link")}
          {button("Embed")}
        </div>
      </div>
      <hr />
      <div className="line">
        <div>
          Media
          <div>
            {[1, 2].map((n) => (
              <button
                key={n}
                aria-pressed={scale === n}
                onClick={() => setScale(n)}
              >
                {n}×
              </button>
            ))}
          </div>
        </div>
        <div>
          {button("PNG")}
          {button("WebM")}
        </div>
      </div>
      {message && <small role="status">{message}</small>}
    </>
  );
}
