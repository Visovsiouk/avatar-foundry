import { describe, it, expect } from "vitest";
import {
  estimateForgeCost,
  megapixels,
  formatCost,
  typicalForgeCost,
  MODEL_PRICING,
} from "@/lib/pricing";

const SQUARE = { width: 1024, height: 1024 };
const POSE_CROPPED = { width: 1024, height: 563 };

describe("megapixels", () => {
  // fal bills 1024×1024 as exactly one megapixel, so the unit is 2^20 pixels
  // rather than a literal million. Using a decimal million rounds almost every
  // forge up a tier and overstates the price.
  it("treats 1024×1024 as exactly one megapixel", () => {
    expect(megapixels(SQUARE)).toBe(1);
  });

  it("measures a landscape image", () => {
    expect(megapixels({ width: 1920, height: 1080 })).toBeCloseTo(1.9775, 4);
  });
});

/**
 * The figures below are the ones fal publishes, not the ones the old `price`
 * strings implied. Getting these wrong means showing a user a number their
 * invoice will contradict.
 */
describe("the three models price differently", () => {
  it("Pro is tiered", () => {
    expect(MODEL_PRICING["flux2-pro-edit"]).toEqual({
      kind: "tiered",
      firstMegapixel: 0.03,
      additionalMegapixel: 0.015,
    });
  });

  it("Dev is flat and caps what each input can cost", () => {
    expect(MODEL_PRICING["flux2-dev-edit"]).toEqual({
      kind: "flat",
      perMegapixel: 0.012,
      inputMegapixelCap: 1,
    });
  });

  it("Flex is flat at $0.05, not the $0.06 previously listed", () => {
    expect(MODEL_PRICING["flux2-flex-edit"]).toEqual({
      kind: "flat",
      perMegapixel: 0.05,
    });
  });
});

describe("estimateForgeCost", () => {
  // fal's own worked example: a 1024×1024 generation is one megapixel.
  it("prices a single-megapixel Pro output with no inputs", () => {
    expect(
      estimateForgeCost({
        model: "flux2-pro-edit",
        output: SQUARE,
        inputs: [],
      })
    ).toBeCloseTo(0.03, 5);
  });

  it("prices fal's 1920×1080 Pro example at two megapixels", () => {
    expect(
      estimateForgeCost({
        model: "flux2-pro-edit",
        output: { width: 1920, height: 1080 },
        inputs: [],
      })
    ).toBeCloseTo(0.045, 5);
  });

  it("prices a typical three-image forge on Pro", () => {
    // character + equipment + cropped pose ref + output = 3.72 MP → 4 MP
    // $0.03 + 3 × $0.015 = $0.075
    expect(
      estimateForgeCost({
        model: "flux2-pro-edit",
        output: SQUARE,
        inputs: [SQUARE, SQUARE, POSE_CROPPED],
      })
    ).toBeCloseTo(0.075, 5);
  });

  it("counts input megapixels, not just output", () => {
    const withoutInputs = estimateForgeCost({
      model: "flux2-pro-edit",
      output: SQUARE,
      inputs: [],
    });
    const withInputs = estimateForgeCost({
      model: "flux2-pro-edit",
      output: SQUARE,
      inputs: [SQUARE],
    });

    expect(withInputs).toBeGreaterThan(withoutInputs);
  });

  it("rounds the billable total up to a whole megapixel", () => {
    // 1.048576 output + 0.1 input = 1.148… → 2 MP
    const cost = estimateForgeCost({
      model: "flux2-pro-edit",
      output: SQUARE,
      inputs: [{ width: 400, height: 250 }],
    });
    expect(cost).toBeCloseTo(0.045, 5);
  });

  it("never bills less than one megapixel", () => {
    expect(
      estimateForgeCost({
        model: "flux2-pro-edit",
        output: { width: 64, height: 64 },
        inputs: [],
      })
    ).toBeCloseTo(0.03, 5);
  });

  it("charges every megapixel at the same rate on Flex", () => {
    // 4 MP × $0.05
    expect(
      estimateForgeCost({
        model: "flux2-flex-edit",
        output: SQUARE,
        inputs: [SQUARE, SQUARE, POSE_CROPPED],
      })
    ).toBeCloseTo(0.2, 5);
  });

  it("charges every megapixel at the same rate on Dev", () => {
    // Inputs are capped at 1 MP each: 1 + 1 + 0.576 + 1.049 output = 3.63 → 4
    expect(
      estimateForgeCost({
        model: "flux2-dev-edit",
        output: SQUARE,
        inputs: [SQUARE, SQUARE, POSE_CROPPED],
      })
    ).toBeCloseTo(0.048, 5);
  });

  it("caps an oversized input on Dev, which resizes before billing", () => {
    const huge = { width: 4096, height: 4096 }; // 16 MP
    const capped = estimateForgeCost({
      model: "flux2-dev-edit",
      output: SQUARE,
      inputs: [huge],
    });
    // 1 MP (capped) + 1 MP output = 2 MP × $0.012
    expect(capped).toBeCloseTo(0.024, 5);
  });

  it("does not cap inputs on models that bill them in full", () => {
    const huge = { width: 4096, height: 4096 };
    const flex = estimateForgeCost({
      model: "flux2-flex-edit",
      output: SQUARE,
      inputs: [huge],
    });
    // 16 + 1 = 17 MP × $0.05
    expect(flex).toBeCloseTo(0.85, 5);
  });

  it("costs more on a bigger canvas", () => {
    const square = estimateForgeCost({
      model: "flux2-pro-edit",
      output: SQUARE,
      inputs: [],
    });
    const wide = estimateForgeCost({
      model: "flux2-pro-edit",
      output: { width: 1920, height: 1080 },
      inputs: [],
    });

    expect(wide).toBeGreaterThan(square);
  });

  it("but a smaller canvas is not always cheaper, because tiers are whole megapixels", () => {
    // 2.0 MP and 1.56 MP both land in the 2 MP tier. Worth knowing before
    // anyone tries to explain the number to a user.
    const square = estimateForgeCost({
      model: "flux2-pro-edit",
      output: SQUARE,
      inputs: [SQUARE],
    });
    const narrow = estimateForgeCost({
      model: "flux2-pro-edit",
      output: { width: 576, height: 1024 },
      inputs: [SQUARE],
    });

    expect(narrow).toBe(square);
  });

  it("ranks the models the way the picker claims", () => {
    const forge = (model: Parameters<typeof estimateForgeCost>[0]["model"]) =>
      estimateForgeCost({
        model,
        output: SQUARE,
        inputs: [SQUARE, SQUARE, POSE_CROPPED],
      });

    expect(forge("flux2-dev-edit")).toBeLessThan(forge("flux2-pro-edit"));
    expect(forge("flux2-pro-edit")).toBeLessThan(forge("flux2-flex-edit"));
  });
});

describe("formatCost", () => {
  it("always hedges, because fal can change its prices", () => {
    expect(formatCost(0.075)).toMatch(/^≈/);
  });

  it("keeps three decimals on small amounts, where cents would round away the difference", () => {
    expect(formatCost(0.075)).toBe("≈ $0.075");
    expect(formatCost(0.048)).toBe("≈ $0.048");
  });

  it("drops to cents once the figure is big enough to warrant it", () => {
    expect(formatCost(0.2)).toBe("≈ $0.20");
    expect(formatCost(1.5)).toBe("≈ $1.50");
  });
});

describe("typicalForgeCost", () => {
  it("matches a real three-image Pro forge", () => {
    expect(typicalForgeCost()).toBeCloseTo(0.075, 5);
  });

  it("follows the model it is asked about", () => {
    expect(typicalForgeCost("flux2-dev-edit")).toBeLessThan(
      typicalForgeCost("flux2-pro-edit")
    );
  });
});
