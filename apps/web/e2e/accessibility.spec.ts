import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function audit(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const names = await new AxeBuilder({ page }).withRules(["label-content-name-mismatch"]).analyze();
  const found = [...results.violations, ...names.violations].map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes
        .map((n) => n.target.join(" "))
        .slice(0, 4)
        .join(" | ")}`,
  );
  expect(found, `${label}: ${found.join("\n")}`).toEqual([]);
}

for (const theme of ["dark", "light"] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem("poros-theme", value), theme);
    });

    test("the workspace and every result tab pass an automated WCAG 2.1 AA audit", async ({ page }) => {
      await page.goto("/workspace");
      await expect(page.locator("[data-status=current]")).toBeVisible();
      await audit(page, "workspace, distribution");
      for (const tab of ["Sensitivity", "Inputs", "Convergence"]) {
        await page.getByRole("tab", { name: tab }).click();
        await audit(page, `workspace, ${tab}`);
      }
      await page.locator("[data-chart=convergence]").getByRole("button", { name: "View data" }).click();
      await audit(page, "workspace, data table open");
      await page.getByRole("button", { name: "About the seed" }).click();
      await audit(page, "workspace, explainer open");
    });

    test("the front page, Compare, Benchmarks, Methods and the report pass the same audit", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("[data-landing-volve]")).toBeVisible();
      await audit(page, "front page");
      await page.goto("/workspace");
      await expect(page.locator("[data-status=current]")).toBeVisible();
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await page.getByRole("radio", { name: "Monte Carlo" }).first().click();
      await page.waitForTimeout(600);
      await page.goto("/compare");
      await expect(page.locator("[data-compare-table] tbody tr").nth(1).locator("td").nth(3)).toBeVisible({ timeout: 60_000 });
      await audit(page, "compare");
      await page.goto("/benchmarks");
      await expect(page.locator("[data-benchmark-status=done]")).toBeVisible({ timeout: 80_000 });
      await audit(page, "benchmarks");
      await page.goto("/methods");
      await audit(page, "methods");
      await page.goto("/report");
      await expect(page.locator("[data-report=ready]")).toBeVisible({ timeout: 60_000 });
      await audit(page, "report");
    });
  });
}

test.describe("at phone width", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("the inputs drawer passes the audit", async ({ page }) => {
    await page.goto("/workspace");
    await expect(page.locator("[data-status=current]")).toBeVisible();
    await page.getByRole("button", { name: /Edit inputs/ }).click();
    await expect(page.getByRole("dialog", { name: "Inputs" })).toBeVisible();
    await audit(page, "drawer");
  });
});
