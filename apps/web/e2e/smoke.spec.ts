import { expect, test } from "@playwright/test";

test("introduces the platform and opens the OW GeoSpatial workbench", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("OW GeoSpatial");
  await expect(
    page.getByRole("heading", { name: "Location evidence built for the case." }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Six recurring decisions. One analytical workflow.",
    }),
  ).toBeVisible();
  await expect(page.getByText("Growth strategy")).toBeVisible();
  await expect(page.getByText("Geospatial data advisor")).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Geospatial analysis applied to live client questions.",
    }),
  ).toBeVisible();
  await expect(page.getByText("Branch footprint strategy")).toBeVisible();
  await expect(page.getByText("Phased network reopening")).toBeVisible();
  await expect(page.getByText("One-day competitor scan")).toBeVisible();
  await expect(page.getByText("Branch growth visualizer")).toBeVisible();
  await expect(page.getByText("Asset", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Open workbench" }).first().click();
  await expect(page).toHaveURL(/\/workbench$/);
  await expect(
    page.getByRole("heading", { name: "Start with your location data" }),
  ).toBeVisible();
  await expect(page.locator("button", { hasText: "Choose file" })).toBeVisible();
  await expect(page.getByText("CSV, XLSX, or XLS · maximum 50 MB")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Analysis workflow" })).toBeVisible();
});

test("searches the country data catalog", async ({ page }) => {
  await page.goto("/data-catalog");

  await expect(
    page.getByRole("heading", { name: "Public data by country and geography." }),
  ).toBeVisible();
  await expect(page.getByText("134", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "United States" })).toBeVisible();

  await page.getByRole("searchbox", { name: "Search data sources" }).fill("DENUE");
  await expect(page.getByRole("heading", { name: "Mexico" })).toBeVisible();
  await expect(page.getByRole("link", { name: /INEGI DENUE API/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Canada" })).toHaveCount(0);
});
