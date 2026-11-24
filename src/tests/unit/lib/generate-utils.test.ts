import { describe, it, expect } from "vitest";
import { calculateFlips, rotateQuadrant } from "@/lib/generate-utils";

/**
 * The quadrant has to travel with the pixels.
 *
 * It is reported against the uploaded image, and `calculateFlips` mirrors the
 * artwork whenever it disagrees with the template's target. Rotate the image
 * and leave the quadrant behind, and that comparison is made against a
 * reading that no longer describes the picture — producing a mirrored weapon
 * with nothing on screen to explain it.
 */
describe("rotateQuadrant", () => {
  it("walks the corners clockwise", () => {
    expect(rotateQuadrant("top-left", "cw")).toBe("top-right");
    expect(rotateQuadrant("top-right", "cw")).toBe("bottom-right");
    expect(rotateQuadrant("bottom-right", "cw")).toBe("bottom-left");
    expect(rotateQuadrant("bottom-left", "cw")).toBe("top-left");
  });

  it("walks the corners anticlockwise", () => {
    expect(rotateQuadrant("top-left", "ccw")).toBe("bottom-left");
    expect(rotateQuadrant("bottom-left", "ccw")).toBe("bottom-right");
    expect(rotateQuadrant("bottom-right", "ccw")).toBe("top-right");
    expect(rotateQuadrant("top-right", "ccw")).toBe("top-left");
  });

  it("returns to the start after four turns", () => {
    let quadrant = "bottom-left";
    for (let i = 0; i < 4; i++) quadrant = rotateQuadrant(quadrant, "cw");
    expect(quadrant).toBe("bottom-left");
  });

  it("is the inverse of itself in the other direction", () => {
    for (const q of ["top-left", "top-right", "bottom-left", "bottom-right"]) {
      expect(rotateQuadrant(rotateQuadrant(q, "cw"), "ccw")).toBe(q);
    }
  });

  it("passes through anything it does not recognise", () => {
    // `none` reaches here for worn items; inventing a corner for it would be
    // worse than leaving it alone.
    expect(rotateQuadrant("none", "cw")).toBe("none");
    expect(rotateQuadrant("", "cw")).toBe("");
  });
});

describe("calculateFlips", () => {
  // ── Bypass cases ──

  describe("bypass: no flip needed", () => {
    it("returns no flip when gripTarget is 'none'", () => {
      const result = calculateFlips("held-weapon", "bottom-left", "none");
      expect(result.flipH).toBe(false);
      expect(result.flipV).toBe(false);
    });

    it.each(["worn-head", "worn-body", "worn-hands", "worn-feet"])(
      "returns no flip for %s category",
      (category) => {
        const result = calculateFlips(category, "top-right", "bottom-left");
        expect(result.flipH).toBe(false);
        expect(result.flipV).toBe(false);
      }
    );

    it("returns no flip for accessory category", () => {
      const result = calculateFlips("accessory", "top-right", "bottom-left");
      expect(result.flipH).toBe(false);
      expect(result.flipV).toBe(false);
    });

    it("worn category takes priority even with a real gripTarget", () => {
      const result = calculateFlips("worn-body", "top-right", "bottom-left");
      expect(result.flipH).toBe(false);
      expect(result.flipV).toBe(false);
    });
  });

  // ── Shield branch ──

  describe("shield branch", () => {
    it("no flip when gripTarget is bottom-left", () => {
      const result = calculateFlips("shield", "top-right", "bottom-left");
      expect(result.flipH).toBe(false);
      expect(result.flipV).toBe(false);
      expect(result.reason).toContain("Shield OK");
    });

    it("flipH when gripTarget is bottom-right", () => {
      const result = calculateFlips("shield", "top-right", "bottom-right");
      expect(result.flipH).toBe(true);
      expect(result.flipV).toBe(false);
      expect(result.reason).toContain("Shield flipped");
    });

    it("ignores gripQuadrant entirely — any quadrant gives same result", () => {
      const r1 = calculateFlips("shield", "bottom-left", "bottom-right");
      const r2 = calculateFlips("shield", "top-left", "bottom-right");
      const r3 = calculateFlips("shield", "top-right", "bottom-right");
      expect(r1.flipH).toBe(true);
      expect(r2.flipH).toBe(true);
      expect(r3.flipH).toBe(true);
    });
  });

  // ── Held weapon: already correct ──

  describe("already aligned", () => {
    it.each([
      "bottom-left", "bottom-right", "top-left", "top-right",
    ])("no flip when grip already at %s", (quadrant) => {
      const result = calculateFlips("held-weapon", quadrant, quadrant);
      expect(result.flipH).toBe(false);
      expect(result.flipV).toBe(false);
    });
  });

  // ── Full 4x4 matrix ──

  describe("full quadrant matrix", () => {
    it.each([
      // [current, desired, expectedFlipH, expectedFlipV]
      ["bottom-left", "bottom-left", false, false],
      ["bottom-left", "bottom-right", true, false],
      ["bottom-left", "top-left", false, true],
      ["bottom-left", "top-right", true, true],
      ["bottom-right", "bottom-left", true, false],
      ["bottom-right", "bottom-right", false, false],
      ["bottom-right", "top-left", true, true],
      ["bottom-right", "top-right", false, true],
      ["top-left", "bottom-left", false, true],
      ["top-left", "bottom-right", true, true],
      ["top-left", "top-left", false, false],
      ["top-left", "top-right", true, false],
      ["top-right", "bottom-left", true, true],
      ["top-right", "bottom-right", false, true],
      ["top-right", "top-left", true, false],
      ["top-right", "top-right", false, false],
    ] as const)(
      "%s → %s: flipH=%s, flipV=%s",
      (current, desired, expectedH, expectedV) => {
        const result = calculateFlips("held-weapon", current, desired);
        expect(result.flipH).toBe(expectedH);
        expect(result.flipV).toBe(expectedV);
      }
    );
  });

  // ── Defaults and edge cases ──

  describe("defaults", () => {
    it("empty gripQuadrant defaults to bottom-left", () => {
      const result = calculateFlips("held-weapon", "", "bottom-right");
      // bottom-left → bottom-right = H-flip only
      expect(result.flipH).toBe(true);
      expect(result.flipV).toBe(false);
    });
  });

  describe("reason strings", () => {
    it("includes H-flip info when horizontally flipping", () => {
      const result = calculateFlips("held-weapon", "bottom-left", "bottom-right");
      expect(result.reason).toContain("H-flip");
    });

    it("includes V-flip info when vertically flipping", () => {
      const result = calculateFlips("held-weapon", "top-left", "bottom-left");
      expect(result.reason).toContain("V-flip");
    });

    it("includes both flip descriptions when both applied", () => {
      const result = calculateFlips("held-weapon", "top-right", "bottom-left");
      expect(result.reason).toContain("H-flip");
      expect(result.reason).toContain("V-flip");
    });
  });
});
