import path from "node:path";
import { expect, test } from "@playwright/test";

test("uploads, maps, and cleans the bundled messy dataset", async ({ page }) => {
  test.skip(process.env.RUN_LIVE_API !== "1", "Requires the local FastAPI service.");
  test.setTimeout(180_000);

  const failedLayerRequests: string[] = [];
  page.on("response", (response) => {
    if (response.url().includes("/layers/") && response.status() >= 400) {
      failedLayerRequests.push(response.url());
    }
  });

  await page.goto("/workbench");
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles(path.resolve("..", "..", "sample_data", "stores_messy.csv"));
  await page.getByRole("button", { name: "Upload & inspect" }).click();

  await expect(
    page.getByRole("button", { name: "Review detected fields" }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "stores_messy.csv" })).toBeVisible();
  await expect(page.getByText(/rows · \d+ columns/)).toBeVisible();
  await page.getByRole("button", { name: "Review detected fields" }).click();

  await expect(page.getByRole("heading", { name: "Confirm how fields should be used" })).toBeVisible();
  await expect(page.getByLabel("Latitude column")).not.toHaveValue("");
  await expect(page.getByLabel("Longitude column")).not.toHaveValue("");
  await page.getByRole("button", { name: "Clean and validate data" }).click();

  await expect(page.getByRole("heading", { name: "Data is ready for analysis" })).toBeVisible();
  await expect(page.getByText("Rejected rows", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Configure analysis" }).click();

  await expect(page.getByRole("heading", { name: "Set the analytical lens" })).toBeVisible();
  await expect(page.getByLabel(/Analysis radius/)).toHaveValue("3");
  await page.getByRole("button", { name: "Run full analysis" }).click();

  await expect(
    page.getByRole("heading", { name: "Decision-ready footprint review" }),
  ).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText("Valid locations", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Interactive analysis map")).toBeVisible();
  expect(failedLayerRequests).toEqual([]);
  const downloadLink = page.getByRole("link", { name: /Download results ZIP/ });
  await expect(downloadLink).toHaveAttribute(
    "href",
    /\/api\/analyses\/.+\/download$/,
  );
  const downloadHref = await downloadLink.getAttribute("href");
  const download = await page.request.get(downloadHref ?? "");
  expect(download.ok()).toBe(true);
  expect(download.headers()["content-type"]).toContain("application/zip");
  expect((await download.body()).byteLength).toBeGreaterThan(1_000);
  await expect(page.getByText("Opportunity score", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Network diagnostics" }).click();
  await expect(page.getByRole("heading", { name: "Cluster summary" })).toBeVisible();
  await page.getByRole("button", { name: "White space" }).click();
  await expect(
    page.getByRole("heading", { name: "Highest-scoring white-space opportunities" }),
  ).toBeVisible();
});
