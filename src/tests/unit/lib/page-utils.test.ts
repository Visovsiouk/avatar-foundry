import { describe, it, expect } from "vitest";
import { detectAspectRatio, getItemTypeOptions, categoryLabel, gripArrow } from "@/lib/page-utils";

// ────────────────────────────────────────────
// detectAspectRatio
// ────────────────────────────────────────────

describe("detectAspectRatio", () => {
  it("detects exact 1:1 square", () => {
    expect(detectAspectRatio(1024, 1024)).toBe("1:1");
  });

  it("detects exact 3:4 portrait", () => {
    expect(detectAspectRatio(768, 1024)).toBe("3:4");
  });

  it("detects exact 2:3 tall portrait", () => {
    expect(detectAspectRatio(682, 1024)).toBe("2:3");
  });

  it("detects exact 9:16 phone", () => {
    expect(detectAspectRatio(576, 1024)).toBe("9:16");
  });

  it("detects exact 4:3 landscape", () => {
    expect(detectAspectRatio(1024, 768)).toBe("4:3");
  });

  it("detects exact 16:9 wide", () => {
    expect(detectAspectRatio(1024, 576)).toBe("16:9");
  });

  it("finds closest for 800x800 → 1:1", () => {
    expect(detectAspectRatio(800, 800)).toBe("1:1");
  });

  it("finds closest for 1920x1080 → 16:9", () => {
    expect(detectAspectRatio(1920, 1080)).toBe("16:9");
  });

  it("finds closest for 600x800 → 3:4", () => {
    expect(detectAspectRatio(600, 800)).toBe("3:4");
  });

  it("finds closest for very tall 400x1000 → 9:16", () => {
    expect(detectAspectRatio(400, 1000)).toBe("9:16");
  });

  it("handles 1x1 edge case", () => {
    expect(detectAspectRatio(1, 1)).toBe("1:1");
  });
});

// ────────────────────────────────────────────
// getItemTypeOptions
// ────────────────────────────────────────────

describe("getItemTypeOptions", () => {
  it("returns weapon options for held-weapon", () => {
    const options = getItemTypeOptions("held-weapon");
    expect(options).toContain("longsword");
    expect(options).toContain("greatsword");
    expect(options).toContain("longbow");
    expect(options).toContain("crossbow");
    expect(options.length).toBeGreaterThan(25);
  });

  it("returns shield options", () => {
    const options = getItemTypeOptions("shield");
    expect(options).toContain("round shield");
    expect(options).toContain("buckler");
    expect(options).toHaveLength(5);
  });

  it("returns head armor options", () => {
    const options = getItemTypeOptions("worn-head");
    expect(options).toContain("plate helmet");
    expect(options).toContain("crown");
    expect(options).toHaveLength(8);
  });

  it("returns body armor options", () => {
    const options = getItemTypeOptions("worn-body");
    expect(options).toContain("plate armor");
    expect(options).toContain("robe");
    expect(options).toHaveLength(8);
  });

  it("returns hand armor options", () => {
    const options = getItemTypeOptions("worn-hands");
    expect(options).toContain("plate gauntlets");
    expect(options).toHaveLength(4);
  });

  it("returns foot armor options", () => {
    const options = getItemTypeOptions("worn-feet");
    expect(options).toContain("plate boots");
    expect(options).toHaveLength(5);
  });

  it("returns accessory options", () => {
    const options = getItemTypeOptions("accessory");
    expect(options).toContain("amulet");
    expect(options).toContain("ring");
    expect(options).toHaveLength(9);
  });

  it("returns empty array for unknown category", () => {
    expect(getItemTypeOptions("unknown")).toEqual([]);
  });
});

// ────────────────────────────────────────────
// categoryLabel
// ────────────────────────────────────────────

describe("categoryLabel", () => {
  it.each([
    ["held-weapon", "Held Weapon"],
    ["shield", "Shield"],
    ["worn-head", "Head Armor"],
    ["worn-body", "Body Armor"],
    ["worn-hands", "Hand Armor"],
    ["worn-feet", "Foot Armor"],
    ["accessory", "Accessory"],
  ])('"%s" → "%s"', (cat, expected) => {
    expect(categoryLabel(cat)).toBe(expected);
  });

  it("returns input unchanged for unknown categories", () => {
    expect(categoryLabel("unknown-thing")).toBe("unknown-thing");
  });
});

// ────────────────────────────────────────────
// gripArrow
// ────────────────────────────────────────────

describe("gripArrow", () => {
  it.each([
    ["top-left", "↖ top-left"],
    ["top-right", "↗ top-right"],
    ["bottom-left", "↙ bottom-left"],
    ["bottom-right", "↘ bottom-right"],
  ])('"%s" → "%s"', (quadrant, expected) => {
    expect(gripArrow(quadrant)).toBe(expected);
  });

  it("returns input unchanged for unknown quadrants", () => {
    expect(gripArrow("center")).toBe("center");
  });
});
