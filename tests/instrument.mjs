// Run against a production editor with node tests/instrument.mjs [origin].
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const origin = process.argv[2] ?? "http://localhost:3000";
const dir = process.env.WAVR_SHOTS ?? "test-results/instrument";
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage(),
    errors = [];
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 200));
  });
  const click = (name) =>
      p.locator('.rail [aria-label="' + name + '"]').click(),
    key = (k) => p.keyboard.press(k),
    settled = () =>
      p.locator(".art").evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished))),
    drawn = () =>
      p.locator(".art canvas").first().evaluate((c) => [c.width, c.height]);
  for (let [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await p.goto(origin + "/editor?preset=plasmaOrb");
    await p.locator(".rail .Pieces").filter({ hasText: "Orb" }).waitFor();
    await p.waitForTimeout(2000);
    for (let name of ["Rest", "Pieces", "Colors", "Tune", "Finish", "Export"]) {
      if (name != "Rest") {
        await click(name);
        await p.locator('[data-panel="' + name + '"]').waitFor();
        await settled();
        const art = await p.locator(".art").boundingBox();
        const card = await p.locator(".card").boundingBox();
        assert.ok(art.y + art.height <= card.y, name + " covers the piece");
        assert.deepEqual(await drawn(), [width, height], "the piece is scaled, not redrawn");
      }
      assert.equal(
        await p.locator("[role=dialog]").count(),
        name === "Rest" ? 0 : 1,
      );
      assert.ok(
        await p.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll(".card,.rail")].every(
              (e) => e.scrollWidth <= e.clientWidth,
            ),
        ),
      );
      await p.screenshot({ path: dir + "/" + width + "-" + name + ".png" });
    }
    await key("Escape");
    assert.equal(await p.locator(".card").count(), 0);
    await p.mouse.click(100, 100);
    await key("Space");
    await p.locator("[aria-label=Play]").waitFor();
    await key("e");
    await p.locator("[data-panel=Export]").waitFor();
    await key("Escape");
    await click("Tune");
    async function drag(selector, delta, vertical = 0) {
      const el = p.locator(selector).first(),
        r = await el.boundingBox(),
        x = r.x + r.width / 2,
        y = r.y + r.height / 2;
      const read = () => el.evaluate((e) => e.value || e.style.backgroundColor),
        old = await read();
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + delta, y + vertical, { steps: 5 });
      await p.mouse.up();
      assert.notEqual(await read(), old);
    }
    const speed = p.locator('.knob input[aria-label="Speed"]');
    const beforeDrag = await speed.inputValue();
    await drag(".knob input", 0, -54);
    assert.ok(Number(await speed.inputValue()) > Number(beforeDrag));
    await key("Control+z");
    assert.equal(await speed.inputValue(), beforeDrag);
    await speed.press("ArrowRight");
    assert.ok(Number(await speed.inputValue()) > Number(beforeDrag));
    assert.ok(
      (await p.locator('[data-panel="Tune"]').boundingBox()).height < 115,
    );
    // The light can be touched while its dials are open.
    await p.mouse.click(width / 2, 200);
    assert.equal(await p.locator(".card").count(), 1);
    await click("Colors");
    await drag(".stop", 150);
    const hex = () => p.locator(".hex").inputValue();
    const field = await p.locator(".field").boundingBox();
    const unpicked = await hex();
    await p.mouse.move(field.x + field.width / 2, field.y + field.height / 2);
    await p.mouse.down();
    // Past the corner is the corner: the full hue.
    await p.mouse.move(field.x + field.width + 40, field.y - 40, { steps: 4 });
    await p.mouse.up();
    assert.match(await hex(), /^#(?=.*FF)(?=.*00)/);
    await key("Control+z");
    assert.equal(await hex(), unpicked, "a drag in the field is one undo step");
    await drag(".hue", 40);
    await p.locator('[aria-label="Brightness"]').press("ArrowDown");
    assert.equal(await p.locator("input[type=color]").count(), 0);
    await key("Escape");
    await key("Tab");
    assert.ok(await p.locator(".Tune:focus-visible").count());
    const selected = () => p.locator(".Pieces .thumb").getAttribute("style");
    const before = await selected();
    await key("r");
    const after = await selected();
    assert.notEqual(before, after);
    await key("Control+z");
    assert.equal(await selected(), before);
    await key("Control+Shift+z");
    assert.equal(await selected(), after);
    await click("Pieces");
    await p.locator('.pieces [data-preset="aperture"]').click();
    assert.equal(await p.locator(".looks button").count(), 4);
    await p.waitForTimeout(700);
    // The row of tiles is one Tab stop: arrows move and pick.
    await key("ArrowRight");
    await key("ArrowLeft");
    assert.equal(
      await p.evaluate(() => document.activeElement.dataset.preset),
      "aperture",
    );
    const beforeDusk = await p.evaluate(() => location.hash);
    const picture = await p.locator(".card").boundingBox();
    assert.ok(picture.height < height * 0.25, "the picker leaves the piece in view");
    await p.locator(".looks [data-preset=duskAperture]").click();
    await settled();
    await p.mouse.click(4, height / 2);
    assert.equal(await p.locator(".card").count(), 0);
    await settled();
    assert.equal((await p.locator(".art").boundingBox()).height, height);
    await p.waitForFunction(
      (old) => location.hash.startsWith("#s2.") && location.hash !== old,
      beforeDusk,
    );
    await p.reload();
    // The server renders the opening piece before hydration decodes the URL.
    await p
      .locator('.rail .Pieces[aria-description="Aperture / Dusk"]')
      .waitFor();
    await click("Pieces");
    await p
      .locator(".looks [data-preset=duskAperture][aria-checked=true]")
      .waitFor();
    console.log(width, "passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
