import { describe, it, expect } from "vitest";
import {
  ARMED_CHARACTER,
  CHARACTER_FIXTURES,
  FRAMING_SWEEP_WEAPONS,
  REPLACEMENT_SWEEP_WEAPONS,
  SWEEP_CHARACTER,
  WEAPON_FIXTURES,
  caseKey,
  casesForWeapon,
  charactersFor,
  isItemTypeMismatch,
} from "@/lib/eval-matrix";

/**
 * The grid decides what a run costs, in money and in wall time.
 *
 * Worth testing for that reason alone: the harness prepared every character
 * on every run regardless of which were referenced, and on a slow vision
 * router that was minutes of uploads and analysis thrown away before the
 * first generation started.
 */
describe("charactersFor", () => {
  it("uses one character for an ordinary weapon", () => {
    expect(charactersFor("greataxe")).toEqual([SWEEP_CHARACTER]);
  });

  it("adds the armed character for the replacement sweep", () => {
    for (const id of REPLACEMENT_SWEEP_WEAPONS) {
      expect(charactersFor(id), `${id} should test replacement`).toContain(
        ARMED_CHARACTER
      );
    }
  });

  it("keeps the armed character out of the framing sweep", () => {
    // Framing is about how far the pose reference gets cropped. Throwing a
    // replacement into those cases would confound the two.
    for (const id of FRAMING_SWEEP_WEAPONS) {
      expect(charactersFor(id), `${id} framing sweep`).not.toContain(
        ARMED_CHARACTER
      );
    }
  });

  it("only ever names characters that exist", () => {
    // A typo here would fail at upload time, mid-run, after spending.
    const known = new Set(CHARACTER_FIXTURES.map((c) => c.id));
    for (const weapon of WEAPON_FIXTURES) {
      for (const id of charactersFor(weapon.id)) {
        expect(known.has(id), `${weapon.id} wants missing character ${id}`).toBe(
          true
        );
      }
    }
  });

  it("never repeats a character for one weapon", () => {
    // A duplicate would silently double that weapon's share of the run.
    for (const weapon of WEAPON_FIXTURES) {
      const ids = charactersFor(weapon.id);
      expect(new Set(ids).size, `${weapon.id} repeats a character`).toBe(
        ids.length
      );
    }
  });
});

describe("casesForWeapon", () => {
  it("expands to one case per character and template", () => {
    const cases = casesForWeapon("axe", ["two-hands", "at-hip"], ["a", "b"]);
    expect(cases).toHaveLength(4);
    expect(new Set(cases.map((c) => c.key)).size).toBe(4);
  });

  it("builds keys that survive across runs", () => {
    // Comparing a before and an after is a join on this key.
    expect(caseKey("axe", "upper-body", "two-hands")).toBe(
      "axe__upper-body__two-hands"
    );
  });
});

describe("isItemTypeMismatch", () => {
  it("accepts a harmless synonym", () => {
    expect(isItemTypeMismatch("greataxe", "great axe")).toBe(false);
    expect(isItemTypeMismatch("war hammer", "warhammer")).toBe(false);
  });

  it("flags a genuinely different weapon", () => {
    expect(isItemTypeMismatch("halberd", "glaive")).toBe(true);
  });

  it("treats an empty answer as a mismatch", () => {
    expect(isItemTypeMismatch("longsword", "")).toBe(true);
  });
});
