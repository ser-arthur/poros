import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const recorded = JSON.parse(readFileSync(new URL("../../../packages/engine/test/fixtures/volve-summary.json", import.meta.url), "utf8")) as Record<
  string,
  number | string
>;
const KEYS = ["p90", "p50", "p10", "mean", "sd", "deterministic"] as const;

test("the Volve case matches the engine's recorded results to 1e-9 in this browser", async ({ page }) => {
  await page.goto("/workspace");
  await expect(page.locator("[data-status=current]")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("[data-provenance]")).toContainText(`engine ${recorded.engineVersion}`);
  const values = JSON.parse((await page.locator("[data-results=hero]").getAttribute("data-values"))!) as Record<string, number>;
  for (const key of KEYS) {
    const expected = recorded[key] as number;
    expect(Math.abs(values[key] - expected) / Math.abs(expected), key).toBeLessThan(1e-9);
  }
});

test("a share link reproduces the same results in a fresh context of this browser", async ({ page, browser }) => {
  await page.goto("/workspace");
  await expect(page.locator("[data-status=current]")).toBeVisible({ timeout: 60_000 });
  await page.getByRole("textbox", { name: "Seed", exact: true }).first().fill("21");
  await page.getByRole("textbox", { name: "Runs", exact: true }).first().fill("40000");
  await expect(page.locator("[data-provenance]")).toContainText("40,000 runs, seed 21", { timeout: 60_000 });
  await page.waitForTimeout(500);
  const url = page.url();
  expect(url).toMatch(/#c1\./);
  const first = await page.locator("[data-results=hero]").getAttribute("data-values");
  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await other.goto(url);
  await expect(other.locator("[data-provenance]")).toContainText("40,000 runs, seed 21", { timeout: 60_000 });
  expect(await other.locator("[data-results=hero]").getAttribute("data-values")).toBe(first);
  await fresh.close();
});
