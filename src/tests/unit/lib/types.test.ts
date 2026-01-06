import { describe, it, expect } from "vitest";
import { ASPECT_RATIO_SIZES, ASPECT_RATIO_VALUES, AVAILABLE_MODELS } from "@/lib/types";

describe("ASPECT_RATIO_SIZES", () => {
  it("has all 6 ratios", () => {
    const keys = Object.keys(ASPECT_RATIO_SIZES);
    expect(keys).toHaveLength(6);
    expect(keys).toContain("1:1");
    expect(keys).toContain("3:4");
    expect(keys).toContain("2:3");
    expect(keys).toContain("9:16");
    expect(keys).toContain("4:3");
    expect(keys).toContain("16:9");
  });

  it("has correct dimensions for 1:1", () => {
    expect(ASPECT_RATIO_SIZES["1:1"]).toEqual({ width: 1024, height: 1024 });
  });

  it("all values have width and height as numbers", () => {
    for (const [, size] of Object.entries(ASPECT_RATIO_SIZES)) {
      expect(typeof size.width).toBe("number");
      expect(typeof size.height).toBe("number");
      expect(size.width).toBeGreaterThan(0);
      expect(size.height).toBeGreaterThan(0);
    }
  });

  it("portrait ratios have height > width", () => {
    expect(ASPECT_RATIO_SIZES["3:4"].height).toBeGreaterThan(ASPECT_RATIO_SIZES["3:4"].width);
    expect(ASPECT_RATIO_SIZES["2:3"].height).toBeGreaterThan(ASPECT_RATIO_SIZES["2:3"].width);
    expect(ASPECT_RATIO_SIZES["9:16"].height).toBeGreaterThan(ASPECT_RATIO_SIZES["9:16"].width);
  });

  it("landscape ratios have width > height", () => {
    expect(ASPECT_RATIO_SIZES["4:3"].width).toBeGreaterThan(ASPECT_RATIO_SIZES["4:3"].height);
    expect(ASPECT_RATIO_SIZES["16:9"].width).toBeGreaterThan(ASPECT_RATIO_SIZES["16:9"].height);
  });
});

describe("ASPECT_RATIO_VALUES", () => {
  it("has 6 entries", () => {
    expect(ASPECT_RATIO_VALUES).toHaveLength(6);
  });

  it("each entry has value and ratio", () => {
    for (const entry of ASPECT_RATIO_VALUES) {
      expect(entry.value).toBeTruthy();
      expect(typeof entry.ratio).toBe("number");
    }
  });

  it("ratios match their aspect ratio names", () => {
    const byValue = Object.fromEntries(ASPECT_RATIO_VALUES.map((e) => [e.value, e.ratio]));
    expect(byValue["1:1"]).toBeCloseTo(1.0);
    expect(byValue["3:4"]).toBeCloseTo(0.75);
    expect(byValue["2:3"]).toBeCloseTo(2 / 3);
    expect(byValue["9:16"]).toBeCloseTo(9 / 16);
    expect(byValue["4:3"]).toBeCloseTo(4 / 3);
    expect(byValue["16:9"]).toBeCloseTo(16 / 9);
  });
});

describe("AVAILABLE_MODELS", () => {
  it("has 3 models", () => {
    expect(AVAILABLE_MODELS).toHaveLength(3);
  });

  it("exactly one model is recommended", () => {
    const recommended = AVAILABLE_MODELS.filter((m) => m.recommended);
    expect(recommended).toHaveLength(1);
    expect(recommended[0].id).toBe("flux2-pro-edit");
  });

  it("all models have required fields", () => {
    for (const model of AVAILABLE_MODELS) {
      expect(model.id).toBeTruthy();
      expect(model.name).toBeTruthy();
      expect(model.description).toBeTruthy();
      expect(model.price).toBeTruthy();
    }
  });

  it("has no duplicate IDs", () => {
    const ids = AVAILABLE_MODELS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
