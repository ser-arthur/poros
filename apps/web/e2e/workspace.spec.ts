import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { TERMS, TERM_IDS } from "../src/lib/explainers";

async function settled(page: Page) {
  await expect(page.locator("[data-status=current]")).toBeVisible();
}

async function p50(page: Page) {
  return (await page.locator("[data-results=hero] [data-stat=p50] .num").textContent())?.trim();
}

test("opens on the demo case and shows its percentiles to three significant figures", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("EG556N demo field");
  await expect(page.locator("[data-stat=p90] .num")).toHaveText("105.1");
  await expect(page.locator("[data-stat=p50] .num")).toHaveText("197.0");
  await expect(page.locator("[data-stat=p10] .num")).toHaveText("347.4");
  await expect(page.locator("[data-results=hero] [data-unit]")).toHaveText("MMSTB");
  await expect(page.locator("[data-settled=true]")).toBeVisible();
  await expect(page.locator("[data-provenance]")).toContainText("200,000 runs, seed 3, Latin Hypercube, engine 0.3.0");
  await expect(page.getByRole("tab").locator("svg")).toHaveCount(4);
  await expect(page.locator("aside .card-head svg[data-input-mark]")).toHaveCount(6);
  await expect(page.locator("aside .card-head button svg[data-mark]")).toHaveCount(6);
});

test("a blocking error disables Run and Share and keeps the last valid results", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  const area = page.locator("aside [data-input=area]");
  await area.getByLabel("P10 (high)").fill("5");
  await expect(area.getByRole("alert")).toHaveText("Area: P90 (low) must be below P10 (high).");
  await expect(area.getByLabel("P90 (low)")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("button", { name: "Run", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Share" })).toBeDisabled();
  await expect(page.locator("[data-status=invalid]")).toHaveText("1 entry to fix");
  await expect(page.locator("[data-notice=invalid]")).toBeVisible();
  expect(await p50(page)).toBe("197.0");
  await page.locator("[data-notice=invalid]").getByRole("button", { name: "Show entries" }).click();
  await expect(page.locator(":focus")).toHaveAttribute("aria-invalid", "true");
  await area.getByLabel("P10 (high)").fill("19.95");
  await expect(page.getByRole("button", { name: "Run", exact: true })).toBeEnabled();
});

test("updates live up to 100,000 runs and waits for Run above that", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  const runs = page.locator("aside").getByRole("textbox", { name: "Runs", exact: true });
  await runs.fill("20000");
  await settled(page);
  await expect(page.locator("[data-provenance]")).toContainText("20,000 runs");
  await page.locator("aside").getByRole("textbox", { name: "Seed", exact: true }).fill("11");
  await settled(page);
  await expect(page.locator("[data-provenance]")).toContainText("seed 11");
  await runs.fill("150000");
  await expect(page.locator("[data-status=pending]")).toBeVisible();
  await expect(page.locator("[data-notice=stale]")).toBeVisible();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await settled(page);
  await expect(page.locator("[data-provenance]")).toContainText("150,000 runs, seed 11");
});

test("the run settings strip opens the Simulation card and Run now brings the results up to date", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await page.getByRole("button", { name: /edit in the Simulation card/ }).click();
  await expect(page.locator("aside").getByRole("textbox", { name: "Runs", exact: true })).toBeFocused();
  await page.locator("aside").getByRole("radio", { name: "Monte Carlo" }).click();
  await expect(page.locator("[data-status=pending]")).toHaveText("Edited since the last run");
  await expect(page.getByRole("button", { name: /Monte Carlo: edit in the Simulation card/ })).toBeVisible();
  await page.locator("[data-notice=stale]").getByRole("button", { name: "Run now" }).click();
  await settled(page);
  await expect(page.locator("[data-provenance]")).toContainText("200,000 runs, seed 3, Monte Carlo");
  await expect(page.locator("[data-notice]")).toHaveCount(0);
});

test("a share link reopens the same case with identical results", async ({ page, context, browser }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await settled(page);
  await page.locator("aside").getByRole("textbox", { name: "Runs", exact: true }).fill("50000");
  await page.locator("aside").getByRole("textbox", { name: "Seed", exact: true }).fill("7");
  await page.getByRole("radio", { name: "Monte Carlo" }).first().click();
  await settled(page);
  await expect(page.locator("[data-provenance]")).toContainText("50,000 runs, seed 7, Monte Carlo");
  const before = await page.locator("[data-results=hero]").innerText();
  await page.getByRole("button", { name: "Share" }).click();
  await expect(page.locator(".toast")).toHaveText("Link copied");
  await expect(page.locator(".toast")).toHaveAttribute("data-tone", "good");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/#c1\./);
  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await other.goto(link);
  await settled(other);
  await expect(other.locator("[data-provenance]")).toContainText("50,000 runs, seed 7, Monte Carlo");
  const after = await other.locator("[data-results=hero]").innerText();
  expect(after.replace(/\d[\d,]* ms\./, "")).toBe(before.replace(/\d[\d,]* ms\./, ""));
  await fresh.close();
});

test("a broken link says so and falls back to the demo", async ({ page }) => {
  await page.goto("/#c1.broken");
  await expect(page.getByRole("alert").first()).toContainText("This link could not be read");
  await expect(page.getByRole("alert").first()).toHaveClass(/message error/);
  await settled(page);
  expect(await p50(page)).toBe("197.0");
});

test("switching to the US preset converts the inputs and keeps the result", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await page.getByRole("button", { name: "Unit preset: UK km² · m" }).click();
  await page.getByRole("menuitemradio", { name: /^US/ }).click();
  const area = page.locator("aside [data-input=area]");
  await expect(area.getByRole("button", { name: "Area unit: acres" })).toBeVisible();
  await expect(area.getByLabel("P90 (low)")).toHaveValue("2621.79");
  await expect(page.locator("aside [data-input=grossThickness]").getByLabel("P10 (high)")).toHaveValue("93.832");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await settled(page);
  expect(await p50(page)).toBe("197.0");
  await expect(page.locator("[data-results=hero] [data-unit]")).toHaveText("MMSTB");
});

test("the case file exports the whole case as JSON", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitemradio", { name: /Case file/ }).click()]);
  expect(download.suggestedFilename()).toBe("poros-eg556n-demo-field.json");
  const saved = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(saved.schema).toBe(1);
  expect(saved.meta.name).toBe("EG556N demo field");
  expect(Object.keys(saved.inputs)).toEqual(["area", "grossThickness", "ntg", "porosity", "sw", "boi"]);
  expect(saved.simulation).toEqual({ runs: 200000, seed: 3, sampling: "lhs" });
});

test("all runs export as CSV with one row per run", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await page.locator("aside").getByRole("textbox", { name: "Runs", exact: true }).fill("5000");
  await settled(page);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitemradio", { name: /All runs/ }).click()]);
  expect(download.suggestedFilename()).toBe("poros-eg556n-demo-field-seed3-runs.csv");
  const rows = (await readFile((await download.path())!, "utf8")).trimEnd().split("\n");
  expect(rows).toHaveLength(5_001);
  expect(rows[0]).toBe(
    "Run,Area (km²),Gross thickness (m),Net-to-gross (fraction),Porosity (fraction),Water saturation (fraction),Boi (rm³/Sm³),STOIIP (MMSTB at 60 °F and 14.696 psia)",
  );
});

test("every chart renders with a data table behind it", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  const expected = {
    Distribution: ["exceedance", "histogram", "log-probability"],
    Sensitivity: ["tornado", "contribution", "spider"],
    Inputs: ["input-distributions", "scatter"],
    Convergence: ["convergence"],
  };
  const seen: string[] = [];
  for (const [tab, charts] of Object.entries(expected)) {
    await page.getByRole("tab", { name: tab }).click();
    for (const chart of charts) {
      const figure = page.locator(`[data-chart=${chart}]`);
      await expect(figure).toBeVisible();
      await expect(figure.locator("svg, canvas").first()).toBeVisible();
      await figure.getByRole("button", { name: "View data" }).click();
      await expect(figure.locator("table.data-table tbody tr").first()).toBeVisible();
      seen.push(chart);
    }
  }
  expect(seen).toHaveLength(9);
  await page.getByRole("tab", { name: "Inputs" }).click();
  await expect(page.locator("[data-mini]")).toHaveCount(6);
});

test("the learning layer shows all fourteen one-liners, with the note for the chosen sampling method", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  const read = () =>
    page.locator("[data-term]").evaluateAll((elements) => elements.map((element) => [element.getAttribute("data-term"), element.textContent?.trim()]));
  const first = await read();
  const found = new Set(first.map(([term]) => term));
  expect(found.has("lhs")).toBe(true);
  expect(found.has("mc")).toBe(false);
  await page.locator("aside").getByRole("radio", { name: "Monte Carlo" }).click();
  await expect(page.locator("aside [data-sampling-note=mc] [data-term=mc]")).toHaveText(TERMS.mc.text);
  const second = await read();
  const all = [...first, ...second];
  expect([...new Set(all.map(([term]) => term))].sort()).toEqual([...TERM_IDS].sort());
  for (const id of TERM_IDS)
    expect(
      all.some(([term, text]) => term === id && text?.includes(TERMS[id].text)),
      id,
    ).toBe(true);
});

test("the theme switches to light and is remembered", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();
});

test.describe("at phone width", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("nothing scrolls sideways and the inputs open in a drawer", async ({ page }) => {
    await page.goto("/");
    await settled(page);
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBe(0);
    for (const tab of ["Sensitivity", "Inputs", "Convergence", "Distribution"]) {
      await page.getByRole("tab", { name: tab }).click();
      expect(await overflow(), tab).toBe(0);
    }
    await expect(page.locator("aside[aria-label=Inputs]")).toBeHidden();
    await page.getByRole("button", { name: /Edit inputs/ }).click();
    const drawer = page.getByRole("dialog", { name: "Inputs" });
    await expect(drawer).toBeVisible();
    await drawer.getByRole("textbox", { name: "Seed", exact: true }).fill("5");
    await drawer.getByRole("button", { name: "Show results" }).click();
    await expect(drawer).toBeHidden();
    await expect(page.locator("[data-status=pending]")).toBeVisible();
    expect(await overflow()).toBe(0);
    await page.getByRole("button", { name: /edit in the Simulation card/ }).click();
    const settings = page.getByRole("dialog", { name: "Inputs" });
    await expect(settings.getByRole("textbox", { name: "Runs", exact: true })).toBeFocused();
    await settings.getByRole("button", { name: "Show results" }).click();
    await expect(settings).toBeHidden();
  });
});
