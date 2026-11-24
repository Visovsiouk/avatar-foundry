import { describe, it, expect } from "vitest";
import { createFalClient } from "@fal-ai/client";
import { checkResult } from "@/lib/self-check";
import type { AnalysisClient } from "@/lib/analysis";

/**
 * The self-check prompt, measured against real images.
 *
 * Unit tests can prove that a reported `itemCount` of 2 becomes a "duplicate"
 * issue. They cannot prove the vision model actually *says* 2 when there are
 * two bows in the picture — and on the first version of this prompt it did
 * not. It answered `itemCount: 1` for an image containing two complete,
 * clearly separate bows, which would have shipped a checker that reassured
 * people about exactly the failure it existed to catch.
 *
 * Making the model enumerate what it sees before counting fixed it. This test
 * pins that, because it is a property of the prompt wording and nothing else
 * in the suite can detect a regression in it.
 *
 * Opt-in: spends money, needs the network, and is gated on `FAL_E2E_KEY` the
 * same way the Playwright specs are.
 *
 *   FAL_E2E_KEY=... npm run test:live
 *
 * The URLs are fal results uploaded with `expiresIn: "never"`, so they
 * persist. If one ever 404s, regenerate a pair and update them — the point is
 * the comparison, not these specific pictures.
 */

const KEY = process.env.FAL_E2E_KEY ?? "";

/** A real forge that came back with TWO complete bows instead of one. */
const TWO_BOWS =
  "https://v3b.fal.media/files/b/0ab33d88/jw3aaRGx1CeAf51LL21Ay_1795188561398.png";

/** The same placement, same run, correct: one bow. */
const ONE_BOW =
  "https://v3b.fal.media/files/b/0ab33d85/Pjbg7YyNydI2YO1CujzPz_EjEJ3lFD.png";

const LONGBOW = { itemType: "longbow", category: "held-weapon" };

describe.skipIf(!KEY)("self-check, against real generations", () => {
  const client = createFalClient({
    credentials: KEY,
  }) as unknown as AnalysisClient;

  it("flags an image containing two of the weapon", { timeout: 120_000 }, async () => {
    const result = await checkResult(client, TWO_BOWS, LONGBOW);
    expect(result.checked).toBe(true);
    expect(result.issues.map((i) => i.kind)).toContain("duplicate");
  });

  it("leaves a correct image alone", { timeout: 120_000 }, async () => {
    // The other half of the contract, and the more important one: a checker
    // that cried wolf on good pictures would be ignored within a day.
    const result = await checkResult(client, ONE_BOW, LONGBOW);
    expect(result.checked).toBe(true);
    expect(result.issues).toEqual([]);
  });
});
