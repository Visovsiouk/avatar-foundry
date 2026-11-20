import { GripTarget, ItemCategory } from "@/lib/types";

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
  itemFilter?: (item: string) => boolean;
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

export function getTwoHandedDescription(item: string, grip: string): string {
  const SIZE_EMPHASIS = "The weapon must be proportional to the character's body, maintaining its full length and size.";
  const { isAxeOrHammer, isStaff, isCrossbow } = getItemFlags(item);
  if (isAxeOrHammer) return `The character holds the ${item} from the reference with both hands on the ${grip}. One hand grips near the head, the other hand grips the lower ${grip}. Both hands are firmly wrapped around the ${grip}, not around each other. ${SIZE_EMPHASIS} Keep the character's face, armor, and background unchanged.`;
  if (isStaff) return `The character holds the ${item} from the reference with both hands on the ${grip}. The hands are spaced apart — one hand gripping the upper ${grip}, the other gripping the lower ${grip}. Both hands are firmly wrapped around the ${grip}, not around each other. ${SIZE_EMPHASIS} Keep the character's face, armor, and background unchanged.`;
  if (isCrossbow) return `The character holds the ${item} from the reference with both hands. One hand grips the trigger housing, the other supports the front of the ${item}. The ${item} is aimed forward. ${SIZE_EMPHASIS} Keep the character's face, armor, and background unchanged.`;
  // No override — keep the default sword template
  return "";
}

export function isGreatWeapon(item: string): boolean {
  return /greatsword|zweihander|claymore|greataxe|great axe|halberd|polearm|pike|glaive|longbow|staff|quarterstaff|great hammer|maul/i.test(item);
}

// ────────────────────────────────────────────
// MASTER TEMPLATE LIST
// ────────────────────────────────────────────

export const SIZE_EMPHASIS = "The weapon must be proportional to the character's body, maintaining its full length and size.";

export const PROMPT_TEMPLATES: PromptTemplate[] = [
  {
    id: "right-hand-great",
    label: "Right hand",
    template:
      `The character from image 1 holds the {item} from image 2 in their RIGHT hand ONLY, gripping the {grip} with a single-handed grip. The {item} extends diagonally upward toward the top-left. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
    gripTarget: "bottom-left",
    categories: ["held-weapon"],
    onlyGreatWeapons: true,
    poseRef: "great/right-hand-great.png",
    itemFilter: (item) => !/longbow/i.test(item),
  },
  {
    id: "left-hand-great",
    label: "Left hand",
    template:
      `The character from image 1 holds the {item} from image 2 in their LEFT hand ONLY, gripping the {grip} with a single-handed grip. The {item} extends diagonally upward toward the top-right. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
    gripTarget: "bottom-left",
    categories: ["held-weapon"],
    useMirror: true,
    onlyGreatWeapons: true,
    poseRef: "great/left-hand-great.png",
    itemFilter: (item) => !/longbow/i.test(item),
  },
  {
    id: "right-hand",
    label: "Right hand",
    template:
      `The character's hand is gripping the {grip} of the {item} from the reference. ${SIZE_EMPHASIS} Keep the character's face, body, armor, and background unchanged.`,
    gripTarget: "bottom-left",
    categories: ["held-weapon"],
    excludeGreatWeapons: true,
    itemFilter: (item) => !/bow/i.test(item) || /crossbow/i.test(item),
  },
  {
    id: "left-hand",
    label: "Left hand",
    template:
      `The character's hand is gripping the {grip} of the {item} from the reference. ${SIZE_EMPHASIS} Keep the character's face, body, armor, and background unchanged.`,
    gripTarget: "bottom-left",
    categories: ["held-weapon"],
    useMirror: true,
    excludeGreatWeapons: true,
    itemFilter: (item) => !/bow/i.test(item) || /crossbow/i.test(item),
  },
  {
    id: "two-hands",
    label: "Two hands",
    template:
      `The character from image 1 holds the {item} from image 2 with both hands on the {grip} — one hand gripping the upper {grip} below the crossguard, the other hand gripping the lower {grip} near the pommel. Both hands are firmly wrapped around the {grip}, not around each other. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
    gripTarget: "bottom-left",
    categories: ["held-weapon"],
    poseRef: "two-hands.png",
    itemFilter: (item) => !/bow/i.test(item) || /crossbow/i.test(item),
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
    itemFilter: (item) => !/bow|crossbow/i.test(item),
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
    itemFilter: (item) => !/bow|crossbow/i.test(item),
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
    itemFilter: (item) => !/bow|crossbow/i.test(item),
  },
  // ── BOW: action draw poses (regular bow / crossbow) ──────────────────────
  {
    id: "bow-draw-left",
    label: "Draw left",
    template:
      `The character from image 1 holds the {item} from image 2 in a ready-to-fire stance. The right hand grips the bow's center {grip} firmly while the left hand draws the bowstring back toward the face. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
    gripTarget: "none",
    categories: ["held-weapon"],
    useMirror: true,
    poseRef: "bow/bow-action-left.png",
    itemFilter: (item) => /bow/i.test(item) && !/longbow|crossbow/i.test(item),
  },
  {
    id: "bow-draw-right",
    label: "Draw right",
    template:
      `The character from image 1 holds the {item} from image 2 in a ready-to-fire stance. The right hand grips the bow's center {grip} firmly while the left hand draws the bowstring back toward the face. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. ${SIZE_EMPHASIS}`,
    gripTarget: "none",
    categories: ["held-weapon"],
    // The right-draw asset, which this pointed at the left-draw one. The
    // template text ("the right hand grips the bow's center grip while the
    // left hand draws") describes exactly this image.
    poseRef: "bow/bow-action-right.png",
    itemFilter: (item) => /bow/i.test(item) && !/longbow|crossbow/i.test(item),
  },
  // ── LONGBOW: draw poses (great weapon) ───────────────────────────────────
  {
    id: "longbow-draw-left",
    label: "Draw left",
    template:
      "The character from image 1 holds the {item} from image 2 in a ready-to-fire stance. The right hand grips the bow's center {grip} firmly while the left hand draws the bowstring back toward the face. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. The {item} is a very long bow — it must extend from near the ground to well above the character's head, maintaining its full length and size.",
    gripTarget: "none",
    categories: ["held-weapon"],
    onlyGreatWeapons: true,
    useMirror: true,
    poseRef: "bow/bow-action-left.png",
    itemFilter: (item) => /longbow/i.test(item),
  },
  {
    id: "longbow-draw-right",
    label: "Draw right",
    template:
      "The character from image 1 holds the {item} from image 2 in a ready-to-fire stance. The right hand grips the bow's center {grip} firmly while the left hand draws the bowstring back toward the face. Match ONLY the pose and hand placement from image 3 — the character MUST keep their own face, armor, clothing, art style, and background from image 1. Do NOT copy the appearance of the figure in image 3. The {item} is a very long bow — it must extend from near the ground to well above the character's head, maintaining its full length and size.",
    gripTarget: "none",
    categories: ["held-weapon"],
    onlyGreatWeapons: true,
    // Same fix as `bow-draw-right`. Deliberately *not*
    // `bow/longbow-right.png`: that asset shows a longbow held at rest by the
    // side, undrawn, so it does not depict what this template asks for. The
    // longbow templates carry their scale in the prompt text instead.
    poseRef: "bow/bow-action-right.png",
    itemFilter: (item) => /longbow/i.test(item),
  },
  // ── SHIELD: arm-mounted poses ─────────────────────────────────────────────
  {
    id: "shield-left",
    label: "Left arm",
    template:
      "Remove the LEFT arm. The {item} from image 2 is held in front of the character's LEFT arm. Do not change anything on the other arm.",
    gripTarget: "bottom-left",
    categories: ["shield"],
    poseRef: "shield/shield-left.png",
  },
  {
    id: "shield-right",
    label: "Right arm",
    template:
      "Remove the RIGHT arm. The {item} from image 2 is held in front of the character's RIGHT arm. Do not change anything on the other arm.",
    gripTarget: "bottom-left",
    categories: ["shield"],
    poseRef: "shield/shield-right.png",
  },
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
