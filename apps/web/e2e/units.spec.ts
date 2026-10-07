import { expect, test, type Page } from "@playwright/test";

type Expected = { menu: RegExp; label: string; area: string; length: string; fvf: string; volume: string; conditions: string };

const PRESETS: Expected[] = [
  { menu: /^UK/, label: "UK", area: "km²", length: "m", fvf: "rm³/Sm³", volume: "MMSTB", conditions: "60 °F and 14.696 psia" },
  { menu: /^US/, label: "US", area: "acres", length: "ft", fvf: "rb/STB", volume: "MMSTB", conditions: "60 °F and 14.696 psia" },
  { menu: /^Middle East/, label: "Middle East", area: "acres", length: "ft", fvf: "rb/STB", volume: "MMSTB", conditions: "60 °F and 14.696 psia" },
  { menu: /^Norway/, label: "Norway", area: "km²", length: "m", fvf: "rm³/Sm³", volume: "million Sm³", conditions: "15 °C and 101.325 kPa" },
  { menu: /^Canada/, label: "Canada", area: "ha", length: "m", fvf: "rm³/Sm³", volume: "10⁶ m³", conditions: "15 °C and 101.325 kPa" },
];

const NUMBER = /^−?[\d,]+(\.\d+)?$/;

async function numbers(page: Page, selector: string): Promise<string[]> {
  return page.locator(selector).evaluateAll((elements) => elements.map((element) => (element as HTMLInputElement).value ?? element.textContent?.trim() ?? ""));
}

for (const preset of PRESETS) {
  test(`units scan in the ${preset.label} preset`, async ({ page }) => {
    await page.goto("/workspace");
    await expect(page.locator("[data-status=current]")).toBeVisible();
    if (preset.label !== "Norway") {
      await page.getByRole("button", { name: /^Unit preset/ }).click();
      await page.getByRole("menuitemradio", { name: preset.menu }).click();
      await page.getByRole("button", { name: "Run", exact: true }).click();
      await expect(page.locator("[data-status=current]")).toBeVisible();
    }

    const hero = await page
      .locator("[data-results=hero]")
      .evaluate((root) => Array.from(root.querySelectorAll("[data-stat] .num, [data-stat] > .num")).map((element) => element.textContent?.trim() ?? ""));
    const heroNumbers = hero.filter((text) => /^−?[\d,]+(\.\d+)?$/.test(text));
    expect(heroNumbers, "results hero: P90, P50, P10, mean, Swanson's mean, P10/P90 and inputs at P50").toHaveLength(7);
    await expect(page.locator("[data-results=hero] [data-unit]")).toHaveText(preset.volume);
    await expect(page.locator("[data-provenance]")).toContainText(`at ${preset.conditions}`);

    const units: Record<string, string> = {
      area: preset.area,
      grossThickness: preset.length,
      ntg: "fraction",
      porosity: "fraction",
      sw: "fraction",
      boi: preset.fvf,
    };
    let fields = 0;
    for (const [key, unit] of Object.entries(units)) {
      const card = page.locator(`aside [data-input=${key}]`);
      await expect(card.getByRole("button", { name: / unit: / })).toHaveText(unit);
      const values = await numbers(page, `aside [data-input=${key}] input.field`);
      for (const value of values) expect(value, `${key} field`).toMatch(NUMBER);
      fields += values.length;
    }
    expect(fields, "input fields, three per card").toBe(18);

    await page.getByRole("tab", { name: "Sensitivity" }).click();
    const tornado = await page
      .locator("[data-chart=tornado] table tbody tr")
      .evaluateAll((rows) => rows.map((row) => [row.children[0].textContent ?? "", row.children[1].textContent ?? "", row.children[3].textContent ?? ""]));
    expect(tornado, "tornado rows").toHaveLength(6);
    let quantities = 0;
    for (const [name, low, high] of tornado) {
      const key = { Area: "area", "Gross thickness": "grossThickness", "Net-to-gross": "ntg", Porosity: "porosity", "Water saturation": "sw", Boi: "boi" }[
        name
      ]!;
      for (const text of [low, high]) {
        quantities++;
        if (units[key] === "fraction") expect(text, name).toMatch(NUMBER);
        else expect(text, name).toMatch(new RegExp(`^−?[\\d,]+(\\.\\d+)? ${units[key].replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}$`));
      }
    }
    expect(quantities, "tornado input values").toBe(12);
    await expect(page.locator("[data-chart=tornado] table caption")).toContainText(`STOIIP in ${preset.volume}`);

    await page.getByRole("tab", { name: "Distribution" }).click();
    await expect(page.locator("[data-chart=exceedance] svg[role=img] .axis-title").first()).toHaveText(`STOIIP, ${preset.volume}`);
    await expect(page.locator("[data-chart=exceedance] table caption")).toContainText(preset.volume);
  });
}
