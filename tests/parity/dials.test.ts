import { test, expect } from "@playwright/test";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import type {} from "./pages/dials";

const PAGE = pathToFileURL(path.join(__dirname, "pages/dials.html")).toString();

// A shader change can quietly stop reading a parameter whose dial Tune still
// offers. Then take the dial out of lib/shader-controls.ts, or make it work.
test("every dial of every look changes something you can see", async ({ page }) => {
  await page.goto(PAGE);
  const looks = await page.evaluate(() => window.__wavrLooks);
  const dead: string[] = [];
  for (const look of looks) {
    for (const { look: name, dial, seen } of await page.evaluate((id) => window.__wavrDials(id), look)) {
      if (seen < 0.01) dead.push(`${name}: ${dial} (${(100 * seen).toFixed(1)}%)`);
    }
  }
  expect(dead).toEqual([]);
});
