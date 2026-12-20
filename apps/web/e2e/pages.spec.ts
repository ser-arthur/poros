import { expect, test, type Page } from "@playwright/test";

const DEMO = {
  schema: 1,
  meta: { name: "Seed nine", createdAt: "2026-10-06" },
  units: { preset: "norway" },
  inputs: {
    area: { unit: "km2", dist: { type: "lognormal", p90: 4.5, p50: 5.2, p10: 6 } },
    grossThickness: { unit: "m", dist: { type: "pert", min: 18, mode: 27, max: 36 } },
    ntg: { unit: "fraction", dist: { type: "pert", min: 0.9, mode: 0.93, max: 0.96 } },
    porosity: { unit: "fraction", dist: { type: "pert", min: 0.2, mode: 0.22, max: 0.25 } },
    sw: { unit: "fraction", dist: { type: "pert", min: 0.16, mode: 0.18, max: 0.2 } },
    boi: { unit: "rm3/Sm3", dist: { type: "pert", min: 1.38, mode: 1.45, max: 1.5 } },
  },
  correlations: [{ a: "porosity", b: "sw", spearman: -0.38 }],
  simulation: { runs: 20000, seed: 9, sampling: "lhs" },
};

async function settled(page: Page) {
  await expect(page.locator("[data-status=current]")).toBeVisible();
}

test("the front page shows the Volve result, its evidence and the way into the workspace", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 }).getByRole("img", { name: "Poros" })).toBeVisible();
  for (const [key, text] of Object.entries({ p90: "12.9", p50: "16.3", p10: "20.4" }))
    await expect(page.locator(`[data-landing-stat=${key}] .num`)).toHaveText(text);
  await expect(page.locator("[data-landing-volve] figcaption")).toContainText("18.70 million Sm³ in place: 22% of runs exceed it.");
  await expect(page.locator("[data-landing-evidence]")).toContainText("9 tests, 25 checks");
  await expect(page.locator("[data-landing-chart=wide]")).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const link of await nav.getByRole("link").all()) await expect(link).not.toHaveAttribute("aria-current", "page");
  await page.locator("[data-landing-cta]").click();
  await expect(page).toHaveURL(/\/workspace$/);
  await settled(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Volve, Hugin Formation");
  await page.getByRole("link", { name: "Poros home" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("the main navigation reaches every page and marks the current one", async ({ page }) => {
  await page.goto("/workspace");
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
  await page.goto("/workspace");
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
  await expect(page.locator("[data-scenario=saved]")).toContainText("Volve, Hugin Formation (saved ");
  await expect(page.locator("[data-summary]")).toHaveText(
    /^P10\/P90 (runs from \d\.\d\d for Volve, Hugin Formation to \d\.\d\d for Volve, Hugin Formation \(saved [^)]+\)|is \d\.\d\d for every scenario), and the P50 moves by up to [\d.]+% from the current case\.$/,
  );
  await expect(page.locator("[data-chart=compare-exceedance] path[data-series]")).toHaveCount(2);
  await page.getByRole("button", { name: "Remove Volve, Hugin Formation" }).click();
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

test("the Benchmarks page reruns nine tests under three questions and explains every disagreement", async ({ page }) => {
  await page.goto("/benchmarks");
  await expect(page.locator("[data-benchmark-questions] li")).toHaveCount(3);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "1. Does it reproduce real estimates?",
    "2. Does an independent check agree?",
    "3. Is the maths exact?",
  ]);
  await expect(page.locator("article[data-fixture]")).toHaveCount(9);
  await expect(page.locator("article[data-fixture]").first()).toHaveAttribute("data-fixture", "T4-STATOIL93");
  const status = page.locator("[data-benchmark-status=done]");
  await expect(status).toBeVisible({ timeout: 80_000 });
  await expect(status).toContainText(
    "All nine tests ran just now in this browser, on engine 0.3.0. 21 of 25 checks pass. The other 4 disagree with a published figure, and each test says why.",
  );
  const statoil = page.locator("article[data-fixture=T4-STATOIL93]");
  await expect(statoil.locator("[data-outcome]")).toContainText("1 of 3 disagrees");
  await expect(statoil.locator("[data-evidence]")).toContainText("does not say which distribution its type B is");
  await expect(page.locator("article[data-fixture=T4-THANDER] [data-evidence]")).toContainText("−90.96 MMbbl");
  await expect(page.locator("article[data-fixture=T2-VOLVE] [data-outcome]")).toContainText("All 3 pass");
  await expect(page.locator("[data-detail]")).toHaveCount(0);
  const kosova = page.locator("article[data-fixture=T4-KOSOVA]");
  await expect(kosova.locator("[data-expected-warnings]")).toHaveText("Poros also warns that some of the paper's oil densities are implausible, as it should.");
  await kosova.getByRole("button", { name: "Show the details" }).click();
  const detail = kosova.locator("[data-detail=T4-KOSOVA]");
  await expect(detail).toContainText("the density warning fires");
  await expect(detail.locator("[data-chart=benchmark-comparison] svg[role=img]")).toBeVisible();
  await expect(kosova.getByRole("button", { name: "Hide the details" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("[data-code-only]")).toContainText("two more tests");
  await expect(page.locator("[data-code-only] a")).toHaveAttribute("href", "https://github.com/ser-arthur/poros/blob/main/docs/benchmarks.md");
  await expect(page.locator("footer").getByRole("link", { name: "Source code" })).toHaveAttribute("href", "https://github.com/ser-arthur/poros");
});

test("Methods lists every section and the long form of every term", async ({ page }) => {
  await page.goto("/methods");
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(13);
  await expect(page.locator("[data-term]")).toHaveCount(14);
  await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Statistics" }).click();
  await expect(page).toHaveURL(/#statistics$/);
});

test("every page carries a link preview with the Poros card", async ({ page, request }) => {
  for (const path of ["/", "/workspace", "/compare", "/benchmarks", "/methods", "/report"]) {
    await page.goto(path);
    const meta = (selector: string) => page.locator(`head meta[${selector}]`).getAttribute("content");
    expect(await meta('property="og:title"'), path).toBe(await page.title());
    expect(await meta('property="og:description"'), path).toBeTruthy();
    expect(await meta('property="og:image"'), path).toBe("https://poros.sintim.studio/og-image.png");
    expect(await meta('property="og:image:alt"'), path).toContain("put a number on the uncertainty");
    expect(await meta('name="twitter:card"'), path).toBe("summary_large_image");
    expect(await meta('name="twitter:image"'), path).toBe("https://poros.sintim.studio/og-image.png");
  }
  const image = await request.get("/og-image.png");
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toBe("image/png");
  const body = await image.body();
  expect(body.length).toBeLessThan(300 * 1024);
  expect([body.readUInt32BE(16), body.readUInt32BE(20)]).toEqual([2400, 1260]);
});

test("the header stays in view on every page, and links within a page land just below it", async ({ page }) => {
  const header = page.locator("[data-site-header]");
  const below = async (selector: string) => {
    const top = (await page.locator(selector).boundingBox())!.y;
    const bottom = (await header.boundingBox())!.height;
    const end = await page.evaluate(() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1);
    return top >= bottom && (top <= bottom + 40 || end);
  };
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/", "/workspace", "/compare", "/benchmarks", "/methods"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await header.evaluate((element) => getComputedStyle(element).position), `${path} at ${width}`).toBe("sticky");
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect.poll(async () => Math.round((await header.boundingBox())!.y), `${path} at ${width}`).toBe(0);
    }
    await page.goto("/methods#volve");
    await expect.poll(() => below("#volve"), `Methods opened at Volve, ${width}`).toBe(true);
    await page.goto("/benchmarks");
    await page.locator("[data-benchmark-questions] a").last().click();
    const last = await page.locator("[data-benchmark-questions] a").last().getAttribute("href");
    await expect.poll(() => below(last!), `Benchmarks question link, ${width}`).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto("/methods");
  const contents = page.getByRole("navigation", { name: "On this page" });
  await contents.getByRole("link").last().click();
  const target = await contents.getByRole("link").last().getAttribute("href");
  await expect.poll(() => below(target!)).toBe(true);
  expect((await contents.boundingBox())!.y).toBeGreaterThanOrEqual((await header.boundingBox())!.height);
});

test.describe("at phone width", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  for (const path of ["/", "/compare", "/benchmarks", "/methods"]) {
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
  test(`the front page, the workspace, Compare and the report hold their layout while results arrive, ${viewport.width} px wide`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.locator("[data-landing-volve]")).toBeVisible();
    await page.waitForTimeout(500);
    expect(await layoutShift(page)).toBeLessThan(0.05);
    await page.goto("/workspace");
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
