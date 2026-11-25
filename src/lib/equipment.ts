import { GripTarget, ItemCategory } from "@/lib/types";
import {
  canUseTwoHands,
  inferWeaponClass,
  isGreatWeaponClass,
  isLongbowClass,
  type WeaponClass,
} from "@/lib/weapon-class";

export interface PromptTemplate {
  id: string;
  label: string;
  template: string;
  gripTarget: GripTarget;
  categories: ItemCategory[];
  useMirror?: boolean;
  excludeGreatWeapons?: boolean;
  onlyGreatWeapons?: boolean;
  poseRef?: string;
  /**
   * Whether this placement applies, judged from the weapon's shape and grip
   * rather than its name.
   *
   * Replaces the old `itemFilter(item: string)`, which pattern-matched the
   * item type — and so inherited every misreading the vision model made. A
   * shortbow reported as a "longbow" used to pick up the longbow placements
   * and lose its own.
   */
  appliesTo?: (weapon: WeaponClass) => boolean;
  /**
   * Picks the pose reference per weapon shape, for placements where the grip
   * geometry differs: two hands on a greatsword hilt look nothing like two
   * hands on a polearm shaft or a shouldered crossbow. Takes precedence over
   * `poseRef`.
   */
  poseRefFor?: (weapon: WeaponClass) => string;
}

// ────────────────────────────────────────────
// HELPERS
// ────────────────────────────────────────────

export function getGripWord(item: string): string {
  if (/sword|dagger|rapier|katana|scimitar/i.test(item)) return "hilt";
  if (/axe|hammer|mace|flail|morningstar/i.test(item)) return "handle";
  if (/staff|wand|scepter|spear|halberd|polearm/i.test(item)) return "shaft";
  if (/shield|buckler/i.test(item)) return "straps";
  if (/bow|crossbow/i.test(item)) return "grip";
  return "grip";
}

export function getItemFlags(item: string) {
  return {
    isSword: /sword|dagger|rapier|katana|scimitar/i.test(item),
    isAxeOrHammer: /axe|hammer|mace|flail/i.test(item),
    isStaff: /staff|wand|scepter|spear|halberd|polearm/i.test(item),
    isBow: /bow/i.test(item) && !/crossbow/i.test(item),
    isCrossbow: /crossbow/i.test(item),
    isShield: /shield|buckler/i.test(item),
  };
}

export function getBeltDescription(item: string, grip: string): string {
  const { isSword, isAxeOrHammer, isStaff, isBow } = getItemFlags(item);
  if (isSword) return `The ${item} from the reference hangs at the character's hip in a scabbard attached to their belt. The ${grip} is visible and accessible, pointing upward.`;
  if (isAxeOrHammer) return `The ${item} from the reference hangs from the character's belt by a leather loop. The ${grip} points downward, the head is secured against the hip.`;
  if (isStaff) return `The ${item} from the reference is clipped to the character's back or belt, resting diagonally across the body. The ${grip} is near the hip.`;
  if (isBow) return `The ${item} from the reference is slung across the character's body, resting diagonally from shoulder to hip with the string across the chest.`;
  return `The ${item} from the reference is attached to the character's belt or hip, secured naturally.`;
}

export function getAccessoryDescription(item: string): string {
  if (/ring/i.test(item)) return `The ${item} from the reference is worn on the character's finger. The ${item} fits snugly and is clearly visible.`;
  if (/amulet|necklace|pendant/i.test(item)) return `The ${item} from the reference hangs around the character's neck on a chain or cord. The ${item} rests against the character's chest, clearly visible.`;
  if (/belt|sash/i.test(item)) return `The ${item} from the reference is worn around the character's waist, fitted naturally.`;
  if (/cape|cloak/i.test(item)) return `The ${item} from the reference is draped over the character's shoulders, hanging naturally down the back.`;
  if (/bracelet|bangle/i.test(item)) return `The ${item} from the reference is worn on the character's wrist, clearly visible.`;
  return `The character is wearing the ${item} from the reference. The ${item} is clearly visible and fits naturally.`;
}

/**
 * The least of a pose reference that can survive cropping and still show the
 * pose.
 *
 * The reference is cropped from the top to the character's framing so the
 * model is not shown a pair of feet it then tries to match. Nothing stopped
 * that crop from removing the thing the reference exists to communicate. At
 * portrait framing the crop keeps the top 35%, which on `hip.png` — where the
 * sheathed sword hangs between 35% and 90% — leaves a head, a pair of
 * shoulders, and no weapon at all. The model is then handed a "pose
 * reference" showing nothing, and charged for.
 *
 * Each value is the fraction that must be kept, measured off the asset by eye
 * as the point just below the lowest hand or prop. They are floors, not
 * targets: a full-body character still gets the whole reference.
 */
export const POSE_MIN_CROP: Record<string, number> = {
  "great/right-hand-great.png": 0.48, // gripping hand at ~0.37
  "great/ceremonial.png": 0.55, // hands at ~0.27, blade runs on down
  "great/on-back.png": 0.6, // empty hands at ~0.55 are part of the instruction
  "hip.png": 0.95, // landscape, and the scabbard reaches ~0.9
  "two-hands/sword.png": 0.55, // paired hands at ~0.44
  "two-hands/axe.png": 0.6, // lower hand at ~0.5
  "two-hands/polearm.png": 0.62, // lower hand at ~0.52
  "two-hands/crossbow.png": 0.42, // shouldered, so hands sit high at ~0.3
  "bow/draw-right.png": 0.75, // the bow's curve is the pose; limbs reach ~0.72
  "rest/staff-right.png": 0.7, // the shaft runs floor to overhead; hand ~0.38
  "bow/rest-right.png": 0.6, // gripping hand at ~0.42
  "bow/crossbow-rest.png": 0.68, // lowered weapon spans ~0.49–0.63
  "shield/shield-right.png": 0.7, // shield covers the torso down to ~0.65
};

/** Conservative floor for an asset with no measured entry — better to send
 * too much reference than a crop with the pose missing. */
export const DEFAULT_MIN_CROP = 0.6;

export function minCropRatio(poseRef: string): number {
  return POSE_MIN_CROP[poseRef] ?? DEFAULT_MIN_CROP;
}

/** Two-handed pose reference per weapon shape. */
export const TWO_HANDED_POSES: Record<string, string> = {
  blade: "two-hands/sword.png",
  "axe-or-hammer": "two-hands/axe.png",
  polearm: "two-hands/polearm.png",
  crossbow: "two-hands/crossbow.png",
  other: "two-hands/sword.png",
};

/**
 * The hand-placement clause for a two-handed grip, by weapon shape.
 *
 * This used to be `getTwoHandedDescription`, and it returned a *replacement
 * for the entire prompt*. Doing so threw away the `image 1 / image 2 / image
 * 3` role assignment that tells the model which reference is the character,
 * which is the item, and which is pose-only — and left the phrase "from the
 * reference" to refer to one of three attached images. Axes, hammers, staves
 * and crossbows all took that path, which is most of what "two-handed" means,
 * and is the likeliest single cause of the two-handed results being poor.
 *
 * Now it returns only the clause that genuinely differs, and the shared
 * scaffold stays intact around it.
 */
export function getTwoHandedGrip(weapon: WeaponClass, grip: string): string {
  switch (weapon.shape) {
    case "axe-or-hammer":
      return `The upper hand grips the ${grip} just below the head; the lower hand grips the very bottom of the ${grip}. The head is raised and angled across the body.`;
    case "polearm":
      return `The hands are spaced far apart on the ${grip}, roughly shoulder width — one at chest height, the other near the hip. The shaft runs diagonally across the body, from below the knee to above the head.`;
    case "crossbow":
      // Matches standard crossbow technique: the stock is braced, and the
      // support hand sits under the forestock rather than gripping it.
      return `The butt of the stock is pressed into the shoulder. The right hand grips the pistol grip behind the trigger, and the left hand is placed flat underneath the forestock, supporting it from below rather than gripping it. The weapon is level and aimed forward.`;
    default:
      return `The upper hand grips the ${grip} just below the crossguard; the lower hand grips the ${grip} near the pommel.`;
  }
}

export function isGreatWeapon(item: string): boolean {
  return /greatsword|zweihander|claymore|greataxe|great axe|halberd|polearm|pike|glaive|longbow|staff|quarterstaff|great hammer|maul/i.test(item);
}

// ────────────────────────────────────────────
// RESOLUTION
// ────────────────────────────────────────────

/** A template with its placeholders filled in for one specific item. */
export interface ResolvedTemplate extends PromptTemplate {
  prompt: string;
}

/**
 * Which placements apply to an item, and what each one's prompt says.
 *
 * This used to live inside `PromptInput`, which meant the only way to see what
 * the model would actually be asked was to render a React tree and click a
 * button. It is pure, so the eval harness can drive the same resolution the UI
 * does — a harness that reimplemented the filtering would be measuring its own
 * copy of the logic rather than the shipped one.
 */
export function resolveTemplates(
  itemType: string,
  category: ItemCategory,
  /** Falls back to the name when the analyser did not classify the item —
   * which is what the whole pipeline used to do unconditionally. */
  weapon: WeaponClass = inferWeaponClass(itemType)
): ResolvedTemplate[] {
  const item = itemType || "weapon";
  const grip = getGripWord(item);
  const isGreat = isGreatWeaponClass(weapon);

  return PROMPT_TEMPLATES.filter((t) => {
    if (!t.categories.includes(category)) return false;
    if (isGreat && t.excludeGreatWeapons) return false;
    if (!isGreat && t.onlyGreatWeapons) return false;
    if (t.appliesTo && !t.appliesTo(weapon)) return false;
    return true;
  }).map((t) => {
    const prompt = t.template
      .replace(/\{item\}/g, item)
      .replace(/\{grip\}/g, grip)
      .replace("{twoHandedGrip}", getTwoHandedGrip(weapon, grip))
      .replace("{beltDescription}", getBeltDescription(item, grip))
      .replace("{accessoryDescription}", getAccessoryDescription(item));

    return { ...t, prompt, poseRef: t.poseRefFor?.(weapon) ?? t.poseRef };
  });
}

// ────────────────────────────────────────────
// MASTER TEMPLATE LIST
// ────────────────────────────────────────────

export const SIZE_EMPHASIS = "The weapon must be proportional to the character's body, maintaining its full length and size.";

/**
 * Builds the left-handed twin of a right-handed template.
 *
 * Handedness is the one thing in this file that was reliably wrong, and the
 * reason is worth writing down. Mirror mode exists because models conflate
 * "the character's left hand" with "the left of the frame" — a character
 * facing the viewer has their right hand on the viewer's left, and asking for
 * "left hand" gets you a coin flip. The fix is to never ask: mirror the
 * character, generate the easy right-handed case, and mirror the result back.
 *
 * That only works if the mirroring happens exactly once. It did not. The old
 * `left-hand-great` mirrored the character (1), pointed at the left-handed
 * pose asset (2), said "LEFT hand" in its prompt (3), and mirrored the result
 * back (4) — four flips, which cancel, so it produced the same right-handed
 * picture as its twin. Both bow pairs had the same defect. Three buttons in
 * the UI were duplicates of three others.
 *
 * So the left variant is no longer authored by hand. It is the canonical
 * template with `useMirror` set and nothing else changed: same prompt text,
 * same pose reference, one flip. There is no way to get it out of step.
 */
function mirrorOf(
  canonical: PromptTemplate,
  id: string,
  label = "Left hand"
): PromptTemplate {
  return { ...canonical, id, label, useMirror: true };
}

const RIGHT_HAND_GREAT: PromptTemplate = {
  id: "right-hand-great",
  label: "Right hand",
  template:
    // "toward the top-left" was wrong — `great/right-hand-great.png` shows the
    // blade going up and to the viewer's right. Body-relative wording avoids
    // the whole class of mistake, and survives being mirrored.
    `The character from image 1 holds the {item} from image 2 in their RIGHT hand ONLY, gripping the {grip} with a single-handed grip. The arm is bent at chest height and the {item} extends diagonally upward and across the body. The other arm hangs relaxed. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
  gripTarget: "bottom-left",
  categories: ["held-weapon"],
  onlyGreatWeapons: true,
  poseRef: "great/right-hand-great.png",
  appliesTo: (w) => w.shape !== "bow" && w.shape !== "crossbow",
};

const RIGHT_HAND: PromptTemplate = {
  id: "right-hand",
  label: "Right hand",
  template:
    // Previously this named no hand at all ("the character's hand is
    // gripping…") and carried no pose reference, so which hand the weapon
    // ended up in was entirely the model's choice — and mirroring a prompt
    // that never mentions a side is a no-op. Both halves are now specified.
    `The character from image 1 holds the {item} from image 2 in their RIGHT hand ONLY, gripping the {grip} firmly with a single-handed grip. Exactly one {item} appears in the image. The other arm hangs relaxed at the side. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
  gripTarget: "bottom-left",
  categories: ["held-weapon"],
  excludeGreatWeapons: true,
  poseRef: "great/right-hand-great.png",
  appliesTo: (w) => w.shape !== "bow",
};

/**
 * The draw pose.
 *
 * Both of the original bow assets were landscape renders of an archer in
 * three-quarter profile, aiming across the frame, with about 40% of the image
 * empty. Character uploads are front-facing, so the prompt was simultaneously
 * asking the model to rotate the character into profile and to leave their
 * face unchanged — and `cropTop` at portrait framing then cut the bow in half.
 * `bow/draw-right.png` is the replacement: portrait, square to camera, bow in
 * the character's right hand.
 */
const BOW_DRAW_RIGHT: PromptTemplate = {
  id: "bow-draw-right",
  label: "Draw right",
  template:
    `The character from image 1 holds the {item} from image 2 in a ready-to-fire stance, still facing the viewer with their chest square to the camera. The RIGHT hand grips the bow's centre {grip} with the arm extended; the left hand draws the bowstring back toward the jaw. The bow is upright, its limbs pointing up and down. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
  gripTarget: "none",
  categories: ["held-weapon"],
  poseRef: "bow/draw-right.png",
  appliesTo: (w) => w.shape === "bow" && !isLongbowClass(w),
};

const LONGBOW_DRAW_RIGHT: PromptTemplate = {
  ...BOW_DRAW_RIGHT,
  id: "longbow-draw-right",
  template:
    `The character from image 1 holds the {item} from image 2 in a ready-to-fire stance, still facing the viewer with their chest square to the camera. The RIGHT hand grips the bow's centre {grip} with the arm extended; the left hand draws the bowstring back toward the jaw. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. The {item} is a very long bow — it must extend from near the ground to well above the character's head, maintaining its full length and size.`,
  onlyGreatWeapons: true,
  appliesTo: isLongbowClass,
};

/**
 * A shaft weapon stood on end, held in one hand.
 *
 * The pose a staff is almost always drawn in, and the app had nothing like
 * it. Everything a polearm was offered showed a sword — a longsword angled
 * across the chest for one hand, a greatsword point-down for ceremonial, a
 * greatsword slung for on-back — because only `two-hands` ever gained
 * per-shape references.
 *
 * It also fixes a complaint that looked like a framing problem. Asking for a
 * staff at "full height" failed under every placement except the two-handed
 * grip, and that one only worked by accident: spreading the hands along the
 * shaft forces the model to draw a long object. The length came from the
 * geometry, not from any instruction about length. Standing the staff on the
 * ground does the same thing directly, and in one hand — which is how a staff
 * is actually carried when nobody is swinging it.
 *
 * Listed first so it becomes the default for polearms, since the UI
 * auto-selects the first applicable placement.
 */
const STAFF_UPRIGHT_RIGHT: PromptTemplate = {
  id: "staff-upright-right",
  label: "Planted upright",
  template:
    `The character from image 1 stands relaxed, facing the viewer, holding the {item} from image 2 upright and vertical in their RIGHT hand. Their hand wraps around the {grip} at about chest height, the bottom end of the {item} rests on the ground beside their foot, and the top end reaches above their head. The other arm hangs relaxed at the side. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
  // No flip: a staff stood on end has its grip on the centre line, and
  // mirroring it would only risk turning an asymmetric head upside down.
  gripTarget: "none",
  categories: ["held-weapon"],
  poseRef: "rest/staff-right.png",
  appliesTo: (w) => w.shape === "polearm",
};

/**
 * Bow lowered, undrawn.
 *
 * Shortbows and longbows previously had exactly one distinct placement each,
 * because their "draw left" and "draw right" options were the same picture.
 * This is a genuinely different and much easier pose — no drawn string, no
 * extended arm, no profile turn — which makes it the reliable option when the
 * draw does not land.
 */
const BOW_AT_REST_RIGHT: PromptTemplate = {
  id: "bow-rest-right",
  label: "At rest",
  template:
    `The character from image 1 stands relaxed, facing the viewer, holding the {item} from image 2 upright and vertical in their RIGHT hand. The lower limb of the bow rests near the ground beside their foot; the upper limb reaches above shoulder height. The bow is undrawn with no arrow nocked. The other arm hangs relaxed at the side. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
  gripTarget: "none",
  categories: ["held-weapon"],
  poseRef: "bow/rest-right.png",
  appliesTo: (w) => w.shape === "bow",
};

/** Crossbows are neither drawn like a bow nor slung like a sword, so they had
 * no resting placement at all — only the two-handed aim. */
const CROSSBOW_AT_REST_RIGHT: PromptTemplate = {
  id: "crossbow-rest-right",
  label: "At rest",
  template:
    `The character from image 1 stands relaxed, facing the viewer, holding the {item} from image 2 lowered in their RIGHT hand. The hand grips the weapon behind the trigger and the {item} hangs angled down toward the ground, its limbs horizontal. It is not aimed and not raised to the shoulder. The other arm hangs relaxed at the side. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
  gripTarget: "none",
  categories: ["held-weapon"],
  poseRef: "bow/crossbow-rest.png",
  appliesTo: (w) => w.shape === "crossbow",
};

/**
 * Shields were the one pair that was already consistent — two assets, two
 * prompts, no mirroring. They are folded into the same scheme anyway, because
 * the old wording leaned on the model understanding "the character's LEFT
 * arm", which is exactly the judgement mirror mode exists to avoid asking for.
 */
const SHIELD_RIGHT: PromptTemplate = {
  id: "shield-right",
  label: "Right arm",
  template:
    "The character from image 1 carries the {item} from image 2 strapped to their RIGHT forearm, held across the body so the face of the shield is toward the viewer. The other arm is unchanged. Match ONLY the pose and shield placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3.",
  gripTarget: "bottom-left",
  categories: ["shield"],
  poseRef: "shield/shield-right.png",
};

export const PROMPT_TEMPLATES: PromptTemplate[] = [
  // First, so polearms default to it — see the note on the const.
  STAFF_UPRIGHT_RIGHT,
  mirrorOf(STAFF_UPRIGHT_RIGHT, "staff-upright-left", "Planted upright (left)"),
  RIGHT_HAND_GREAT,
  mirrorOf(RIGHT_HAND_GREAT, "left-hand-great"),
  RIGHT_HAND,
  mirrorOf(RIGHT_HAND, "left-hand"),
  {
    id: "two-hands",
    label: "Two hands",
    // `{twoHandedGrip}` is filled per weapon shape. The sword wording — "below
    // the crossguard", "near the pommel" — used to be hardcoded here and
    // applied to greataxes, halberds and crossbows alike.
    template:
      `The character from image 1 holds the {item} from image 2 with BOTH hands. {twoHandedGrip} Each hand is individually and firmly wrapped around the {grip}, with a clear gap between them — the hands do not hold each other and the fingers of the two hands do not merge. Both hands have five fingers. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
    gripTarget: "bottom-left",
    categories: ["held-weapon"],
    poseRef: TWO_HANDED_POSES.blade,
    poseRefFor: (w) => TWO_HANDED_POSES[w.shape] ?? TWO_HANDED_POSES.blade,
    // Offered whenever the weapon actually takes two hands. It used to be
    // offered for daggers and wands, which have nowhere to put the second
    // hand, and withheld from nothing.
    appliesTo: (w) =>
      w.shape !== "bow" && w.shape !== "shield" && canUseTwoHands(w),
  },
  {
    id: "ceremonial",
    label: "Ceremonial / point down",
    template:
      `The character from image 1 holds the {item} from image 2 vertically in front of their body, blade pointing downward toward the ground. Both hands grip the {grip} at chest height. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
    gripTarget: "top-left",
    categories: ["held-weapon"],
    excludeGreatWeapons: false,
    onlyGreatWeapons: true,
    poseRef: "great/ceremonial.png",
    appliesTo: (w) => w.shape !== "bow" && w.shape !== "crossbow",
  },
  {
    id: "on-back",
    label: "On back",
    template:
      "The character from image 1 has the {item} from image 2 strapped to their back, BEHIND their body — not in front. The weapon is not held in the hands. The {grip} is visible peeking over one shoulder from behind. Match ONLY the weapon placement and strap arrangement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. Neither hand is touching the weapon. The character faces the viewer.",
    gripTarget: "none",
    categories: ["held-weapon"],
    excludeGreatWeapons: false,
    onlyGreatWeapons: true,
    poseRef: "great/on-back.png",
    appliesTo: (w) => w.shape !== "bow" && w.shape !== "crossbow",
  },
  {
    id: "at-hip",
    label: "At hip / belt",
    template:
      `{beltDescription} ${SIZE_EMPHASIS} Neither hand is touching the weapon. The character is facing the viewer. Keep the character's face, body, armor, pose, and background unchanged.`,
    gripTarget: "none",
    categories: ["held-weapon"],
    excludeGreatWeapons: true,
    poseRef: "hip.png",
    appliesTo: (w) => w.shape !== "bow" && w.shape !== "crossbow",
  },
  // ── BOW: draw and rest ───────────────────────────────────────────────────
  BOW_DRAW_RIGHT,
  mirrorOf(BOW_DRAW_RIGHT, "bow-draw-left", "Draw left"),
  BOW_AT_REST_RIGHT,
  mirrorOf(BOW_AT_REST_RIGHT, "bow-rest-left", "At rest (left)"),
  // ── LONGBOW: draw poses (great weapon) ───────────────────────────────────
  LONGBOW_DRAW_RIGHT,
  mirrorOf(LONGBOW_DRAW_RIGHT, "longbow-draw-left", "Draw left"),
  // ── CROSSBOW ─────────────────────────────────────────────────────────────
  CROSSBOW_AT_REST_RIGHT,
  mirrorOf(CROSSBOW_AT_REST_RIGHT, "crossbow-rest-left", "At rest (left)"),
  // ── SHIELD: arm-mounted poses ─────────────────────────────────────────────
  SHIELD_RIGHT,
  mirrorOf(SHIELD_RIGHT, "shield-left", "Left arm"),
  {
    id: "worn-head",
    label: "Wear on head",
    template:
      "The {item} from the reference is placed firmly on the character's head. The {item} sits naturally on the skull, properly fitted and proportional to the character's head size. Keep the character's face, body, and background unchanged.",
    gripTarget: "none",
    categories: ["worn-head"],
  },
  {
    id: "worn-body",
    label: "Wear on body",
    template:
      "The character is wearing the {item} from the reference directly on their torso. The {item} replaces any existing armor or clothing in that slot. The {item} fits naturally on the character's frame, proportional to their body size. Keep the character's face, pose, and background unchanged.",
    gripTarget: "none",
    categories: ["worn-body"],
  },
  {
    id: "worn-hands",
    label: "Wear on hands",
    template:
      "The character is wearing the {item} from the reference on their hands. The {item} fits snugly over both hands, proportional to the character's hand size. Keep the character's face, body, and background unchanged.",
    gripTarget: "none",
    categories: ["worn-hands"],
  },
  {
    id: "worn-feet",
    label: "Wear on feet",
    template:
      "The character is wearing the {item} from the reference on their feet. The {item} fits naturally, proportional to the character's body. Keep the character's face, body, and background unchanged.",
    gripTarget: "none",
    categories: ["worn-feet"],
  },
  {
    id: "accessory",
    label: "Wear accessory",
    template:
      "{accessoryDescription} Keep the character's face, body, pose, and background unchanged.",
    gripTarget: "none",
    categories: ["accessory"],
  },
];
