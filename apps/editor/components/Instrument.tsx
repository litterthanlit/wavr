import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { PIECES, pieceOf } from "@wavr/core/presets";
import {
  Colors,
  Dials,
  Pieces,
  selection,
  type Model,
} from "./InstrumentControls";
import { cssColor } from "../lib/css-color";
import { randomScene } from "../lib/random-scene";

const paths = {
  Undo: "M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v2",
  Redo: "m15 5 5 5-5 5m5-5H10a6 6 0 0 0-6 6v2",
  Pause: "M9 5v14m6-14v14",
  Play: "M6 4v16l13-8Z",
  Randomize:
    "M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q3 0 5-4m4-5q2-3 4-3h3m-3-3 3 3-3 3",
  Pieces: "m6 9 6 6 6-6",
  Tune: "M4 8h16M4 16h16M9 5v6m6 2v6",
  Finish: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18v18m0-14h7m-7 5h9m-9 5h7",
  Enter: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
  Leave: "M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5",
};
function icon(name: keyof typeof paths) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "Pause" ? 3 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
type Panel = "Pieces" | "Colors" | "Tune" | "Finish" | "Export";
type Props = Model & {
  brand?: ReactNode;
  /** What the piece is drawn in. A press on it leaves a panel open while the two don't overlap. */
  art?: RefObject<HTMLElement | null>;
  playing: boolean;
  play: () => void;
  undo?: () => void;
  redo?: () => void;
  exportPanel?: ReactNode;
  fullScreen?: { on: boolean; toggle: () => void };
  apply?: () => Promise<void>;
};
export default function Instrument(props: Props) {
  const {
    state: s,
    playing,
    play,
    load,
    thumbnail,
    undo,
    redo,
    apply,
    exportPanel,
    fullScreen,
  } = props;
  const [panel, open] = useState<Panel | null>(null);
  const [status, setStatus] = useState("Apply");
  const root = useRef<HTMLDivElement>(null),
    card = useRef<HTMLDivElement>(null),
    keyboard = useRef(false);
  const look = selection(s),
    piece = pieceOf(look);
  function random() {
    load(randomScene(look));
  }
  function step(by: 1 | -1) {
    const next = PIECES.indexOf(piece) + by;
    load(PIECES[(next + PIECES.length) % PIECES.length].looks[0]);
  }
  function leave() {
    root.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
    open(null);
  }
  async function save() {
    if (!apply || status === "Applying…") return;
    open(null);
    setStatus("Applying…");
    try {
      await apply();
      setStatus("Applied");
    } catch {
      setStatus("Retry");
    }
    setTimeout(() => setStatus("Apply"), 1800);
  }
  useLayoutEffect(() => {
    if (!panel || !card.current) return;
    const anchor = root.current!.querySelector<HTMLElement>(
      '[aria-expanded="true"]',
    )!;
    const pop = card.current;
    function align() {
      const rect = anchor.getBoundingClientRect();
      pop.style.left =
        Math.max(
          12,
          Math.min(
            window.innerWidth - pop.offsetWidth - 12,
            rect.left + (rect.width - pop.offsetWidth) / 2,
          ),
        ) + "px";
    }
    align();
    // A pick aligns the card again, and must not take the focus off its tile.
    if (!pop.contains((pop.getRootNode() as Document).activeElement)) pop.focus({ preventScroll: true });
    window.addEventListener("resize", align);
    return () => window.removeEventListener("resize", align);
  }, [panel, look.id]);
  useEffect(() => {
    function outside(e: Event) {
      if (e.type === "pointerdown") keyboard.current = false;
      const path = e.composedPath();
      if (!root.current || path.includes(root.current)) return;
      const art = props.art?.current;
      const clear =
        art && card.current && art.getBoundingClientRect().bottom <= card.current.getBoundingClientRect().top;
      if (clear && path.includes(art)) return;
      open(null);
    }
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.repeat) return;
      const target = e.composedPath()[0] as HTMLElement;
      if (e.key === "Escape" && panel) {
        leave();
        return;
      }
      if (
        target.isContentEditable ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        (target.tagName === "INPUT" &&
          (target as HTMLInputElement).type !== "range")
      )
        return;
      const k = e.key.toLowerCase();
      if (e.metaKey || e.ctrlKey) {
        if (k !== "z") return;
        e.preventDefault();
        (e.shiftKey ? redo : undo)?.();
        return;
      }
      if (k === "r") random();
      // On a host page the arrows belong to the page.
      else if (!apply && target === document.body && (k === "arrowleft" || k === "arrowright"))
        step(k === "arrowleft" ? -1 : 1);
      else if (k === "e") {
        if (apply) void save();
        else open("Export");
      } else if (k === "f" && fullScreen) fullScreen.toggle();
      else if (k === "tab") keyboard.current = true;
      else if (k === " " && (target.tagName !== "BUTTON" || !keyboard.current)) {
        // A button that was clicked keeps focus. Space there means Pause, not the same click again.
        e.preventDefault();
        play();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("keydown", key);
    };
  });
  function trigger(name: Panel, children: ReactNode) {
    return (
      <button
        aria-label={name}
        aria-description={name === "Pieces" ? piece.name + " / " + look.label : undefined}
        title={name === "Pieces" ? piece.name + " / " + look.label : name}
        aria-haspopup="dialog"
        aria-expanded={panel === name}
        className={"trigger " + name}
        onClick={() => open(panel === name ? null : name)}
      >
        {children}
      </button>
    );
  }
  const transport = playing ? "Pause" : "Play";
  return (
    <div ref={root} className="instrument" data-theme="dark">
      <div className="signature">
        {props.brand ?? <span>Wavr</span>}
        <button disabled={!undo} onClick={undo} aria-label="Undo">
          {icon("Undo")}
        </button>
        <button disabled={!redo} onClick={redo} aria-label="Redo">
          {icon("Redo")}
        </button>
      </div>
      {fullScreen && (
        <button
          className="corner"
          aria-label={fullScreen.on ? "Leave full screen" : "Full screen"}
          title={(fullScreen.on ? "Leave full screen" : "Full screen") + " (F)"}
          onClick={fullScreen.toggle}
        >
          {icon(fullScreen.on ? "Leave" : "Enter")}
        </button>
      )}
      <p className="spoken" role="status">
        {piece.name}, {look.label}
      </p>
      <div className="rail litt-glass" role="group" aria-label="Instrument">
        {trigger(
          "Pieces",
          <>
            <span
              className="thumb"
              style={{ backgroundImage: "url(" + thumbnail(look.id) + ")" }}
            />
            <span>{piece.name}</span>
            {look !== piece.looks[0] && <span className="variant">/ &nbsp;{look.label}</span>}
            {icon("Pieces")}
          </>,
        )}
        <i />
        {trigger(
          "Colors",
          s.colors.map((c, i) => (
            <b
              key={i}
              style={{ backgroundColor: cssColor(c, s.colorProfile) }}
            />
          )),
        )}
        <i />
        {trigger(
          "Tune",
          <>
            <span>Tune</span>
            {icon("Tune")}
          </>,
        )}
        {trigger(
          "Finish",
          <>
            <span>Finish</span>
            {icon("Finish")}
          </>,
        )}
        <i />
        <button aria-label="Randomize" title="Randomize (R)" onClick={random}>
          {icon("Randomize")}
        </button>
        <button
          aria-label={transport}
          title={transport + " (Space)"}
          onClick={play}
        >
          {icon(transport)}
        </button>
        {apply ? (
          <button className="apply" onClick={save}>
            {status}
          </button>
        ) : (
          trigger("Export", "Export")
        )}
      </div>
      {panel && (
        <div
          className="card litt-glass"
          ref={card}
          role="dialog"
          aria-label={panel}
          tabIndex={-1}
          data-panel={panel}
        >
          {panel === "Pieces" ? (
            <Pieces {...props} close={leave} />
          ) : panel === "Colors" ? (
            <Colors key={look.id} {...props} />
          ) : panel === "Export" ? (
            exportPanel
          ) : (
            <Dials key={look.id} {...props} finish={panel === "Finish"} />
          )}
        </div>
      )}
    </div>
  );
}
