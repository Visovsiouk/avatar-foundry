export interface FlipResult {
  flipH: boolean;
  flipV: boolean;
  reason: string;
}

/**
 * Moves a grip quadrant with the image when it is rotated a quarter turn.
 *
 * Load-bearing. The quadrant is reported against the uploaded image, and
 * `calculateFlips` mirrors the artwork whenever it disagrees with the
 * template's target. Rotate the pixels without rotating the quadrant and the
 * comparison is made against a reading that no longer describes the picture —
 * which produces a mirrored weapon for a reason nothing on screen explains.
 */
export function rotateQuadrant(
  quadrant: string,
  direction: "cw" | "ccw"
): string {
  const clockwise = ["top-left", "top-right", "bottom-right", "bottom-left"];
  const index = clockwise.indexOf(quadrant.trim().toLowerCase());
  if (index === -1) return quadrant;
  const step = direction === "cw" ? 1 : 3;
  return clockwise[(index + step) % 4];
}

export function calculateFlips(
  category: string,
  gripQuadrant: string,
  gripTarget: string
): FlipResult {
  // No flip needed for worn items or when target is "none"
  if (gripTarget === "none" || category.startsWith("worn-") || category === "accessory") {
    return { flipH: false, flipV: false, reason: "No flip needed (worn/accessory)" };
  }

  // Shield: simple horizontal flip if needed
  if (category === "shield") {
    const needsRight = gripTarget === "bottom-right";
    const flipH = needsRight; // default shield orientation assumed left-facing
    return { flipH, flipV: false, reason: flipH ? "Shield flipped for arm side" : "Shield OK" };
  }

  // ── HELD WEAPONS ──
  // Compare current grip quadrant to desired grip target
  const current = (gripQuadrant || "bottom-left").toLowerCase();
  const desired = gripTarget.toLowerCase();

  // If already in the right place, no flip
  if (current === desired) {
    return { flipH: false, flipV: false, reason: `Grip already at ${desired}` };
  }

  // Parse vertical and horizontal positions
  const currentIsTop = current.includes("top");
  const currentIsRight = current.includes("right");
  const desiredIsTop = desired.includes("top");
  const desiredIsRight = desired.includes("right");

  const flipV = currentIsTop !== desiredIsTop;
  const flipH = currentIsRight !== desiredIsRight;

  const parts = [];
  if (flipV) parts.push(`V-flip (${currentIsTop ? "top" : "bottom"} → ${desiredIsTop ? "top" : "bottom"})`);
  if (flipH) parts.push(`H-flip (${currentIsRight ? "right" : "left"} → ${desiredIsRight ? "right" : "left"})`);

  return {
    flipH,
    flipV,
    reason: `${parts.join(" + ")} [grip: ${current} → ${desired}]`,
  };
}
