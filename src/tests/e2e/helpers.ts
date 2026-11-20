import { test, expect, type Page } from "@playwright/test";
import path from "path";

export const FIXTURE_DIR = path.join(__dirname, "..", "fixtures");

/**
 * A real fal key, supplied by the person running the suite.
 *
 * Everything past the upload step spends money on whoever owns this key, so
 * the specs that need it skip themselves when it is absent. That keeps CI free
 * and green rather than failing on a missing secret.
 */
export const FAL_E2E_KEY = process.env.FAL_E2E_KEY ?? "";

/**
 * Skips the enclosing describe/test unless a key was provided.
 *
 * One key covers everything now: uploads, analysis, and generation all bill
 * whoever owns it.
 */
export function needsFalKey() {
  test.skip(
    !FAL_E2E_KEY,
    "Set FAL_E2E_KEY to run specs that upload, analyse, or forge on a real fal account."
  );
}

/** Pastes the key and waits for the validation ping to clear. */
export async function pasteFalKey(page: Page) {
  await page.getByLabel("Your fal.ai key").fill(FAL_E2E_KEY);
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(page.getByText(/fal key active/i)).toBeVisible({
    timeout: 30_000,
  });
}

/** Sets the character file without waiting, so specs can assert the
 * in-between states. */
export async function selectCharacterFile(page: Page) {
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles(path.join(FIXTURE_DIR, "test-character.png"));
}

export async function selectEquipmentFile(page: Page) {
  await page
    .locator('input[type="file"]')
    .nth(1)
    .setInputFiles(path.join(FIXTURE_DIR, "test-equipment.png"));
}

export async function uploadCharacter(page: Page) {
  await selectCharacterFile(page);
  // Framing badge appears once character analysis returns.
  await expect(page.getByText(/📐/).first()).toBeVisible({ timeout: 30_000 });
}
