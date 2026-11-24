/**
 * Looks at the finished image and says what is wrong with it.
 *
 * The pipeline can verify everything up to the moment the model runs — the
 * grip quadrant, the pose asset, the prompt — and nothing after it. That gap
 * is where the failures people actually notice live: a measured run produced
 * a character holding two bows, a pair of hands fused into one mass, and a
 * crossbow with its limbs missing. Every one of those was a successful
 * generation by every check the code had.
 *
 * So this runs the result back through the same vision router the analysis
 * uses and reports what it sees. It does not retry and it does not withhold
 * the image: the user paid for those pixels and may well be happy with them.
 * It attaches a warning so a bad roll is visible at a glance instead of being
 * something you notice later.
 *
 * Costs one vision call per forge, which is a small fraction of a Pro
 * generation. A failure *of the check itself* is swallowed — not being able
 * to grade the picture is no reason to withhold it.
 */

import { parseVLMResponse } from "./vlm";
import { VISION_ENDPOINT, type AnalysisClient } from "./analysis";
import { describeError } from "./errors";

export interface ResultIssue {
  /** Stable key, so the UI can style or filter without matching prose. */
  kind: "duplicate" | "missing" | "face-hidden" | "hands" | "wrong-item";
  /** Shown to the user, in plain language. */
  message: string;
}

export interface SelfCheck {
  issues: ResultIssue[];
  /** False when the check could not run — not a verdict of "fine". */
  checked: boolean;
}

export const CLEAN: SelfCheck = { issues: [], checked: true };

function prompt(itemType: string, expectHeld: boolean): string {
  const item = itemType || "item";
  return `You are inspecting a generated fantasy character illustration for mistakes.

The picture was supposed to show ONE character equipped with ONE ${item}.

Respond in EXACTLY this JSON format, nothing else:
{
  "weaponsSeen": [<one short string per separate weapon, saying where it is — e.g. "a bow held in the left hand", "a second bow on the right side">],
  "itemCount": <the number of entries in weaponsSeen>,
  "faceVisible": <true if the character's face is fully visible and not covered by anything, false otherwise>,
  "handsLookRight": <true if every visible hand looks like a normal hand with a normal number of fingers, false if any hand is fused, melted, has extra or missing fingers, or grips nothing convincingly>,
  "itemLooksComplete": <true if the ${item} looks like a complete, coherent ${item}, false if parts of it are missing or it has turned into a different object>
}

Rules:
- Fill in "weaponsSeen" FIRST, by scanning the whole picture from left to
  right. Do not assume there is only one. Duplicated weapons are a common
  fault in images like this, and the duplicate is often floating unheld, off
  to one side, or behind an arm. List every one you can see, then count them.
- A single ${item} partly hidden behind the character is still one entry.
- Judge "handsLookRight" strictly. Melted or fused fingers are the other
  common fault.
${expectHeld ? `- The ${item} is meant to be held by the character. A copy lying nearby or floating unheld still counts as a separate weapon.` : ""}
- Answer only with the JSON object.`;
}

interface Reported {
  itemCount?: unknown;
  faceVisible?: unknown;
  handsLookRight?: unknown;
  itemLooksComplete?: unknown;
}

/**
 * Turns the model's answers into issues.
 *
 * Only unambiguous negatives become issues. A missing or unparseable field is
 * treated as "no complaint" rather than a fault, because the alternative is
 * warning people about perfectly good pictures every time the router phrases
 * its answer differently — and a warning nobody trusts is worse than none.
 */
export function issuesFrom(
  reported: Reported,
  itemType: string
): ResultIssue[] {
  const item = itemType || "item";
  const issues: ResultIssue[] = [];

  const count =
    typeof reported.itemCount === "number"
      ? reported.itemCount
      : Number(reported.itemCount);

  if (Number.isFinite(count)) {
    if (count > 1) {
      issues.push({
        kind: "duplicate",
        message: `There look to be ${count} ${item}s in the picture instead of one.`,
      });
    } else if (count === 0) {
      issues.push({
        kind: "missing",
        message: `The ${item} does not appear in the picture.`,
      });
    }
  }

  if (reported.faceVisible === false) {
    issues.push({
      kind: "face-hidden",
      message: "The character's face is covered or obscured.",
    });
  }

  if (reported.handsLookRight === false) {
    issues.push({
      kind: "hands",
      message: "The hands look malformed.",
    });
  }

  if (reported.itemLooksComplete === false) {
    issues.push({
      kind: "wrong-item",
      message: `The ${item} does not look complete — parts of it may be missing.`,
    });
  }

  return issues;
}

/**
 * How long the inspection gets before the result is handed over ungraded.
 *
 * The check runs *after* the image exists and has been paid for, so anything
 * it does from here is a bonus. Awaiting it without a bound makes it a
 * liability instead: when fal's vision queue backed up, generated images sat
 * unreturned behind a grading call, and the user would have watched a
 * spinner for a picture that was already finished and billed. Twenty seconds
 * is generous for a call that normally takes three.
 */
export const CHECK_TIMEOUT_MS = 20_000;

/** Resolves to `null` after `ms`, so a caller can race it. */
function expireAfter(ms: number): Promise<null> {
  return new Promise((resolve) => setTimeout(() => resolve(null), ms));
}

export async function checkResult(
  client: AnalysisClient,
  imageUrl: string,
  { itemType, category }: { itemType: string; category: string },
  timeoutMs: number = CHECK_TIMEOUT_MS
): Promise<SelfCheck> {
  const expectHeld = category === "held-weapon" || category === "shield";

  try {
    const result = await Promise.race([
      client.subscribe(VISION_ENDPOINT, {
        input: { prompt: prompt(itemType, expectHeld), image_url: imageUrl },
        logs: true,
      }),
      expireAfter(timeoutMs),
    ]);

    if (!result) {
      console.warn(
        `[Self-check] Gave up after ${timeoutMs}ms — returning the image ungraded.`
      );
      return { issues: [], checked: false };
    }

    const payload = (result.data ?? {}) as Record<string, unknown>;
    const output = typeof payload.output === "string" ? payload.output : "";
    console.log("[Self-check] Raw:", output);

    const parsed = parseVLMResponse<Reported>(output);
    // Prose instead of JSON. There is nothing reliable to grade, and guessing
    // from keywords would produce exactly the untrustworthy warnings this is
    // meant to avoid.
    if (!parsed) return { issues: [], checked: false };

    return { issues: issuesFrom(parsed, itemType), checked: true };
  } catch (err) {
    console.error("[Self-check] Could not inspect the result:", describeError(err));
    return { issues: [], checked: false };
  }
}
