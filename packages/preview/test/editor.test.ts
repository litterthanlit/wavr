import { afterEach, describe, expect, it, vi } from "vitest";
import { halo, inkSmoke, resonance } from "@wavr/core/presets";
import { mountWavrEditor } from "../src/editor";

describe("mountWavrEditor", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    window.history.replaceState({}, "", "/");
  });

  it("mounts, applies a preset, and returns the matching config", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const onChange = vi.fn();
    const handle = mountWavrEditor(host, { config: halo, onChange, visible: true });

    const root = document.body.querySelector("[data-wavr-editor='root']");
    expect(root?.parentElement).toBe(document.body);
    expect(root?.shadowRoot).toBeTruthy();
    const panel = root?.shadowRoot?.querySelector("[data-wavr-editor='panel']");
    expect(panel).toBeTruthy();
    expect((panel as HTMLElement).hidden).toBe(false);

    const inkSmokeBtn = root?.shadowRoot?.querySelector("[data-preset='inkSmoke']") as HTMLButtonElement;
    inkSmokeBtn.click();

    expect(handle.getConfig().layers[0]?.type).toBe("inkSmoke");
    expect(onChange).toHaveBeenCalled();
    const last = onChange.mock.calls.at(-1)?.[0];
    expect(last.layers[0].type).toBe(inkSmoke.layers[0]?.type);
    handle.destroy();
    expect(document.body.querySelector("[data-wavr-editor='root']")).toBeNull();
  });

  it("toggles the panel with the E key and the chip", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const handle = mountWavrEditor(host, { config: halo, visible: true });
    const root = document.body.querySelector("[data-wavr-editor='root']");
    const panel = root?.shadowRoot?.querySelector("[data-wavr-editor='panel']") as HTMLElement;
    const chip = root?.shadowRoot?.querySelector("[data-wavr-editor='chip']") as HTMLButtonElement;

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "e", bubbles: true }));
    expect(panel.hidden).toBe(true);
    chip.click();
    expect(panel.hidden).toBe(false);
    handle.destroy();
  });

  it("updates from outside without emitting", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const onChange = vi.fn();
    const handle = mountWavrEditor(host, { config: halo, onChange, visible: true });
    handle.update(inkSmoke);
    expect(handle.getConfig().layers[0]?.type).toBe("inkSmoke");
    expect(onChange).not.toHaveBeenCalled();
    handle.destroy();
  });

  it("only saves Sonar when disabled on Resonance and preserves the frequency", () => {
    const config = { ...resonance, layers: [...resonance.layers, ...halo.layers] };
    const onChange = vi.fn();
    const handle = mountWavrEditor(document.body, { config, onChange });
    const shadow = document.querySelector("[data-wavr-editor='root']")!.shadowRoot!;
    const sonar = shadow.querySelector<HTMLInputElement>("[data-wavr-editor='sonar-enabled']")!;
    const frequency = shadow.querySelector<HTMLInputElement>("[data-wavr-editor='complexity']")!;
    const label = shadow.querySelector<HTMLLabelElement>(`label[for="${frequency.id}"]`)!;

    expect(sonar.checked).toBe(true);
    expect(sonar.parentElement!.hidden).toBe(false);
    expect(frequency.hidden).toBe(false);
    expect(label.textContent).toBe("Wave frequency");
    sonar.click();
    expect(frequency.hidden).toBe(true);
    expect(label.hidden).toBe(true);
    expect(handle.getConfig().layers[0]?.sonarEnabled).toBe(false);
    expect(handle.getConfig().layers[1]).toEqual(halo.layers[0]);
    expect(onChange).toHaveBeenLastCalledWith(handle.getConfig());
    sonar.click();
    expect(handle.getConfig()).toStrictEqual(config);
    expect(frequency.hidden).toBe(false);
    expect(frequency.value).toBe(String(resonance.layers[0]?.complexity));
    handle.destroy();
  });

  it("syncs Sonar on load and clears it when switching to another shader", () => {
    const handle = mountWavrEditor(document.body, { config: halo });
    const shadow = document.querySelector("[data-wavr-editor='root']")!.shadowRoot!;
    const sonar = shadow.querySelector<HTMLInputElement>("[data-wavr-editor='sonar-enabled']")!;
    const type = shadow.querySelector<HTMLSelectElement>("[data-wavr-editor='type']")!;
    const complexity = shadow.querySelector<HTMLInputElement>("[data-wavr-editor='complexity']")!;

    handle.update({ layers: [{ ...resonance.layers[0]!, sonarEnabled: false }] });
    expect(sonar.checked).toBe(false);
    expect(complexity.hidden).toBe(true);
    type.value = "halo";
    type.dispatchEvent(new Event("change"));
    expect(sonar.parentElement!.hidden).toBe(true);
    expect(complexity.hidden).toBe(false);
    expect(shadow.querySelector(`label[for="${complexity.id}"]`)?.textContent).toBe("Complexity");
    expect(handle.getConfig().layers[0]).not.toHaveProperty("sonarEnabled");
    handle.destroy();
  });
});
