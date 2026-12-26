import { expect, it, vi } from "vitest";
import { attachHdrOutput } from "./attach-hdr-output";
import { setHdrStatus } from "./hdr-status";

vi.mock("./hdr-status", () => ({ setHdrStatus: vi.fn() }));

function setup() {
  const engine = { setHdrOutput: vi.fn() };
  const gl = { style: { opacity: "" } } as HTMLCanvasElement;
  const hdr = { style: { display: "" } } as HTMLCanvasElement;
  const output = {
    copyTile: vi.fn(), present: vi.fn(), dispose: vi.fn(),
    onRangeChange: null as null | ((extended: boolean) => void),
    onLost: null as null | (() => void),
  };
  return { gl, hdr, engine, output };
}

it("waits for submission, identifies extended frames and defers fallback until packing finishes", async () => {
  const { gl, hdr, engine, output } = setup();
  const stop = attachHdrOutput(engine, gl, hdr, async () => output);
  await Promise.resolve();
  expect(engine.setHdrOutput).toHaveBeenCalledWith(output);
  expect(gl.style.opacity).toBe("");
  output.onRangeChange!(false);
  expect(setHdrStatus).toHaveBeenLastCalledWith("off");
  expect(hdr.style.display).toBe("block");
  expect(gl.style.opacity).toBe("0");
  output.onRangeChange!(true);
  expect(setHdrStatus).toHaveBeenLastCalledWith("on");
  output.onLost!();
  expect(output.dispose).not.toHaveBeenCalled();
  await Promise.resolve();
  expect(setHdrStatus).toHaveBeenLastCalledWith("lost");
  expect(gl.style.opacity).toBe("");
  expect(hdr.style.display).toBe("");
  expect(engine.setHdrOutput).toHaveBeenLastCalledWith(null);
  stop();
  expect(output.dispose).toHaveBeenCalledOnce();
});

it("disposes a late device when the gallery closes during setup", async () => {
  const { gl, hdr, engine, output } = setup();
  let resolve!: (value: typeof output) => void;
  const pending = new Promise<typeof output>(done => { resolve = done; });
  const aborted = vi.fn();
  const stop = attachHdrOutput(engine, gl, hdr, signal => {
    signal.addEventListener("abort", aborted);
    return pending;
  });
  stop();
  resolve(output);
  await pending;
  expect(aborted).toHaveBeenCalledOnce();
  expect(engine.setHdrOutput).not.toHaveBeenCalled();
  expect(output.dispose).toHaveBeenCalledOnce();
});

it("keeps WebGL visible when extended output is unsupported", async () => {
  const { gl, hdr, engine } = setup();
  const stop = attachHdrOutput(engine, gl, hdr, async () => null);
  await Promise.resolve();
  expect(setHdrStatus).toHaveBeenLastCalledWith("unsupported");
  expect(engine.setHdrOutput).not.toHaveBeenCalled();
  expect(gl.style.opacity).toBe("");
  stop();
});
