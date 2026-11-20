/**
 * What a forge costs, computed rather than estimated.
 *
 * Every input to fal's formula is known in the browser — output size comes
 * from the chosen aspect ratio, and the input dimensions come from the images
 * themselves — so the figure shown before the click is the figure charged.
 *
 * **One module, on purpose.** A price shown to a user and then contradicted by
 * their invoice is a bug worth fixing fast, and that is much easier when every
 * constant lives in one place.
 *
 * Verified against fal's model pages on 2026-11-17. The three models do *not*
 * share a pricing shape, which is why the old flat `~$0.03/MP` strings could
 * not be used: they described Pro's first-megapixel rate as though it applied
 * to every megapixel, and listed Flex at $0.06 when it is $0.05.
 */

import type { ModelOption } from "./types";

/**
 * 1024 × 1024 pixels — a binary megapixel, not a literal million.
 *
 * This is not a stylistic choice; it is what fal's published examples require.
 * A 1024×1024 image is billed as exactly one megapixel ($0.03 on Pro) and
 * 1920×1080 as two ($0.045). Under a decimal million those come to 1.049 and
 * 2.074, both of which round up a tier and overstate the price on every single
 * forge — which is the worst direction for this number to be wrong in, since
 * nobody disputes a bill that came in lower than quoted.
 */
const MEGAPIXEL = 1024 * 1024;

export interface ImageSize {
  width: number;
  height: number;
}

/**
 * Tiered: a first-megapixel rate, then a cheaper rate for the rest.
 * "$0.03 for the first megapixel of output, plus $0.015 per extra megapixel
 * of input and output, rounded up to the nearest megapixel."
 */
interface TieredPricing {
  kind: "tiered";
  firstMegapixel: number;
  additionalMegapixel: number;
}

/** Flat: one rate for every megapixel, input and output alike. */
interface FlatPricing {
  kind: "flat";
  perMegapixel: number;
  /**
   * Some models shrink oversized inputs before billing, which caps what each
   * input image can contribute. Dev resizes inputs to 1 MP.
   */
  inputMegapixelCap?: number;
}

export type ModelPricing = TieredPricing | FlatPricing;

export const MODEL_PRICING: Record<ModelOption, ModelPricing> = {
  "flux2-pro-edit": {
    kind: "tiered",
    firstMegapixel: 0.03,
    additionalMegapixel: 0.015,
  },
  "flux2-dev-edit": {
    kind: "flat",
    perMegapixel: 0.012,
    inputMegapixelCap: 1,
  },
  "flux2-flex-edit": {
    kind: "flat",
    perMegapixel: 0.05,
  },
};

/** Human-readable rate, for the model picker. */
export const PRICING_SUMMARY: Record<ModelOption, string> = {
  "flux2-pro-edit": "$0.03 first MP, then $0.015/MP",
  "flux2-dev-edit": "$0.012/MP, inputs capped at 1MP",
  "flux2-flex-edit": "$0.05/MP",
};

export function megapixels({ width, height }: ImageSize): number {
  return (width * height) / MEGAPIXEL;
}

export interface ForgeCostInput {
  model: ModelOption;
  /** The generated image. */
  output: ImageSize;
  /** Character, equipment, and the cropped pose reference — whichever are in
   * play for this forge. */
  inputs: ImageSize[];
}

/**
 * Exact cost of one forge, in dollars.
 *
 * ⚠️ **One documented assumption.** fal says "rounded up to the nearest
 * megapixel" without stating whether the rounding applies per image or to the
 * total. This rounds the total, which matches the worked examples on the model
 * pages. The two readings agree whenever at most one image is fractional and
 * diverge by a megapixel when several are — so if a real invoice ever comes in
 * above this figure, per-image rounding is the reason, and the fix is to round
 * inside the `reduce` below rather than after it.
 */
export function estimateForgeCost({
  model,
  output,
  inputs,
}: ForgeCostInput): number {
  const pricing = MODEL_PRICING[model];
  const cap =
    pricing.kind === "flat" ? pricing.inputMegapixelCap : undefined;

  const inputMegapixels = inputs.reduce((total, image) => {
    const mp = megapixels(image);
    return total + (cap === undefined ? mp : Math.min(mp, cap));
  }, 0);

  const billable = Math.max(
    1,
    Math.ceil(inputMegapixels + megapixels(output))
  );

  if (pricing.kind === "flat") {
    return billable * pricing.perMegapixel;
  }
  return (
    pricing.firstMegapixel + (billable - 1) * pricing.additionalMegapixel
  );
}

/**
 * Always prefixed with "≈". The arithmetic is exact, but fal can change its
 * prices, and a figure presented as certain is a figure nobody re-checks.
 */
export function formatCost(dollars: number): string {
  return `≈ $${dollars.toFixed(dollars < 0.1 ? 3 : 2)}`;
}

/**
 * What a representative forge costs — one character, one weapon, one pose
 * reference, a square output. Used for the up-front figure on the key screen,
 * before any image has been chosen.
 */
export function typicalForgeCost(model: ModelOption = "flux2-pro-edit"): number {
  const SQUARE = { width: 1024, height: 1024 };
  return estimateForgeCost({
    model,
    output: SQUARE,
    inputs: [SQUARE, SQUARE, { width: 1024, height: 563 }],
  });
}
