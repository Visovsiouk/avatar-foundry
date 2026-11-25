import { describe, it, expect } from "vitest";
import {
  getGripWord,
  getItemFlags,
  isGreatWeapon,
  getBeltDescription,
  getAccessoryDescription,
  getTwoHandedGrip,
  PROMPT_TEMPLATES,
  resolveTemplates,
} from "@/lib/equipment";
import { EQUIPMENT_CATEGORIES } from "@/lib/analysis";
import { WEAPON_SHAPES, inferWeaponClass } from "@/lib/weapon-class";
import { getItemTypeOptions } from "@/lib/page-utils";
import { existsSync } from "node:fs";
import { join } from "node:path";

// ────────────────────────────────────────────
// getGripWord
// ────────────────────────────────────────────

describe("getGripWord", () => {
  it.each([
    ["longsword", "hilt"],
    ["greatsword", "hilt"],
    ["dagger", "hilt"],
    ["rapier", "hilt"],
    ["katana", "hilt"],
    ["scimitar", "hilt"],
    ["battle axe", "handle"],
    ["war hammer", "handle"],
    ["mace", "handle"],
    ["flail", "handle"],
    ["morningstar", "handle"],
    ["staff", "shaft"],
    ["wand", "shaft"],
    ["scepter", "shaft"],
    ["spear", "shaft"],
    ["halberd", "shaft"],
    ["polearm", "shaft"],
    ["shield", "straps"],
    ["buckler", "straps"],
    ["bow", "grip"],
    ["crossbow", "grip"],
    ["longbow", "grip"],
    ["shortbow", "grip"],
  ])('"%s" → "%s"', (item, expected) => {
    expect(getGripWord(item)).toBe(expected);
  });

  it("returns 'grip' as default for unknown items", () => {
    expect(getGripWord("gauntlet")).toBe("grip");
    expect(getGripWord("ring")).toBe("grip");
  });

  it("is case-insensitive", () => {
    expect(getGripWord("LONGSWORD")).toBe("hilt");
    expect(getGripWord("Staff")).toBe("shaft");
    expect(getGripWord("SHIELD")).toBe("straps");
  });
});

// ────────────────────────────────────────────
// getItemFlags
// ────────────────────────────────────────────

describe("getItemFlags", () => {
  it("identifies swords", () => {
    const flags = getItemFlags("longsword");
    expect(flags.isSword).toBe(true);
    expect(flags.isAxeOrHammer).toBe(false);
    expect(flags.isStaff).toBe(false);
    expect(flags.isBow).toBe(false);
    expect(flags.isCrossbow).toBe(false);
    expect(flags.isShield).toBe(false);
  });

  it("identifies greatsword as sword", () => {
    expect(getItemFlags("greatsword").isSword).toBe(true);
  });

  it("identifies axes and hammers", () => {
    expect(getItemFlags("battle axe").isAxeOrHammer).toBe(true);
    expect(getItemFlags("war hammer").isAxeOrHammer).toBe(true);
    expect(getItemFlags("mace").isAxeOrHammer).toBe(true);
    expect(getItemFlags("flail").isAxeOrHammer).toBe(true);
  });

  it("identifies staffs", () => {
    expect(getItemFlags("staff").isStaff).toBe(true);
    expect(getItemFlags("halberd").isStaff).toBe(true);
    expect(getItemFlags("wand").isStaff).toBe(true);
  });

  it("crossbow is isCrossbow but NOT isBow", () => {
    const flags = getItemFlags("crossbow");
    expect(flags.isCrossbow).toBe(true);
    expect(flags.isBow).toBe(false);
  });

  it("shortbow is isBow but NOT isCrossbow", () => {
    const flags = getItemFlags("shortbow");
    expect(flags.isBow).toBe(true);
    expect(flags.isCrossbow).toBe(false);
  });

  it("longbow is isBow but NOT isCrossbow", () => {
    const flags = getItemFlags("longbow");
    expect(flags.isBow).toBe(true);
    expect(flags.isCrossbow).toBe(false);
  });

  it("identifies shields", () => {
    expect(getItemFlags("shield").isShield).toBe(true);
    expect(getItemFlags("buckler").isShield).toBe(true);
  });

  it("returns all false for unknown items", () => {
    const flags = getItemFlags("plate helmet");
    expect(Object.values(flags).every((v) => v === false)).toBe(true);
  });
});

// ────────────────────────────────────────────
// isGreatWeapon
// ────────────────────────────────────────────

describe("isGreatWeapon", () => {
  it.each([
    "greatsword", "zweihander", "claymore", "greataxe", "great axe",
    "halberd", "polearm", "pike", "glaive", "longbow",
    "staff", "quarterstaff", "great hammer", "maul",
  ])('"%s" is a great weapon', (item) => {
    expect(isGreatWeapon(item)).toBe(true);
  });

  it.each([
    "longsword", "shortsword", "dagger", "battle axe",
    "war hammer", "shortbow", "crossbow", "shield",
  ])('"%s" is NOT a great weapon', (item) => {
    expect(isGreatWeapon(item)).toBe(false);
  });

  it("is case-insensitive", () => {
    expect(isGreatWeapon("GREATSWORD")).toBe(true);
    expect(isGreatWeapon("Longbow")).toBe(true);
  });

  it("returns false for empty string", () => {
    expect(isGreatWeapon("")).toBe(false);
  });
});

// ────────────────────────────────────────────
// getBeltDescription
// ────────────────────────────────────────────

describe("getBeltDescription", () => {
  it("returns scabbard description for swords", () => {
    const desc = getBeltDescription("longsword", "hilt");
    expect(desc).toContain("scabbard");
    expect(desc).toContain("belt");
    expect(desc).toContain("longsword");
    expect(desc).toContain("hilt");
  });

  it("returns belt loop description for axes", () => {
    const desc = getBeltDescription("battle axe", "handle");
    expect(desc).toContain("belt");
    expect(desc).toContain("leather loop");
    expect(desc).toContain("battle axe");
  });

  it("returns back/belt description for staffs", () => {
    const desc = getBeltDescription("staff", "shaft");
    expect(desc).toContain("back or belt");
    expect(desc).toContain("diagonally");
  });

  it("returns slung description for bows", () => {
    const desc = getBeltDescription("shortbow", "grip");
    expect(desc).toContain("slung");
    expect(desc).toContain("shoulder to hip");
  });

  it("returns generic belt description for unknown items", () => {
    const desc = getBeltDescription("trident", "grip");
    expect(desc).toContain("belt or hip");
    expect(desc).toContain("trident");
  });
});

// ────────────────────────────────────────────
// getAccessoryDescription
// ────────────────────────────────────────────

describe("getAccessoryDescription", () => {
  it("describes ring on finger", () => {
    const desc = getAccessoryDescription("ring");
    expect(desc).toContain("finger");
    expect(desc).toContain("ring");
  });

  it("describes amulet around neck", () => {
    const desc = getAccessoryDescription("amulet");
    expect(desc).toContain("neck");
    expect(desc).toContain("chain or cord");
  });

  it("describes necklace around neck", () => {
    expect(getAccessoryDescription("necklace")).toContain("neck");
  });

  it("describes pendant around neck", () => {
    expect(getAccessoryDescription("pendant")).toContain("neck");
  });

  it("describes belt at waist", () => {
    expect(getAccessoryDescription("belt")).toContain("waist");
  });

  it("describes sash at waist", () => {
    expect(getAccessoryDescription("sash")).toContain("waist");
  });

  it("describes cape on shoulders", () => {
    const desc = getAccessoryDescription("cape");
    expect(desc).toContain("shoulders");
    expect(desc).toContain("back");
  });

  it("describes cloak on shoulders", () => {
    expect(getAccessoryDescription("cloak")).toContain("shoulders");
  });

  it("describes bracelet on wrist", () => {
    expect(getAccessoryDescription("bracelet")).toContain("wrist");
  });

  it("describes bangle on wrist", () => {
    expect(getAccessoryDescription("bangle")).toContain("wrist");
  });

  it("returns generic description for unknown accessories", () => {
    const desc = getAccessoryDescription("earring");
    expect(desc).toContain("earring");
    expect(desc).toContain("clearly visible");
  });
});

// ────────────────────────────────────────────
// getTwoHandedGrip
// ────────────────────────────────────────────

/**
 * This replaced `getTwoHandedDescription`, which returned a whole replacement
 * prompt rather than a clause. Those tests asserted the override was
 * non-empty; they could not have caught the actual defect, which was that the
 * override silently dropped the image-role scaffold around it. The assertion
 * that matters now is that the clause only ever describes hands.
 */
describe("getTwoHandedGrip", () => {
  it("puts the upper hand under the head for axes and hammers", () => {
    const grip = getTwoHandedGrip(
      { shape: "axe-or-hammer", grip: "two-handed", isLarge: true },
      "handle"
    );
    expect(grip).toContain("below the head");
    expect(grip).toContain("bottom of the handle");
  });

  it("spaces the hands wide for polearms", () => {
    const grip = getTwoHandedGrip(
      { shape: "polearm", grip: "two-handed", isLarge: true },
      "shaft"
    );
    expect(grip).toContain("spaced far apart");
    expect(grip).toContain("shoulder width");
  });

  it("braces the stock for crossbows", () => {
    const grip = getTwoHandedGrip(
      { shape: "crossbow", grip: "two-handed", isLarge: false },
      "grip"
    );
    expect(grip).toContain("stock is pressed into the shoulder");
    expect(grip).toContain("underneath the forestock");
  });

  it("falls back to crossguard and pommel for blades", () => {
    const grip = getTwoHandedGrip(
      { shape: "blade", grip: "two-handed", isLarge: true },
      "hilt"
    );
    expect(grip).toContain("below the crossguard");
    expect(grip).toContain("near the pommel");
  });

  it("only ever describes hands, never the scene", () => {
    // The clause is composed into a scaffold that already assigns the image
    // roles and the style-preservation rules. A clause that starts talking
    // about faces or backgrounds means the override has crept back.
    for (const shape of WEAPON_SHAPES) {
      const grip = getTwoHandedGrip(
        { shape, grip: "two-handed", isLarge: true },
        "grip"
      );
      expect(grip, `${shape} clause mentions image roles`).not.toMatch(
        /image [123]|background|art style/i
      );
    }
  });
});

// ────────────────────────────────────────────
// PROMPT_TEMPLATES — structural invariants
// ────────────────────────────────────────────

describe("PROMPT_TEMPLATES", () => {
  it("covers every item category", () => {
    // Replaces a bare `toHaveLength(19)`. That number failed for the one
    // reason a count can fail — someone added a template — and passed for
    // every reason that actually matters, including three of these templates
    // being exact duplicates of three others.
    for (const category of EQUIPMENT_CATEGORIES) {
      const forCategory = PROMPT_TEMPLATES.filter((t) =>
        t.categories.includes(category)
      );
      expect(
        forCategory.length,
        `no placement offered for ${category}`
      ).toBeGreaterThan(0);
    }
  });

  it("every template has required fields", () => {
    for (const t of PROMPT_TEMPLATES) {
      expect(t.id).toBeTruthy();
      expect(t.label).toBeTruthy();
      expect(t.template).toBeTruthy();
      expect(t.gripTarget).toBeTruthy();
      expect(t.categories).toBeInstanceOf(Array);
      expect(t.categories.length).toBeGreaterThan(0);
    }
  });

  it("all template IDs are unique", () => {
    const ids = PROMPT_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("great weapon templates have correct flags", () => {
    const greatTemplates = PROMPT_TEMPLATES.filter((t) => t.onlyGreatWeapons);
    expect(greatTemplates.length).toBeGreaterThanOrEqual(4);
    for (const t of greatTemplates) {
      expect(t.categories).toContain("held-weapon");
    }
  });

  it("mirror templates have useMirror: true", () => {
    const mirrorIds = ["left-hand-great", "left-hand", "bow-draw-left", "longbow-draw-left"];
    for (const id of mirrorIds) {
      const t = PROMPT_TEMPLATES.find((t) => t.id === id);
      expect(t?.useMirror).toBe(true);
    }
  });

  it("worn category templates have gripTarget 'none'", () => {
    const wornIds = ["worn-head", "worn-body", "worn-hands", "worn-feet", "accessory"];
    for (const id of wornIds) {
      const t = PROMPT_TEMPLATES.find((t) => t.id === id);
      expect(t?.gripTarget).toBe("none");
    }
  });

  it("shield templates target 'shield' category", () => {
    const shields = PROMPT_TEMPLATES.filter((t) => t.id.startsWith("shield-"));
    expect(shields.length).toBe(2);
    for (const t of shields) {
      expect(t.categories).toContain("shield");
    }
  });

  it("bow templates gate on the weapon class", () => {
    const bowIds = ["bow-draw-left", "bow-draw-right", "longbow-draw-left", "longbow-draw-right"];
    for (const id of bowIds) {
      const t = PROMPT_TEMPLATES.find((t) => t.id === id);
      expect(t?.appliesTo, `${id} has no class gate`).toBeDefined();
    }
  });

  it("leaves no placeholder unfilled for any item type", () => {
    // Placeholders are substituted in `resolveTemplates`, and a missed one
    // reaches the model verbatim as "{twoHandedGrip}".
    for (const category of EQUIPMENT_CATEGORIES) {
      for (const item of getItemTypeOptions(category)) {
        for (const resolved of resolveTemplates(item, category)) {
          expect(
            resolved.prompt,
            `${category}/${item}/${resolved.id} has an unfilled placeholder`
          ).not.toMatch(/\{[a-zA-Z]+\}/);
        }
      }
    }
  });

  it("points every pose reference at a file that exists", () => {
    // A `poseRef` naming a missing file fails the forge *after* the user has
    // committed to it, and leaves the cost estimate stuck on null.
    for (const category of EQUIPMENT_CATEGORIES) {
      for (const item of getItemTypeOptions(category)) {
        for (const resolved of resolveTemplates(item, category)) {
          if (!resolved.poseRef) continue;
          const path = join(process.cwd(), "public", "poses", resolved.poseRef);
          expect(
            existsSync(path),
            `${resolved.id} (${item}) wants missing pose ${resolved.poseRef}`
          ).toBe(true);
        }
      }
    }
  });
});

// ────────────────────────────────────────────
// Class-based placement selection
// ────────────────────────────────────────────

/**
 * Placements are chosen from the weapon's shape and grip, not its name.
 *
 * A measured run read a zweihander as "longsword", a halberd as "battle axe"
 * and a shortbow as "longbow". Under the old name-regex gating each of those
 * silently handed the user the wrong set of buttons and the wrong pose asset.
 * These tests fix the behaviour that makes the misreading survivable: the
 * same misreported name, classified correctly, still routes correctly.
 */
describe("placement routing survives a misread name", () => {
  const idsFor = (item: string, weapon = inferWeaponClass(item)) =>
    resolveTemplates(item, "held-weapon", weapon).map((t) => t.id);

  it("gives a misnamed greatsword the two-handed placements anyway", () => {
    // Reported as "longsword" by the analyser, but seen to be two-handed.
    const ids = idsFor("longsword", {
      shape: "blade",
      grip: "two-handed",
      isLarge: true,
    });
    expect(ids).toContain("two-hands");
    expect(ids).toContain("ceremonial");
    expect(ids).toContain("right-hand-great");
  });

  it("gives a misnamed halberd the polearm pose, not the sword one", () => {
    // Reported as "battle axe", seen to be a polearm.
    const resolved = resolveTemplates("battle axe", "held-weapon", {
      shape: "polearm",
      grip: "two-handed",
      isLarge: true,
    });
    const twoHands = resolved.find((t) => t.id === "two-hands");
    expect(twoHands?.poseRef).toBe("two-hands/polearm.png");
    expect(twoHands?.prompt).toContain("spaced far apart");
  });

  it("gives a misnamed shortbow the short draw, not the longbow one", () => {
    // Reported as "longbow", seen to be compact.
    const ids = idsFor("longbow", {
      shape: "bow",
      grip: "two-handed",
      isLarge: false,
    });
    expect(ids).toContain("bow-draw-right");
    expect(ids).not.toContain("longbow-draw-right");
  });

  it("does not offer a dagger a two-handed grip", () => {
    const ids = idsFor("dagger");
    expect(ids).not.toContain("two-hands");
  });

  it("gives a crossbow the shouldered pose", () => {
    const resolved = resolveTemplates("crossbow", "held-weapon");
    const twoHands = resolved.find((t) => t.id === "two-hands");
    expect(twoHands?.poseRef).toBe("two-hands/crossbow.png");
    // A crossbow is not drawn like a bow and is not slung like a sword.
    expect(resolved.map((t) => t.id)).not.toContain("bow-draw-right");
    expect(resolved.map((t) => t.id)).not.toContain("at-hip");
  });

  /**
   * What each pose asset actually depicts, read off the images.
   *
   * The thing no other test knows. `poseRef` points at a file that exists and
   * is wired to the right template — and that file can still be a picture of
   * a longsword being handed to someone holding an axe. An audit found 19
   * such pairings: only `two-hands` ever gained per-shape references, so
   * every other placement showed a sword whatever the weapon was.
   */
  const DEPICTS: Record<string, string> = {
    "great/right-hand-great.png": "blade",
    "great/ceremonial.png": "blade",
    "great/on-back.png": "blade",
    "hip.png": "blade",
    "two-hands/sword.png": "blade",
    "two-hands/axe.png": "axe-or-hammer",
    "two-hands/polearm.png": "polearm",
    "two-hands/crossbow.png": "crossbow",
    "rest/staff-right.png": "polearm",
    "bow/draw-right.png": "bow",
    "bow/rest-right.png": "bow",
    "bow/crossbow-rest.png": "crossbow",
    "shield/shield-right.png": "shield",
  };

  it("knows what every wired pose asset depicts", () => {
    // Guards the table above against going stale when an asset is added.
    for (const category of EQUIPMENT_CATEGORIES) {
      for (const item of getItemTypeOptions(category)) {
        for (const t of resolveTemplates(item, category)) {
          if (!t.poseRef) continue;
          expect(
            DEPICTS[t.poseRef],
            `no DEPICTS entry for ${t.poseRef} — add one so the fit check covers it`
          ).toBeDefined();
        }
      }
    }
  });

  it("never shows a bow, crossbow or shield weapon the wrong prop", () => {
    // Scoped to the shapes whose silhouette is unmistakable. Blades, axes and
    // polearms still share sword assets for several placements — tracked in
    // docs/handover-pose-assets.md — so asserting those here would fail
    // loudly for a known, documented backlog rather than a regression.
    const strict = ["bow", "crossbow", "shield"];
    for (const item of getItemTypeOptions("held-weapon")) {
      const weapon = inferWeaponClass(item);
      if (!strict.includes(weapon.shape)) continue;
      for (const t of resolveTemplates(item, "held-weapon", weapon)) {
        if (!t.poseRef) continue;
        expect(
          DEPICTS[t.poseRef],
          `${item} (${weapon.shape}) is shown ${t.poseRef} in ${t.id}`
        ).toBe(weapon.shape);
      }
    }
  });

  it("gives a polearm a pose that stands it up", () => {
    // The staff complaint: full height was unreachable because every
    // placement either angled it across the chest or slung it.
    const ids = resolveTemplates("quarterstaff", "held-weapon").map((t) => t.id);
    expect(ids).toContain("staff-upright-right");
    // And it is the default, because the UI auto-selects the first option.
    expect(ids[0]).toBe("staff-upright-right");
  });

  it("offers every held weapon at least one placement", () => {
    for (const item of getItemTypeOptions("held-weapon")) {
      expect(
        idsFor(item).length,
        `${item} has no placement options`
      ).toBeGreaterThan(0);
    }
  });
});

// ────────────────────────────────────────────
// Handedness — the invariants that keep mirror mode honest
// ────────────────────────────────────────────

/**
 * Mirror mode only works if it is applied an odd number of times.
 *
 * Every left-handed placement used to flip four times — mirror the character,
 * use the opposite-handed pose asset, say "LEFT" in the prompt, mirror back —
 * and four flips cancel. `left-hand-great`, `bow-draw-left` and
 * `longbow-draw-left` therefore produced pixel-for-pixel the same kind of
 * result as their right-handed twins: three UI buttons that did nothing.
 *
 * The structural fix is that mirrored templates are now derived from their
 * canonical twin rather than written out. These tests pin the properties that
 * derivation guarantees, so hand-writing one again fails here instead of
 * silently shipping.
 */
describe("mirror-mode handedness", () => {
  /** canonical id → mirrored id */
  const PAIRS: [string, string][] = [
    ["right-hand-great", "left-hand-great"],
    ["right-hand", "left-hand"],
    ["bow-draw-right", "bow-draw-left"],
    ["longbow-draw-right", "longbow-draw-left"],
    ["shield-right", "shield-left"],
  ];

  const byId = (id: string) => PROMPT_TEMPLATES.find((t) => t.id === id);

  it.each(PAIRS)(
    "%s and %s differ only by the mirror flag",
    (canonicalId, mirroredId) => {
      const canonical = byId(canonicalId);
      const mirrored = byId(mirroredId);
      expect(canonical, `${canonicalId} missing`).toBeDefined();
      expect(mirrored, `${mirroredId} missing`).toBeDefined();

      // Same words and same pose asset: the flip is the ONLY difference.
      // A mirrored template pointing at the opposite asset is the original
      // bug, and it is this assertion that catches it.
      expect(mirrored!.template).toBe(canonical!.template);
      expect(mirrored!.poseRef).toBe(canonical!.poseRef);
      expect(mirrored!.gripTarget).toBe(canonical!.gripTarget);
      expect(mirrored!.categories).toEqual(canonical!.categories);
      expect(mirrored!.onlyGreatWeapons).toBe(canonical!.onlyGreatWeapons);
      expect(mirrored!.excludeGreatWeapons).toBe(canonical!.excludeGreatWeapons);

      expect(canonical!.useMirror).toBeFalsy();
      expect(mirrored!.useMirror).toBe(true);
    }
  );

  it("never asks the model for a left-handed pose", () => {
    // The point of mirroring is that the model is only ever shown the easy
    // case. A template that says "LEFT hand" has thrown that away — the model
    // conflates the character's left with the left of the frame, which is the
    // ambiguity this whole mechanism exists to route around.
    for (const template of PROMPT_TEMPLATES) {
      expect(
        template.template,
        `template ${template.id} names the LEFT side to the model`
      ).not.toMatch(/\bLEFT\b/);
    }
  });

  it("gives every mirrored template a pose reference", () => {
    // Mirroring a prompt that does not pin the hand is a no-op: the character
    // is flipped, the model puts the weapon wherever it likes, and the result
    // is flipped back. `left-hand` was exactly this for a long time.
    for (const template of PROMPT_TEMPLATES.filter((t) => t.useMirror)) {
      expect(
        template.poseRef,
        `mirrored template ${template.id} has no pose reference`
      ).toBeTruthy();
    }
  });

  it("has no duplicate placements within a category", () => {
    // Two templates that resolve to the same prompt, pose and mirror flag are
    // two buttons doing one job, which is how the duplicates hid for so long.
    const seen = new Map<string, string>();
    for (const t of PROMPT_TEMPLATES) {
      const signature = [
        t.categories.join(","),
        t.template,
        t.poseRef ?? "",
        String(t.useMirror ?? false),
      ].join("|");
      const previous = seen.get(signature);
      expect(previous, `${t.id} duplicates ${previous}`).toBeUndefined();
      seen.set(signature, t.id);
    }
  });
});
