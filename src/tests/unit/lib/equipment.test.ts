import { describe, it, expect } from "vitest";
import {
  getGripWord,
  getItemFlags,
  isGreatWeapon,
  getBeltDescription,
  getAccessoryDescription,
  getTwoHandedDescription,
  PROMPT_TEMPLATES,
} from "@/lib/equipment";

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
// getTwoHandedDescription
// ────────────────────────────────────────────

describe("getTwoHandedDescription", () => {
  it("returns override for axes", () => {
    const desc = getTwoHandedDescription("battle axe", "handle");
    expect(desc).toContain("both hands");
    expect(desc).toContain("near the head");
    expect(desc).toContain("lower handle");
    expect(desc.length).toBeGreaterThan(0);
  });

  it("returns override for staffs", () => {
    const desc = getTwoHandedDescription("staff", "shaft");
    expect(desc).toContain("both hands");
    expect(desc).toContain("spaced apart");
  });

  it("returns override for crossbow", () => {
    const desc = getTwoHandedDescription("crossbow", "grip");
    expect(desc).toContain("trigger housing");
    expect(desc).toContain("aimed forward");
  });

  it("returns empty string for swords (uses default template)", () => {
    expect(getTwoHandedDescription("longsword", "hilt")).toBe("");
    expect(getTwoHandedDescription("greatsword", "hilt")).toBe("");
    expect(getTwoHandedDescription("dagger", "hilt")).toBe("");
  });

  it("returns empty string for bows (no two-hand override)", () => {
    expect(getTwoHandedDescription("longbow", "grip")).toBe("");
  });
});

// ────────────────────────────────────────────
// PROMPT_TEMPLATES — structural invariants
// ────────────────────────────────────────────

describe("PROMPT_TEMPLATES", () => {
  it("has 19 templates total", () => {
    expect(PROMPT_TEMPLATES).toHaveLength(19);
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

  it("bow templates have itemFilter defined", () => {
    const bowIds = ["bow-draw-left", "bow-draw-right", "longbow-draw-left", "longbow-draw-right"];
    for (const id of bowIds) {
      const t = PROMPT_TEMPLATES.find((t) => t.id === id);
      expect(t?.itemFilter).toBeDefined();
    }
  });
});
