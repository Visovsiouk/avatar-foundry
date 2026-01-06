import { test, expect } from "@playwright/test";

test.describe("Gallery Flow", () => {
  test("empty gallery shows placeholder", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Your forged creations will appear here")).toBeVisible();
    await expect(page.getByText("Past Creations")).toBeVisible();
  });

  test("gallery count is not shown when empty", async ({ page }) => {
    await page.goto("/");
    // Should NOT show "0 generations" count
    await expect(page.getByText(/\d+ generation/)).not.toBeVisible();
  });
});
