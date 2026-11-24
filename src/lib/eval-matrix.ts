import type { ItemCategory } from "./types";
import type { ItemAxis, WeaponClass } from "./weapon-class";
import type { ResultIssue } from "./self-check";

/**
 * The fixture set and case expansion behind the `/eval` harness.
 *
 * Why this exists: every change to a prompt or a pose reference is a guess
 * until you can run the same grid before and after and compare. Judging by eye
 * on whatever weapon happens to be open conflates "this prompt is better" with
 * "this roll was luckier", and the paths that are actually broken — two-handed,
 * bows, crossbows — are exactly the ones nobody reaches for when spot-checking.
 *
 * Kept pure and separate from the page so the grid can be unit-tested and so
 * the cost of a run is predictable before you start it.
 */

export interface WeaponFixture {
  id: string;
  path: string;
  /**
   * What the analyser is expected to report.
   *
   * Not used to drive the run — the harness resolves placements from the
   * *actual* analysis, exactly as the app does. It is recorded so that a
   * misidentification shows up as its own finding rather than silently
   * changing which placements were tested.
   */
  expect: { itemType: string; category: ItemCategory };
  /** Why this fixture is in the set, shown in the report. */
  note?: string;
}

export interface CharacterFixture {
  id: string;
  path: string;
  expect: { framing: string };
}

export const WEAPON_FIXTURES: WeaponFixture[] = [
  {
    id: "longsword",
    path: "/eval/longsword.png",
    expect: { itemType: "longsword", category: "held-weapon" },
    note: "Baseline one-hander — the path that already works.",
  },
  {
    id: "greatsword",
    path: "/eval/greatsword.png",
    expect: { itemType: "greatsword", category: "held-weapon" },
  },
  {
    id: "greataxe",
    path: "/eval/greataxe.png",
    expect: { itemType: "greataxe", category: "held-weapon" },
    note: "Two-handed, but the only two-handed pose asset is a sword.",
  },
  {
    id: "warhammer",
    path: "/eval/warhammer.png",
    expect: { itemType: "war hammer", category: "held-weapon" },
  },
  {
    id: "halberd",
    path: "/eval/halberd.png",
    expect: { itemType: "halberd", category: "held-weapon" },
    note: "Polearm geometry — hands spaced far apart on a long shaft.",
  },
  {
    id: "quarterstaff",
    path: "/eval/quarterstaff.png",
    expect: { itemType: "quarterstaff", category: "held-weapon" },
    note: "Vertical, so the grip sits on the centre line.",
  },
  {
    id: "longbow",
    path: "/eval/longbow.png",
    expect: { itemType: "longbow", category: "held-weapon" },
  },
  {
    id: "shortbow",
    path: "/eval/shortbow.png",
    expect: { itemType: "shortbow", category: "held-weapon" },
  },
  {
    id: "shortbow-sideways",
    path: "/eval/shortbow-sideways.png",
    expect: { itemType: "shortbow", category: "held-weapon" },
    note: "Uploaded lying flat. Nothing in the pipeline stands it upright.",
  },
  {
    id: "crossbow",
    path: "/eval/crossbow.png",
    expect: { itemType: "crossbow", category: "held-weapon" },
    note: "No crossbow pose asset exists — falls back to the sword pose.",
  },
  {
    id: "kite-shield",
    path: "/eval/kite-shield.png",
    expect: { itemType: "kite shield", category: "shield" },
  },
  {
    id: "dagger",
    path: "/eval/dagger.png",
    expect: { itemType: "dagger", category: "held-weapon" },
    note: "Should not be offered a two-handed placement.",
  },
];

export const CHARACTER_FIXTURES: CharacterFixture[] = [
  {
    id: "full-body",
    path: "/eval/character-full-body.png",
    expect: { framing: "full-body" },
  },
  {
    id: "upper-body",
    path: "/eval/character-upper-body.png",
    expect: { framing: "upper-body" },
  },
  {
    id: "portrait",
    path: "/eval/character-portrait.png",
    expect: { framing: "portrait" },
  },
  {
    id: "armed",
    path: "/eval/character-armed.png",
    expect: { framing: "full-body" },
  },
];

/**
 * The character who is already holding something.
 *
 * Every other fixture has empty hands, which was a mistake dressed up as
 * rigour: it kept each placement from "fighting an existing weapon", and in
 * doing so excluded the most common real upload there is. Finished character
 * art usually has a weapon in it. Because nothing in the grid did, the
 * pipeline went a long way without ever telling the model to take the old one
 * off — it would keep both, or fuse them into one object.
 */
export const ARMED_CHARACTER = "armed";

/** Weapons also run against the armed character, to exercise replacement. */
export const REPLACEMENT_SWEEP_WEAPONS = ["quarterstaff", "longsword"];

/**
 * The character every weapon is swept against.
 *
 * One character for the main sweep keeps the grid at roughly forty cases
 * instead of a hundred and twenty. Framing gets its own narrow sweep below
 * rather than multiplying through the whole grid, because framing only feeds
 * one thing — how far the pose reference is cropped — and that does not
 * interact with weapon class.
 */
export const SWEEP_CHARACTER = "upper-body";

/** Weapons re-run against every framing, to exercise the pose-ref crop. */
export const FRAMING_SWEEP_WEAPONS = ["greatsword", "longbow"];

export interface EvalCase {
  /** Stable identity, so a case can be matched across two runs. */
  key: string;
  weaponId: string;
  characterId: string;
  templateId: string;
}

export function caseKey(
  weaponId: string,
  characterId: string,
  templateId: string
): string {
  return `${weaponId}__${characterId}__${templateId}`;
}

/**
 * Expand one weapon's resolved placements into cases.
 *
 * Takes the template ids rather than resolving them here: resolution needs the
 * analyser's answer, which is async and belongs to the runner.
 */
export function casesForWeapon(
  weaponId: string,
  templateIds: string[],
  characterIds: string[]
): EvalCase[] {
  return characterIds.flatMap((characterId) =>
    templateIds.map((templateId) => ({
      key: caseKey(weaponId, characterId, templateId),
      weaponId,
      characterId,
      templateId,
    }))
  );
}

/** Which characters a given weapon is run against. */
export function charactersFor(weaponId: string): string[] {
  if (FRAMING_SWEEP_WEAPONS.includes(weaponId)) {
    // The framing sweep is about how far the pose reference gets cropped, and
    // the armed character would confound that with a replacement.
    return CHARACTER_FIXTURES.filter((c) => c.id !== ARMED_CHARACTER).map(
      (c) => c.id
    );
  }
  return REPLACEMENT_SWEEP_WEAPONS.includes(weaponId)
    ? [SWEEP_CHARACTER, ARMED_CHARACTER]
    : [SWEEP_CHARACTER];
}

export type CaseStatus = "pending" | "running" | "done" | "failed";

export interface CaseResult extends EvalCase {
  status: CaseStatus;
  /** Populated once the forge returns. */
  imageUrl?: string;
  fullPrompt?: string;
  poseRef?: string;
  mirrored?: boolean;
  error?: string;
  elapsedMs?: number;
  /** What the post-generation inspection found, if anything. */
  issues?: ResultIssue[];
  /**
   * Whether the inspection ran at all.
   *
   * Recorded separately from `issues` because "nothing wrong" and "could not
   * tell" look identical otherwise — a run reporting zero problems would be
   * equally consistent with the pipeline being fixed and with every check
   * silently erroring.
   */
  checked?: boolean;
}

export interface WeaponAnalysis {
  weaponId: string;
  itemType: string;
  category: string;
  gripQuadrant: string;
  description: string;
  /**
   * Shape, grip and size. Recorded in the exported report because this, not
   * the item's name, is what decides which placements were offered — so a run
   * that looks wrong is usually explained here rather than in the prompt.
   */
  weapon: WeaponClass;
  /** How the fixture was lying, which decides whether it got stood upright. */
  axis: ItemAxis;
  /** True when the analyser disagreed with the fixture's `expect`. */
  mismatch: boolean;
}

/** Loose comparison — the analyser saying "battle axe" for "greataxe" is a
 * near miss worth seeing, but "glaive" is a real failure. Exact-matching would
 * flag every harmless synonym, so this only asks that one contains the other. */
export function isItemTypeMismatch(expected: string, actual: string): boolean {
  const e = expected.toLowerCase().replace(/\s+/g, "");
  const a = actual.toLowerCase().replace(/\s+/g, "");
  if (!a) return true;
  return !e.includes(a) && !a.includes(e);
}
