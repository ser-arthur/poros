import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function settled(page: Page) {
  await expect(page.locator("[data-status=current]")).toBeVisible();
}

async function exportChart(page: Page, chart: string, kind: RegExp) {
  await page
    .locator(`[data-chart=${chart}]`)
    .getByRole("button", { name: /^Export/ })
    .click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitemradio", { name: kind }).click()]);
  return { name: download.suggestedFilename(), bytes: await readFile((await download.path())!) };
}

test("every chart exports as SVG, PNG and CSV", async ({ page }) => {
  await page.goto("/workspace");
  await settled(page);
  const charts: [string, string | null][] = [
    ["exceedance", null],
    ["histogram", null],
    ["log-probability", null],
    ["tornado", "Sensitivity"],
    ["contribution", "Sensitivity"],
    ["spider", "Sensitivity"],
    ["input-distributions", "Inputs"],
    ["scatter", "Inputs"],
    ["convergence", "Convergence"],
  ];
  for (const [chart, tab] of charts) {
    if (tab) await page.getByRole("tab", { name: tab }).click();
    const svg = await exportChart(page, chart, /SVG/);
    expect(svg.name).toBe(`poros-volve-hugin-formation-${chart}.svg`);
    const text = svg.bytes.toString("utf8");
    expect(text.startsWith("<svg xmlns=")).toBe(true);
    expect(text).toContain("@font-face");
    expect(text).toContain("Stock-tank volumes at 15 °C and 101.325 kPa; results in million standard cubic metres.");
    expect(text).not.toContain("var(--");
    const png = await exportChart(page, chart, /PNG/);
    expect(png.name).toBe(`poros-volve-hugin-formation-${chart}.png`);
    expect(png.bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(png.bytes.length).toBeGreaterThan(10_000);
    const csv = await exportChart(page, chart, /Data/);
    const lines = csv.bytes.toString("utf8").trimEnd().split("\n");
    expect(lines[1]).toBe("# Volve, Hugin Formation");
    expect(lines.some((line) => line.startsWith("# Case link: http"))).toBe(true);
    expect(lines.filter((line) => !line.startsWith("#")).length, chart).toBeGreaterThan(1);
  }
});

test("the printable report opens from Export and prints without the site chrome", async ({ page, context }) => {
  await page.goto("/workspace");
  await settled(page);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const [report] = await Promise.all([context.waitForEvent("page"), page.getByRole("menuitemradio", { name: /Printable report/ }).click()]);
  await report.waitForLoadState();
  expect(report.url()).toMatch(/\/report#c1\./);
  await expect(report.locator("[data-report=ready]")).toBeVisible({ timeout: 60_000 });
  await expect(report.getByRole("heading", { level: 1 })).toHaveText("Volve, Hugin Formation");
  await expect(report.locator("[data-report-stat=p50]")).toContainText("16.3");
  await expect(report.locator("[data-report-link]")).toContainText("/workspace#c1.");
  await expect(report.locator("[data-chart]")).toHaveCount(6);
  await report.emulateMedia({ media: "print" });
  await expect(report.getByRole("banner")).toBeHidden();
  await expect(report.getByRole("button", { name: "Print or save as PDF" })).toBeHidden();
  const background = await report.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(background).toBe("rgb(255, 255, 255)");
});
