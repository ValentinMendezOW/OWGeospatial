import { expect, test } from "@playwright/test";

test("uses GeoSpatial Capabilities branding across the platform", async ({ page }) => {
  for (const route of ["/", "/analysis-library", "/data-catalog", "/workbench"]) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(route);
    await expect(page).toHaveTitle("GeoSpatial Capabilities");
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "GeoSpatial Capabilities",
    );
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
      "content",
      "GeoSpatial Capabilities",
    );
    expect(await page.locator("head").innerHTML()).not.toMatch(/Oliver\s+Wyman|\bOW\b|\binternal\b/i);
    await expect(
      page.getByRole("link", { name: /GeoSpatial Capabilities (home|overview)/ }),
    ).toBeVisible();
    await expect(page.locator("body")).not.toContainText(/Oliver\s+Wyman|\bOW\b|\binternal\b/i);
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
      "href",
      "/geospatial-mark.svg",
    );
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
  const icon = await page.request.get("/geospatial-mark.svg");
  expect(icon.ok()).toBe(true);
  expect(await icon.text()).toContain("GeoSpatial Capabilities mark");
});

test("introduces the platform and opens the GeoSpatial Capabilities workbench", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("GeoSpatial Capabilities");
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
  await expect(page.getByText("Real estate portfolio divestment")).toBeVisible();
  await expect(page.getByText("Asset", { exact: true })).toBeVisible();
  const hero = page.locator("main section").first();
  const dataCatalog = hero.getByRole("link", { name: "Data catalog", exact: true });
  const analysisLibrary = hero.getByRole("link", { name: "Analysis library", exact: true });
  const workbench = hero.getByRole("link", { name: "Open analysis workbench" });
  const [dataBox, analysisBox, workbenchBox] = await Promise.all([
    dataCatalog.boundingBox(),
    analysisLibrary.boundingBox(),
    workbench.boundingBox(),
  ]);
  expect(dataBox?.y).toBe(analysisBox?.y);
  expect(workbenchBox?.y).toBeGreaterThan((dataBox?.y ?? 0) + (dataBox?.height ?? 0));
  await expect(dataCatalog).toHaveClass(/bg-primary/);
  await expect(analysisLibrary).toHaveClass(/bg-ink/);
  await expect(workbench).toHaveClass(/bg-black\/\[0\.035\]/);
  await expect(analysisLibrary).toHaveAttribute("href", "/analysis-library");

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
  await expect(page.getByText("162", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "United States" })).toBeVisible();

  await page.getByRole("searchbox", { name: "Search data sources" }).fill("DENUE");
  await expect(page.getByRole("heading", { name: "Mexico" })).toBeVisible();
  await expect(page.getByRole("link", { name: /INEGI DENUE API/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Canada" })).toHaveCount(0);
});

test("searches and filters the analysis library", async ({ page }) => {
  await page.goto("/analysis-library");

  await expect(page).toHaveURL(/\/analysis-library$/);
  await expect(
    page.getByRole("heading", { name: "Know what to run and why." }),
  ).toBeVisible();
  await expect(page.getByText("Methods in library", { exact: true })).toBeVisible();
  await expect(page.getByText("Decision categories", { exact: true })).toBeVisible();
  await expect(page.getByText("Available in workbench", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("img", {
      name: "White-space identification illustrative output",
    }).first(),
  ).toBeVisible();

  const search = page.getByRole("searchbox", { name: "Search analyses" });
  await search.fill("UAE");
  await expect(
    page.getByRole("heading", { name: "Competitor proximity and density" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Network coverage", exact: true }),
  ).toHaveCount(0);

  await search.clear();
  const networkFilter = page.getByRole("button", { name: "Network optimization" });
  await networkFilter.click();
  await expect(networkFilter).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("heading", { name: "Catchment overlap", exact: true }),
  ).toBeVisible();
  await expect(page.locator('svg[data-visual-kind="overlap"]')).toBeVisible();
  await expect(
    page.locator('svg[data-visual-kind="cannibalization"]'),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Network coverage", exact: true }),
  ).toHaveCount(0);

  const overlapCard = page.locator("#catchment-overlap");
  const cannibalizationCard = page.locator("#cannibalization-screening");
  const [overlapBox, cannibalizationBox, overlapSummaryBox, cannibalizationSummaryBox] =
    await Promise.all([
      overlapCard.boundingBox(),
      cannibalizationCard.boundingBox(),
      overlapCard.locator("summary").boundingBox(),
      cannibalizationCard.locator("summary").boundingBox(),
    ]);
  expect(overlapBox?.height).toBe(cannibalizationBox?.height);
  expect(overlapSummaryBox?.y).toBe(cannibalizationSummaryBox?.y);

  await search.fill("zzzzqvx");
  await expect(
    page.getByRole("heading", { name: "No matching analysis" }),
  ).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/analysis-library");
  await expect(
    page.getByRole("heading", { name: "Know what to run and why." }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
});
