import { it, expect, vi } from "vitest";
import {
  halo,
  boneSmoke,
  resonance,
  PIECES,
  LOOKS,
  PRESET_CATALOG,
} from "@wavr/core/presets";
import { mountWavrEditor } from "../src/editor";
import { act } from "preact/test-utils";

it("puts every preset in exactly one piece", () => {
  expect(PIECES.flatMap((p) => [...p.looks, ...p.retired]).map((x) => x.id).sort()).toEqual(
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
  expect(shadow.querySelectorAll(".pieces button")).toHaveLength(PIECES.length);
  await click("[data-preset=boneSmoke]");
  expect(editor.getConfig()).toEqual(boneSmoke);
  expect(onChange).toHaveBeenCalled();
  expect(onApply).not.toHaveBeenCalled();
  await click(".apply");
  expect(onApply).toHaveBeenCalledWith(boneSmoke);
  await click("[aria-label=Undo]");
  expect(editor.getConfig()).toEqual(halo);
  await click("[aria-label=Pause]");
  expect(onPlayback).toHaveBeenCalledWith(false);
  onChange.mockClear();
  editor.update(resonance);
  expect(onChange).not.toHaveBeenCalled();
  await click("[aria-label=Tune]");
  const frequency = "input[aria-label='Wave frequency']";
  expect(shadow.querySelector(frequency)).toBeTruthy();
  await click("[role=switch]");
  expect(shadow.querySelector(frequency)).toBeNull();
  expect(editor.getConfig().layers[0].sonarEnabled).toBe(false);
  await click("[role=switch]");
  expect(editor.getConfig()).toEqual(resonance);
  editor.destroy();
  expect(document.querySelector("[data-wavr-editor=root]")).toBeNull();
});

it("offers the right controls for every look", async () => {
  const editor = mountWavrEditor(document.body, { config: halo });
  const shadow = document.querySelector("[data-wavr-editor=root]")!.shadowRoot!;
  await act(() =>
    shadow.querySelector<HTMLButtonElement>("[aria-label=Tune]")!.click(),
  );
  for (const { config } of LOOKS) {
    editor.update(config);
    const controls = Array.from(
      shadow.querySelectorAll("input[type=range]"),
      (el) => el.getAttribute("aria-label"),
    );
    expect(controls.slice(0, 2)).toEqual(["Speed", "Scale"]);
    expect(controls.length).toBeGreaterThanOrEqual(4);
    expect(controls.length).toBeLessThanOrEqual(6);
    expect(controls.includes("Core intensity"), config.layers[0].type + controls.join()).toBe(
      config.layers[0].type === "plasmaOrb",
    );
    expect(controls.includes("Glass blur")).toBe(
      config.layers[0].type === "lightWall",
    );
  }
  editor.destroy();
});
