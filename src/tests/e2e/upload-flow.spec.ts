import { test, expect } from "@playwright/test";
import path from "path";

const FIXTURE_DIR = path.join(__dirname, "..", "fixtures");

test.describe("Character Upload Flow", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("page loads with app title", async ({ page }) => {
    await expect(page.getByText("Character Forge")).toBeVisible();
  });

  test("shows empty gallery on load", async ({ page }) => {
    await expect(page.getByText("Your forged creations will appear here")).toBeVisible();
  });

  test("shows character and equipment upload zones", async ({ page }) => {
    await expect(page.getByText("Character")).toBeVisible();
    await expect(page.getByText("Equipment")).toBeVisible();
    await expect(page.getByText("Drop image here or click to browse").first()).toBeVisible();
  });

  test("upload character image shows analyzing state", async ({ page }) => {
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles(path.join(FIXTURE_DIR, "test-character.png"));

    // Should show analyzing spinner
    await expect(page.getByText("Analyzing character...")).toBeVisible({ timeout: 5000 });

    // Wait for analysis to complete — framing badge should appear
    await expect(page.getByText(/📐/).first()).toBeVisible({ timeout: 30000 });
  });

  test("upload equipment image shows AI analysis section", async ({ page }) => {
    // Upload character first
    const charInput = page.locator('input[type="file"]').first();
    await charInput.setInputFiles(path.join(FIXTURE_DIR, "test-character.png"));
    await expect(page.getByText(/📐/).first()).toBeVisible({ timeout: 30000 });

    // Upload equipment
    const equipInput = page.locator('input[type="file"]').nth(1);
    await equipInput.setInputFiles(path.join(FIXTURE_DIR, "test-equipment.png"));

    // Should show analyzing spinner
    await expect(page.getByText("Analyzing...")).toBeVisible({ timeout: 5000 });

    // Wait for analysis to complete — AI Analysis section should populate
    await expect(page.getByText("AI Analysis")).toBeVisible({ timeout: 30000 });
  });
});
