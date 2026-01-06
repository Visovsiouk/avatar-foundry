import { describe, it, expect } from "vitest";
import { suggestAspectRatio } from "@/components/AspectRatioSelector";

describe("suggestAspectRatio", () => {
  describe("worn/accessory categories → 1:1", () => {
    it.each([
      "worn-head", "worn-body", "worn-hands", "worn-feet", "accessory",
    ])("%s returns 1:1 regardless of item type", (category) => {
      expect(suggestAspectRatio("greatsword", category)).toBe("1:1");
    });
  });

  describe("large weapons → 2:3", () => {
    it.each([
      "greatsword", "greataxe", "halberd", "polearm", "spear",
      "pike", "longbow", "staff", "quarterstaff", "trident", "javelin",
    ])('"%s" → "2:3"', (item) => {
      expect(suggestAspectRatio(item, "held-weapon")).toBe("2:3");
    });
  });

  describe("medium weapons → 3:4", () => {
    it.each([
      "longsword", "bastard sword", "battle axe", "war hammer", "crossbow",
    ])('"%s" → "3:4"', (item) => {
      expect(suggestAspectRatio(item, "held-weapon")).toBe("3:4");
    });
  });

  describe("small items → 1:1", () => {
    it.each([
      "dagger", "shortsword", "shortbow", "round shield",
    ])('"%s" → "1:1"', (item) => {
      expect(suggestAspectRatio(item, "held-weapon")).toBe("1:1");
    });
  });

  it("is case-insensitive", () => {
    expect(suggestAspectRatio("GREATSWORD", "held-weapon")).toBe("2:3");
    expect(suggestAspectRatio("Longsword", "held-weapon")).toBe("3:4");
  });
});
