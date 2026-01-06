import { test, expect } from "@playwright/test";
import path from "path";

const FIXTURE_DIR = path.join(__dirname, "..", "fixtures");

test.describe("Equipment Analysis Flow", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");

    // Upload character
    const charInput = page.locator('input[type="file"]').first();
    await charInput.setInputFiles(path.join(FIXTURE_DIR, "test-character.png"));
    await expect(page.getByText(/📐/).first()).toBeVisible({ timeout: 30000 });

    // Upload equipment
    const equipInput = page.locator('input[type="file"]').nth(1);
    await equipInput.setInputFiles(path.join(FIXTURE_DIR, "test-equipment.png"));
    await expect(page.getByText("AI Analysis")).toBeVisible({ timeout: 30000 });

    // Wait for analyzing to finish
    await expect(page.getByText("Analyzing...")).not.toBeVisible({ timeout: 30000 });
  });

  test("shows template buttons after equipment analysis", async ({ page }) => {
    await expect(page.getByText("Equipment Placement")).toBeVisible();
  });

  test("shows model selector after analysis", async ({ page }) => {
    await expect(page.getByText("AI Model")).toBeVisible();
  });

  test("shows canvas size selector after analysis", async ({ page }) => {
    await expect(page.getByText("Canvas Size")).toBeVisible();
  });

  test("shows forge button after analysis", async ({ page }) => {
    await expect(page.getByText("⚒ Forge Equipment")).toBeVisible();
  });

  test("can change category dropdown", async ({ page }) => {
    // Find and change the category dropdown
    const categorySelect = page.locator("select").nth(1);
    await categorySelect.selectOption("shield");

    // Shield templates should appear
    await expect(page.getByRole("button", { name: "Left arm" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Right arm" })).toBeVisible();
  });
});
