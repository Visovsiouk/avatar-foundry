import { test, expect } from "@playwright/test";
import path from "path";

const FIXTURE_DIR = path.join(__dirname, "..", "fixtures");

test.describe("Generation Flow", () => {
  test("full generation flow: upload → analyze → forge → result", async ({ page }) => {
    await page.goto("/");

    // Upload character
    const charInput = page.locator('input[type="file"]').first();
    await charInput.setInputFiles(path.join(FIXTURE_DIR, "test-character.png"));
    await expect(page.getByText(/📐/).first()).toBeVisible({ timeout: 30000 });

    // Upload equipment
    const equipInput = page.locator('input[type="file"]').nth(1);
    await equipInput.setInputFiles(path.join(FIXTURE_DIR, "test-equipment.png"));

    // Wait for analysis
    await expect(page.getByText("Equipment Placement")).toBeVisible({ timeout: 30000 });

    // Select dev model (cheaper for tests)
    const devModel = page.getByText("FLUX.2 Dev Edit");
    await devModel.click();

    // Click forge
    const forgeButton = page.getByText("⚒ Forge Equipment");
    await forgeButton.click();

    // Should show forging state
    await expect(page.getByText("Forging...").first()).toBeVisible({ timeout: 5000 });

    // Wait for result (up to 60s for fal.ai)
    await expect(page.getByText("⬇ Download").first()).toBeVisible({ timeout: 60000 });

    // Result panel should show action buttons
    await expect(page.getByText("🔍 Details")).toBeVisible();
    await expect(page.getByText("↻ Re-forge")).toBeVisible();
  });
});
