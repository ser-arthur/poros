import { expect, test, type Page } from "@playwright/test";

const DEMO = {
  schema: 1,
  meta: { name: "Seed nine", createdAt: "2026-10-06" },
  units: { preset: "uk" },
  inputs: {
    area: { unit: "km2", dist: { type: "lognormal", p90: 10.61, p50: 14.55, p10: 19.95 } },
    grossThickness: { unit: "m", dist: { type: "lognormal", p90: 21.59, p50: 24.85, p10: 28.6 } },
    ntg: { unit: "fraction", dist: { type: "beta", p90: 0.517, p50: 0.655, p10: 0.777 } },
    porosity: { unit: "fraction", dist: { type: "beta", p90: 0.183, p50: 0.229, p10: 0.279 } },
    sw: { unit: "fraction", dist: { type: "beta", p90: 0.224, p50: 0.345, p10: 0.483 } },
    boi: { unit: "rm3/Sm3", dist: { type: "triangular", min: 1, mode: 1.1, max: 1.2 } },
  },
  correlations: [
    { a: "porosity", b: "sw", spearman: -0.5 },
    { a: "ntg", b: "porosity", spearman: 0.4 },
    { a: "ntg", b: "sw", spearman: -0.3 },
  ],
  simulation: { runs: 20000, seed: 9, sampling: "lhs" },
};

async function settled(page: Page) {
  await expect(page.locator("[data-status=current]")).toBeVisible();
}

test("the main navigation reaches every page and marks the current one", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Workspace" })).toHaveAttribute("aria-current", "page");
  for (const [name, path, heading] of [
    ["Compare", "/compare", "Compare scenarios"],
    ["Benchmarks", "/benchmarks", "Benchmarks"],
    ["Methods", "/methods", "Methods"],
  ]) {
    await nav.getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(nav.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
  }
});

test("a saved case sits beside the current one in Compare", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".toast")).toHaveText("Saved to Compare. Two places left.");
  await expect(page.locator(".toast")).toHaveAttribute("data-tone", "good");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".toast")).toHaveText("Compare already holds this exact case.");
  await expect(page.locator(".toast")).toHaveAttribute("data-tone", "info");
  await page.getByRole("radio", { name: "Monte Carlo" }).first().click();
  await expect(page.getByRole("button", { name: "Run", exact: true })).toBeEnabled();
  await page.waitForTimeout(600);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Compare" }).click();
  const rows = page.locator("[data-compare-table] tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1).locator("td").nth(3)).toBeVisible({ timeout: 60_000 });
  await expect(rows.nth(0).locator("td").nth(5)).toHaveText("current");
  await expect(rows.nth(1).locator("td").last()).toHaveText("Sampling");
  await expect(page.locator("[data-summary]")).toContainText("P10/P90 runs from");
  await expect(page.locator("[data-chart=compare-exceedance] path[data-series]")).toHaveCount(2);
  await page.getByRole("button", { name: "Remove EG556N demo field" }).click();
  await expect(rows).toHaveCount(1);
  await expect(page.locator("[data-summary]")).toContainText("Save cases from the workspace");
});

test("a case file adds a scenario and a broken one is refused", async ({ page }) => {
  await page.goto("/compare");
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({ name: "seed-nine.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(DEMO)) });
  await expect(page.locator(".toast")).toHaveText("Saved to Compare. Two places left.");
  await expect(page.locator("[data-scenario=saved]")).toContainText("Seed nine");
  await expect(page.locator("[data-compare-table] tbody tr").nth(1).locator("td").last()).toHaveText("Runs and seed", { timeout: 60_000 });
  await input.setInputFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from('{"schema": 1}') });
  await expect(page.locator(".toast")).toContainText("broken.json could not be read");
  await expect(page.locator(".toast")).toHaveAttribute("data-tone", "error");
});

test("all ten benchmarks run live and return their expected verdicts", async ({ page }) => {
  await page.goto("/benchmarks");
  const status = page.locator("[data-benchmark-status=done]");
  await expect(status).toBeVisible({ timeout: 80_000 });
  await expect(status).toContainText("10 of 10 fixtures return their expected verdicts: 24 checks pass, 4 disagree with their publications and 0 fail.");
  await expect(page.locator("[data-benchmark-table] tbody tr")).toHaveCount(10);
  await expect(page.locator("[data-detail=T4-THANDER] [data-evidence]")).toContainText("−90.96 MMbbl");
  await page.getByRole("button", { name: /^Published/ }).click();
  await expect(page.locator("[data-benchmark-table] tbody tr")).toHaveCount(4);
  await page.getByRole("button", { name: "Show the details of T4-KOSOVA" }).click();
  const detail = page.locator("[data-detail=T4-KOSOVA]");
  await expect(detail.getByRole("heading", { level: 2 })).toContainText("T4-KOSOVA");
  await expect(detail).toContainText("the density warning fires");
  await expect(detail.locator("[data-chart=benchmark-comparison] svg[role=img]")).toBeVisible();
  await expect(page.locator("[data-fixture=T4-KOSOVA]")).toContainText("density warning fired, as expected");
});

test("Methods lists every section and the long form of every term", async ({ page }) => {
  await page.goto("/methods");
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(12);
  await expect(page.locator("[data-term]")).toHaveCount(14);
  await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Statistics" }).click();
  await expect(page).toHaveURL(/#statistics$/);
});

test.describe("at phone width", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  for (const path of ["/compare", "/benchmarks", "/methods"]) {
    test(`${path} never scrolls sideways`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForTimeout(1_500);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBe(0);
    });
  }
});

async function layoutShift(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let total = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
            if (!entry.hadRecentInput) total += entry.value;
          }
        }).observe({ type: "layout-shift", buffered: true });
        setTimeout(() => resolve(total), 300);
      }),
  );
}

for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 412, height: 823 },
]) {
  test(`the workspace, Compare and the report hold their layout while results arrive, ${viewport.width} px wide`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.locator("[data-status=current]")).toBeVisible({ timeout: 60_000 });
    expect(await layoutShift(page)).toBeLessThan(0.05);
    await page.goto("/compare");
    await expect(page.locator("[data-compare-table] tbody tr").first().locator("td").nth(3)).toBeVisible({ timeout: 60_000 });
    expect(await layoutShift(page)).toBeLessThan(0.05);
    await page.goto("/report");
    await expect(page.locator("[data-report=ready]")).toBeVisible({ timeout: 60_000 });
    expect(await layoutShift(page)).toBeLessThan(0.05);
  });
}
