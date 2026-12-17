import { it, expect, vi } from "vitest";
import {
  halo,
  inkSmoke,
  resonance,
  PIECES,
  LOOKS,
  PRESET_CATALOG,
} from "@wavr/core/presets";
import { mountWavrEditor } from "../src/editor";
import { act } from "preact/test-utils";

it("groups each original preset exactly once", () => {
  expect(PIECES).toHaveLength(13);
  expect(LOOKS.map((x) => x.id).sort()).toEqual(
    PRESET_CATALOG.map((x) => x.id).sort(),
  );
});
it("shares the instrument and applies changes only on request", async () => {
  const onChange = vi.fn(),
    onApply = vi.fn(),
    onPlayback = vi.fn();
  const editor = mountWavrEditor(document.body, {
    config: halo,
    onChange,
    onApply,
    onPlayback,
  });
  const shadow = document.querySelector("[data-wavr-editor=root]")!.shadowRoot!;
  const click = (selector: string) =>
    act(() => shadow.querySelector<HTMLButtonElement>(selector)!.click());
  await click("[aria-label=Pieces]");
  expect(shadow.querySelectorAll(".pieces button")).toHaveLength(13);
  await click("[data-preset=inkSmoke]");
  expect(editor.getConfig()).toEqual(inkSmoke);
  expect(onChange).toHaveBeenCalled();
  expect(onApply).not.toHaveBeenCalled();
  await click(".apply");
  expect(onApply).toHaveBeenCalledWith(inkSmoke);
  await click("[aria-label=Undo]");
  expect(editor.getConfig()).toEqual(halo);
  await click("[aria-label=Pause]");
  expect(onPlayback).toHaveBeenCalledWith(false);
  onChange.mockClear();
  editor.update(resonance);
  expect(onChange).not.toHaveBeenCalled();
  await click("[aria-label=Motion]");
  await click("[role=switch]");
  expect(editor.getConfig().layers[0].sonarEnabled).toBe(false);
  await click("[role=switch]");
  expect(editor.getConfig()).toEqual(resonance);
  editor.destroy();
  expect(document.querySelector("[data-wavr-editor=root]")).toBeNull();
});
