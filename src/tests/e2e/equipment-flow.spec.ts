import { test, expect } from "@playwright/test";
import {
  needsFalKey,
  pasteFalKey,
  uploadCharacter,
  selectEquipmentFile,
} from "./helpers";

test.describe("Equipment Analysis Flow", () => {
  // Reaching the analysis step requires uploading both images to fal, which
  // happens on the user's key.
  needsFalKey();

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await pasteFalKey(page);

    await uploadCharacter(page);
    await selectEquipmentFile(page);

    await expect(page.getByText("AI Analysis")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText("Analyzing...")).not.toBeVisible({
      timeout: 30_000,
    });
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
    const categorySelect = page.locator("select").nth(1);
    await categorySelect.selectOption("shield");

    await expect(page.getByRole("button", { name: "Left arm" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Right arm" })).toBeVisible();
  });
});
