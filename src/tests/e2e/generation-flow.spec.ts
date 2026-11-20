import { test, expect } from "@playwright/test";
import {
  needsFalKey,
  pasteFalKey,
  uploadCharacter,
  selectEquipmentFile,
} from "./helpers";

test.describe("Generation Flow", () => {
  // This spec runs a real forge and bills a real account. It selects the Dev
  // model to keep the cost down, but it still costs something — hence the gate.
  needsFalKey();

  test("full generation flow: key → upload → analyze → forge → result", async ({
    page,
  }) => {
    await page.goto("/");
    await pasteFalKey(page);

    await uploadCharacter(page);
    await selectEquipmentFile(page);
    await expect(page.getByText("Equipment Placement")).toBeVisible({
      timeout: 30_000,
    });

    // Dev model — cheaper for tests.
    await page.getByText("FLUX.2 Dev Edit").click();

    await page.getByText("⚒ Forge Equipment").click();

    await expect(page.getByText("Forging...").first()).toBeVisible({
      timeout: 10_000,
    });

    // The browser polls fal directly, so this covers the whole queue lifecycle.
    await expect(page.getByText("⬇ Download").first()).toBeVisible({
      timeout: 120_000,
    });

    await expect(page.getByText("🔍 Details")).toBeVisible();
    await expect(page.getByText("↻ Re-forge")).toBeVisible();
  });

  test("the result carries a request id for support", async ({ page }) => {
    await page.goto("/");
    await pasteFalKey(page);

    await uploadCharacter(page);
    await selectEquipmentFile(page);
    await expect(page.getByText("Equipment Placement")).toBeVisible({
      timeout: 30_000,
    });

    await page.getByText("FLUX.2 Dev Edit").click();
    await page.getByText("⚒ Forge Equipment").click();

    await expect(page.getByText("⬇ Download").first()).toBeVisible({
      timeout: 120_000,
    });

    await page.getByText("🔍 Details").click();
    await expect(page.getByText("Request ID")).toBeVisible();
  });
});
