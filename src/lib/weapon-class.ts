/**
 * What a weapon *is*, for the purpose of deciding how to hold it.
 *
 * Placements used to be selected by regex-matching the item's name:
 * `isGreatWeapon(/greatsword|halberd|longbow|.../)`. That made the name
 * load-bearing, and the name comes from a vision model that is not reliable
 * about it. A measured run on fixture art read a zweihander with parrying
 * hooks as a "longsword", a halberd as a "battle axe", a shortbow as a
 * "longbow" and a dagger as a "longsword" — four out of twelve. Each misread
 * silently swapped the whole placement set and the pose reference, so the
 * user got the wrong options before a single prompt was involved.
 *
 * The fix is to stop asking for a taxonomy and start asking for the three
 * things the pipeline actually needs, each of which is a direct visual
 * judgement rather than a naming convention:
 *
 * - `shape`  — which grip geometry applies, and so which pose asset
 * - `grip`   — one or two hands
 * - `isLarge` — whether it needs a tall canvas and the big-weapon placements
 *
 * "Is this held with two hands?" is a question about a picture. "Is this a
 * greatsword or a longsword?" is a question about D&D. The model is much
 * better at the first one.
 *
 * The name is still used — for the prompt text, where being slightly wrong is
 * cosmetic. It is no longer used for routing.
 */

export type WeaponShape =
  | "blade"
  | "axe-or-hammer"
  | "polearm"
  | "bow"
  | "crossbow"
  | "shield"
  | "other";

/**
 * `versatile` is the hand-and-a-half case — a longsword, a bastard sword, a
 * battle axe. Two values were not enough: forcing those to "one-handed"
 * withdrew the two-handed placement from the weapons people most want it for,
 * and forcing them to "two-handed" swept them into the great-weapon set
 * alongside zweihanders and halberds.
 */
export type WeaponGrip = "one-handed" | "versatile" | "two-handed";

const GRIPS: WeaponGrip[] = ["one-handed", "versatile", "two-handed"];

export interface WeaponClass {
  shape: WeaponShape;
  grip: WeaponGrip;
  /** Roughly as tall as a person or taller — drives canvas ratio and the
   * big-weapon placements. */
  isLarge: boolean;
}

export const WEAPON_SHAPES: WeaponShape[] = [
  "blade",
  "axe-or-hammer",
  "polearm",
  "bow",
  "crossbow",
  "shield",
  "other",
];

/**
 * Name-based classification, kept as the fallback.
 *
 * This is the old `isGreatWeapon` / `getItemFlags` logic, demoted. When the
 * model answers the classification questions we use its answer; when it does
 * not — the vision router's output shape is not guaranteed — this is still a
 * better guess than a fixed default.
 */
export function inferWeaponClass(itemType: string): WeaponClass {
  const item = itemType.toLowerCase();

  const isLarge =
    /greatsword|zweihander|claymore|greataxe|great axe|halberd|polearm|pike|glaive|longbow|staff|quarterstaff|great hammer|maul|spear|trident/.test(
      item
    );

  if (/crossbow|arbalest/.test(item)) {
    return { shape: "crossbow", grip: "two-handed", isLarge };
  }
  if (/bow/.test(item)) {
    return { shape: "bow", grip: "two-handed", isLarge };
  }
  if (/shield|buckler/.test(item)) {
    return { shape: "shield", grip: "one-handed", isLarge: false };
  }
  if (/staff|spear|halberd|polearm|pike|glaive|trident|javelin|lance/.test(item)) {
    return { shape: "polearm", grip: "two-handed", isLarge: true };
  }

  /** Small enough that a second hand has nowhere to go. */
  const isSmall = /dagger|knife|dirk|hatchet|wand|rod/.test(item);

  const gripFor = (): WeaponGrip => {
    if (isLarge) return "two-handed";
    if (isSmall) return "one-handed";
    // A longsword, battle axe or war hammer can be swung with either, so the
    // placement list should offer both.
    return "versatile";
  };

  if (/axe|hammer|mace|flail|morningstar|maul/.test(item)) {
    return { shape: "axe-or-hammer", grip: gripFor(), isLarge };
  }
  if (/sword|dagger|rapier|katana|scimitar|blade|knife/.test(item)) {
    return { shape: "blade", grip: gripFor(), isLarge };
  }
  if (/wand|scepter|rod/.test(item)) {
    return { shape: "other", grip: "one-handed", isLarge: false };
  }

  return { shape: "other", grip: "one-handed", isLarge };
}

function isShape(value: unknown): value is WeaponShape {
  return (
    typeof value === "string" && WEAPON_SHAPES.includes(value as WeaponShape)
  );
}

/**
 * Builds a class from whatever the model supplied, filling gaps from the name.
 *
 * Each field falls back independently: a model that answers `shape` but
 * garbles `grip` should keep the shape it got right rather than having the
 * whole classification thrown away.
 */
export function resolveWeaponClass(
  itemType: string,
  reported: {
    shape?: unknown;
    grip?: unknown;
    isLarge?: unknown;
  } = {}
): WeaponClass {
  const inferred = inferWeaponClass(itemType);

  const grip = GRIPS.includes(reported.grip as WeaponGrip)
    ? (reported.grip as WeaponGrip)
    : inferred.grip;

  return {
    shape: isShape(reported.shape) ? reported.shape : inferred.shape,
    grip,
    isLarge:
      typeof reported.isLarge === "boolean" ? reported.isLarge : inferred.isLarge,
  };
}

/**
 * Whether a weapon gets the big-weapon placements (ceremonial, on-back, the
 * single-handed great grip) rather than the compact ones.
 *
 * `versatile` deliberately does not qualify — a longsword can be held in two
 * hands without being a greatsword, and sweeping it in here would hand it the
 * ceremonial and on-back poses that are sized for a zweihander.
 */
export function isGreatWeaponClass(weapon: WeaponClass): boolean {
  return weapon.isLarge || weapon.grip === "two-handed";
}

/** Whether a second hand has anywhere to go. */
export function canUseTwoHands(weapon: WeaponClass): boolean {
  return weapon.grip !== "one-handed";
}

/** How the uploaded item is lying, as reported by the analyser. */
export type ItemAxis = "vertical" | "horizontal" | "diagonal";

/**
 * Whether an item needs standing up (or laying down) before it is sent.
 *
 * Only bows and crossbows have an orientation the pipeline can be confident
 * about — a bow is drawn upright, a crossbow is held level — and only those
 * are touched. A sword lying diagonally is fine at any angle; the model
 * reorients blades happily, and rotating one on a guess would risk making a
 * working case worse.
 *
 * Returns the quarter turn to apply, or `null` to leave the image alone.
 * `diagonal` is always left alone: it is the ambiguous answer, and the cost
 * of guessing wrong is higher than the cost of doing nothing.
 */
export function rotationFor(
  weapon: WeaponClass,
  axis: ItemAxis
): "cw" | "ccw" | null {
  if (axis === "diagonal") return null;
  if (weapon.shape === "bow" && axis === "horizontal") return "cw";
  if (weapon.shape === "crossbow" && axis === "vertical") return "ccw";
  return null;
}

/** A bow long enough to need the full-height treatment. */
export function isLongbowClass(weapon: WeaponClass): boolean {
  return weapon.shape === "bow" && weapon.isLarge;
}
