import { test, expect } from "@playwright/test";
import {
  needsFalKey,
  pasteFalKey,
  uploadCharacter,
  selectCharacterFile,
  selectEquipmentFile,
} from "./helpers";

/** No key, no spend — these assert what a first-time visitor sees. */
test.describe("Landing page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("page loads with app title", async ({ page }) => {
    await expect(page.getByText("Character Forge")).toBeVisible();
  });

  test("shows empty gallery on load", async ({ page }) => {
    await expect(
      page.getByText("Your forged creations will appear here")
    ).toBeVisible();
  });

  test("shows character and equipment upload zones", async ({ page }) => {
    // Matched on the sublabels rather than on "Character"/"Equipment". A bare
    // `getByText("Character")` also hits the "Character Forge" heading and
    // the sublabel itself — three elements, which is a strict-mode violation
    // rather than an assertion. It had been failing since it was written;
    // nobody saw it because the Playwright browser was never installed here.
    await expect(
      page.getByText("Your base character artwork (image 1)")
    ).toBeVisible();
    await expect(
      page.getByText("Weapon, armor, or item (image 2)")
    ).toBeVisible();
    await expect(
      page.getByText("Drop image here or click to browse").first()
    ).toBeVisible();
  });

  test("asks for a fal key before anything can be forged", async ({ page }) => {
    await expect(page.getByLabel("Your fal.ai key")).toBeVisible();
    await expect(page.getByText(/never reaches our server/i)).toBeVisible();
  });

  test("forge button is unavailable until a key is present", async ({
    page,
  }) => {
    await expect(page.getByText("⚒ Forge Equipment")).not.toBeVisible();
  });
});

/** Uploads go straight to fal on the user's key, so these need a real one. */
test.describe("Character Upload Flow", () => {
  needsFalKey();

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await pasteFalKey(page);
  });

  test("upload character image shows analyzing state", async ({ page }) => {
    await selectCharacterFile(page);

    await expect(page.getByText("Analyzing character...")).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText(/📐/).first()).toBeVisible({ timeout: 30_000 });
  });

  test("upload equipment image shows AI analysis section", async ({ page }) => {
    await uploadCharacter(page);
    await selectEquipmentFile(page);

    await expect(page.getByText("Analyzing...")).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText("AI Analysis")).toBeVisible({
      timeout: 30_000,
    });
  });

  test("the key can be cleared again", async ({ page }) => {
    await page.getByRole("button", { name: "Clear key" }).click();
    await expect(page.getByLabel("Your fal.ai key")).toBeVisible();
  });
});
