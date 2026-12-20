import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { TERMS, TERM_IDS } from "../src/lib/explainers";

async function settled(page: Page) {
  await expect(page.locator("[data-status=current]")).toBeVisible();
}

async function p50(page: Page) {
  return (await page.locator("[data-results=hero] [data-stat=p50] .num").textContent())?.trim();
}

test("opens on the Volve case and shows its percentiles to three significant figures", async ({ page }) => {
  await page.goto("/workspace");
  await settled(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Volve, Hugin Formation");
  await expect(page.locator("[data-stat=p90] .num")).toHaveText("12.9");
  await expect(page.locator("[data-stat=p50] .num")).toHaveText("16.3");
  await expect(page.locator("[data-stat=p10] .num")).toHaveText("20.4");
  await expect(page.locator("[data-results=hero] [data-unit]")).toHaveText("million Sm³");
  await expect(page.locator("[data-settled=true]")).toBeVisible();
  await expect(page.locator("[data-provenance]")).toContainText("200,000 runs, seed 3, Latin Hypercube, engine 0.3.0");
  await expect(page.getByRole("tab").locator("svg")).toHaveCount(4);
  await expect(page.locator("aside .card-head svg[data-input-mark]")).toHaveCount(6);
  await expect(page.locator("aside .card-head button svg[data-mark]")).toHaveCount(6);
});

test("a blocking error disables Run and Share and keeps the last valid results", async ({ page }) => {
  await page.goto("/workspace");
  await settled(page);
  const area = page.locator("aside [data-input=area]");
  await area.getByLabel("P10 (high)").fill("4");
  await expect(area.getByRole("alert")).toHaveText("Area: P90 (low) must be below P10 (high).");
  await expect(area.getByLabel("P90 (low)")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("button", { name: "Run", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Share" })).toBeDisabled();
  await expect(page.locator("[data-status=invalid]")).toHaveText("1 entry to fix");
  await expect(page.locator("[data-notice=invalid]")).toBeVisible();
  expect(await p50(page)).toBe("16.3");
  await page.locator("[data-notice=invalid]").getByRole("button", { name: "Show entries" }).click();
  await expect(page.locator(":focus")).toHaveAttribute("aria-invalid", "true");
  await area.getByLabel("P10 (high)").fill("6");
  await expect(page.getByRole("button", { name: "Run", exact: true })).toBeEnabled();
});

test("updates live up to 100,000 runs and waits for Run above that", async ({ page }) => {
  await page.goto("/workspace");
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
  await page.goto("/workspace");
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
  await page.goto("/workspace");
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
  expect(link).toMatch(/\/workspace#c1\./);
  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await other.goto(link);
  await settled(other);
  await expect(other.locator("[data-provenance]")).toContainText("50,000 runs, seed 7, Monte Carlo");
  const after = await other.locator("[data-results=hero]").innerText();
  expect(after.replace(/\d[\d,]* ms\./, "")).toBe(before.replace(/\d[\d,]* ms\./, ""));
  await fresh.close();
});

test("an old link to / moves to the workspace, and a broken one says so and falls back to the Volve case", async ({ page }) => {
  await page.goto("/#c1.broken");
  await expect(page).toHaveURL(/\/workspace#c1\.broken$/);
  await expect(page.getByRole("alert").first()).toContainText("This link could not be read");
  await expect(page.getByRole("alert").first()).toHaveClass(/message error/);
  await settled(page);
  expect(await p50(page)).toBe("16.3");
});

test("switching to the US preset converts the inputs and the result together", async ({ page }) => {
  await page.goto("/workspace");
  await settled(page);
  await page.getByRole("button", { name: "Unit preset: Norway km² · m" }).click();
  await page.getByRole("menuitemradio", { name: /^US/ }).click();
  const area = page.locator("aside [data-input=area]");
  await expect(area.getByRole("button", { name: "Area unit: acres" })).toBeVisible();
  await expect(area.getByLabel("P90 (low)")).toHaveValue("1111.97");
  await expect(page.locator("aside [data-input=grossThickness]").getByLabel("Maximum")).toHaveValue("118.11");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await settled(page);
  expect(await p50(page)).toBe("102.6");
  await expect(page.locator("[data-results=hero] [data-unit]")).toHaveText("MMSTB");
});

test("the case file exports the whole case as JSON", async ({ page }) => {
  await page.goto("/workspace");
  await settled(page);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitemradio", { name: /Case file/ }).click()]);
  expect(download.suggestedFilename()).toBe("poros-volve-hugin-formation.json");
  const saved = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(saved.schema).toBe(1);
  expect(saved.meta.name).toBe("Volve, Hugin Formation");
  expect(Object.keys(saved.inputs)).toEqual(["area", "grossThickness", "ntg", "porosity", "sw", "boi"]);
  expect(saved.simulation).toEqual({ runs: 200000, seed: 3, sampling: "lhs" });
});

test("all runs export as CSV with one row per run", async ({ page }) => {
  await page.goto("/workspace");
  await settled(page);
  await page.locator("aside").getByRole("textbox", { name: "Runs", exact: true }).fill("5000");
  await settled(page);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitemradio", { name: /All runs/ }).click()]);
  expect(download.suggestedFilename()).toBe("poros-volve-hugin-formation-seed3-runs.csv");
  const rows = (await readFile((await download.path())!, "utf8")).trimEnd().split("\n");
  expect(rows).toHaveLength(5_001);
  expect(rows[0]).toBe(
    "Run,Area (km²),Gross thickness (m),Net-to-gross (fraction),Porosity (fraction),Water saturation (fraction),Boi (rm³/Sm³),STOIIP (million Sm³ at 15 °C and 101.325 kPa)",
  );
});

test("every chart renders with a data table behind it", async ({ page }) => {
  await page.goto("/workspace");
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
  await page.goto("/workspace");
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
  await page.goto("/workspace");
  await settled(page);
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();
});

test("on desktop the header and case bar stay in view and the inputs scroll on their own", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/workspace");
  await settled(page);
  const header = page.locator("[data-site-header]");
  const bar = page.locator("[data-case-bar]");
  const pane = page.locator("[data-pane=inputs]");
  await expect(pane).toHaveAttribute("data-more-below", "");
  expect((await pane.locator("[data-input=area]").boundingBox())!.width).toBeGreaterThan(389);
  await page.mouse.move(900, 700);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  const headerBox = (await header.boundingBox())!;
  expect(headerBox.y).toBe(0);
  expect(Math.round((await bar.boundingBox())!.y)).toBe(Math.round(headerBox.height));
  const scrollY = await page.evaluate(() => window.scrollY);
  const box = (await pane.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(900);
  await page.mouse.move(box.x + 100, box.y + 200);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => pane.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  await expect(pane).toHaveAttribute("data-more-above", "");
  await page.getByRole("button", { name: /^Boi distribution/ }).click();
  const menu = (await page.locator(".menu").boundingBox())!;
  const after = (await pane.boundingBox())!;
  expect(menu.y).toBeGreaterThanOrEqual(after.y);
  expect(menu.y + menu.height).toBeLessThanOrEqual(after.y + after.height);
  await page.keyboard.press("Escape");
  await page.mouse.move(900, 700);
  await page.mouse.wheel(0, 2000);
  await expect.poll(async () => Math.round((await header.boundingBox())!.y)).toBe(0);
  await expect(page.locator("[data-case-strip]")).toBeHidden();
});

test("on desktop the inputs scroll to their very end on their own, wherever the page is", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/workspace");
  await settled(page);
  const pane = page.locator("[data-pane=inputs]");
  const fits = () =>
    pane.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const bar = document.querySelector("[data-case-bar]")!.getBoundingClientRect();
      return box.top >= bar.bottom && box.bottom <= window.innerHeight - 16;
    });
  const scrollInputsToEnd = async () => {
    const box = (await pane.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 120);
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 400);
    await expect.poll(() => pane.evaluate((element) => element.scrollHeight - element.clientHeight - element.scrollTop)).toBeLessThan(1);
    const gap = await pane.evaluate((element) => {
      const last = element.firstElementChild!.lastElementChild!.getBoundingClientRect();
      return Math.min(element.getBoundingClientRect().bottom, window.innerHeight) - last.bottom;
    });
    expect(gap).toBeGreaterThanOrEqual(0);
  };

  await expect.poll(fits).toBe(true);
  await scrollInputsToEnd();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(pane).not.toHaveAttribute("data-more-below");

  await page.mouse.move(1000, 600);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect.poll(fits).toBe(true);
  await scrollInputsToEnd();

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(fits).toBe(true);
  await scrollInputsToEnd();
});

test.describe("at phone width", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("nothing scrolls sideways and the inputs open in a drawer", async ({ page }) => {
    await page.goto("/workspace");
    await settled(page);
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBe(0);
    for (const tab of ["Sensitivity", "Inputs", "Convergence", "Distribution"]) {
      await page.getByRole("tab", { name: tab }).click();
      expect(await overflow(), tab).toBe(0);
    }
    await expect(page.locator("aside[aria-label=Inputs]")).toBeHidden();
    expect(await page.locator("[data-case-bar]").evaluate((element) => getComputedStyle(element).position)).toBe("static");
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

  test("every chart's read-out box stays on the screen", async ({ page }) => {
    await page.goto("/workspace");
    await settled(page);
    const charts: Record<string, string[]> = {
      Distribution: ["exceedance", "histogram", "log-probability"],
      Sensitivity: ["contribution", "spider"],
      Inputs: ["scatter"],
      Convergence: ["convergence"],
    };
    let read = 0;
    for (const [tab, ids] of Object.entries(charts)) {
      await page.getByRole("tab", { name: tab }).click();
      for (const id of ids) {
        const plot = page.locator(`figure[data-chart=${id}] .figure-body`).locator("svg, canvas").first();
        await plot.scrollIntoViewIfNeeded();
        const area = (await plot.boundingBox())!;
        let seen = 0;
        for (const across of [0.2, 0.35, 0.5, 0.6, 0.7, 0.85]) {
          for (const down of [0.35, 0.6]) {
            await page.mouse.move(area.x + area.width * across, area.y + area.height * down);
            const tooltip = page.locator(`figure[data-chart=${id}] .tooltip`);
            if ((await tooltip.count()) === 0) continue;
            const box = (await tooltip.boundingBox())!;
            expect(box.x, `${id}, ${across} across`).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width, `${id}, ${across} across`).toBeLessThanOrEqual(375);
            seen++;
          }
        }
        expect(seen, `${id} read-outs`).toBeGreaterThan(0);
        read++;
      }
    }
    expect(read).toBe(7);
  });

  test("the header stays in view and a slim strip takes over from the case bar", async ({ page }) => {
    await page.goto("/workspace");
    await settled(page);
    const header = page.locator("[data-site-header]");
    const strip = page.locator("[data-case-strip]");
    const logo = (await header.getByRole("link", { name: "Poros home" }).boundingBox())!;
    const tabs = (await header.getByRole("navigation", { name: "Main" }).boundingBox())!;
    expect(Math.round(tabs.y - (logo.y + logo.height))).toBe(8);
    await expect(strip).toBeHidden();
    await expect(page.locator("[data-status]")).toHaveCount(1);
    await page.evaluate(() => window.scrollTo(0, 900));
    await expect(strip).toBeVisible();
    const headerBox = (await header.boundingBox())!;
    expect(headerBox.y).toBe(0);
    await expect.poll(async () => Math.round((await strip.boundingBox())!.y)).toBe(Math.round(headerBox.height));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await strip.getByRole("button", { name: "Inputs", exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "Inputs" });
    await drawer.getByRole("textbox", { name: "Seed", exact: true }).fill("7");
    await drawer.getByRole("button", { name: "Show results" }).click();
    await expect(drawer).toBeHidden();
    await expect(strip).toContainText("Edited since the last run");
    await strip.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.locator("[data-status=current]")).toBeVisible({ timeout: 60_000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(strip).toBeHidden();
  });
});
