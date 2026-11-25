/**
 * The recipe for every generated image checked into `public/`.
 *
 * Two kinds live here:
 *
 * - `eval/` — fixtures for the generation matrix in `/eval`. They stand in for
 *   what a user uploads, so they are deliberately varied: different weapon
 *   classes, different grip quadrants, one bow lying sideways, three character
 *   framings. A fixture set that is all the easy case measures nothing.
 *
 * - `poses/` — the pose references fed to the model as image 3. These are
 *   generated *from each other* via `refs`, not from scratch, because the whole
 *   value of the set is that the mannequin, lighting and background are
 *   identical across it. A fresh text-to-image roll per pose would drift, and
 *   drift in image 3 is style the model can leak into the result.
 */

/** Carried verbatim into every pose prompt — this is the house style that
 * `public/poses/README.md` documents. */
const MANNEQUIN =
  "A neutral grey 3D mannequin, no face, no clothing, no distinctive features, " +
  "standing on a plain white background with a soft shadow. Full body, feet " +
  "included, centred in frame, facing the viewer. The prop is plain and " +
  "untextured — no ornament, no colour, no material detail.";

/** Pose refs are portrait so the crop-to-framing step has headroom to work
 * with; a landscape reference becomes an unusable strip once cropped. */
const POSE_SIZE = { width: 768, height: 1024 };

const ITEM_STYLE =
  "A single fantasy RPG item rendered as game inventory art, centred on a plain " +
  "flat white background, no text, no labels, no border, no watermark, no hands, " +
  "no character — the item alone, lit evenly, full item visible within the frame.";

const evalItem = (path, prompt) => ({
  path: `eval/${path}`,
  prompt: `${prompt} ${ITEM_STYLE}`,
  size: { width: 1024, height: 1024 },
});

/**
 * The reference every other pose is grown from.
 *
 * Picked because it is already in house style and shows the cleanest version
 * of what the set needs: portrait, full body, feet in frame, front-facing,
 * one plain prop, nothing else going on.
 */
const POSE_ANCHOR = "poses/great/right-hand-great.png";

/**
 * A pose reference, edited out of the anchor rather than generated fresh.
 *
 * `-left`/`-right` in these names is the MANNEQUIN's limb, not the side of the
 * frame — a figure facing the viewer has its right hand on the viewer's left.
 * The prompts below say both, because getting this backwards is how the bow
 * references ended up contradicting their own templates.
 */
const pose = (path, change, { mirror = false } = {}) => ({
  path: `poses/${path}`,
  size: POSE_SIZE,
  refs: [POSE_ANCHOR],
  // `mirror` flips the render after download. Set it where the model
  // stubbornly produces the handedness backwards — see `mirror()` in
  // generate-assets.mjs. Always verify against the image, never the filename.
  mirror,
  prompt:
    `Keep the EXACT same grey mannequin from image 1 — same body, same ` +
    `proportions, same smooth untextured grey material, same featureless ` +
    `head, same plain white background, same soft shadow, same lighting and ` +
    `same camera distance. Change ONLY the pose and the prop it holds. ` +
    `${change} ${MANNEQUIN}`,
});

export const ASSETS = [
  // ── Eval fixtures: weapons ────────────────────────────────────────────────
  // Most sit diagonally with the grip at bottom-left, which is the orientation
  // the pipeline treats as canonical.
  evalItem(
    "longsword.png",
    "A plain steel longsword lying diagonally across the frame, hilt at the " +
      "lower left, blade tip at the upper right."
  ),
  evalItem(
    // The first attempt here came back with a one-hand grip and the analyser
    // duly called it a longsword, which quietly swapped the whole fixture onto
    // the non-great-weapon placements. The grip length is the only cue the
    // analyser has on a blank background, so it has to be unmistakable.
    "greatsword.png",
    "An enormous two-handed zweihander greatsword. The leather-wrapped grip is " +
      "very long — long enough for two hands side by side with a gap between " +
      "them — and there are side rings and parrying hooks above the crossguard. " +
      "The blade is extremely long and broad. It lies diagonally, pommel at the " +
      "lower left, blade tip at the upper right."
  ),
  evalItem(
    "greataxe.png",
    "A massive double-bladed battle greataxe on a long wooden haft, lying " +
      "diagonally, haft butt at the lower left, axe head at the upper right."
  ),
  evalItem(
    "warhammer.png",
    "A heavy two-handed war hammer with a blunt steel head and long haft, " +
      "lying diagonally, haft butt at the lower left, head at the upper right."
  ),
  evalItem(
    "halberd.png",
    "A long halberd polearm with an axe blade and spike at its head, lying " +
      "diagonally, shaft butt at the lower left, head at the upper right."
  ),
  // Vertical items exercise the centre-grip path in `normalizeGripQuadrant`.
  evalItem(
    "quarterstaff.png",
    "A plain wooden quarterstaff standing perfectly vertical and centred, " +
      "upright, filling the height of the frame."
  ),
  evalItem(
    "longbow.png",
    "A tall wooden longbow standing vertical and centred, strung, unbent, " +
      "filling the height of the frame."
  ),
  evalItem(
    "shortbow.png",
    "A compact recurve shortbow standing vertical and centred, strung, unbent."
  ),
  // Deliberately sideways — this is the case the pipeline currently ignores.
  evalItem(
    "shortbow-sideways.png",
    "A compact recurve shortbow lying flat on its side, horizontal, limbs " +
      "pointing left and right, string along the bottom."
  ),
  evalItem(
    "crossbow.png",
    "A wooden crossbow with a steel prod and a shoulder stock, seen from the " +
      "side, stock at the lower left, prod and limbs at the upper right."
  ),
  evalItem(
    "kite-shield.png",
    "A heater-shaped kite shield seen face-on, centred, plain steel rim and " +
      "painted wooden face."
  ),
  evalItem(
    "dagger.png",
    "A plain steel dagger lying diagonally, hilt at the lower left, point at " +
      "the upper right."
  ),

  // ── Eval fixtures: characters ─────────────────────────────────────────────
  // Mostly empty hands, so a placement is measured on its own terms rather
  // than on how well it fought an existing weapon.
  //
  // `character-armed` is the deliberate exception, and it was missing for too
  // long. Reasoning that armed characters "measure the wrong thing" quietly
  // excluded the single most common real upload — finished character art is
  // usually holding something — and so the pipeline went a long time without
  // anything telling the model to take the old weapon off.
  {
    path: "eval/character-full-body.png",
    size: { width: 682, height: 1024 },
    prompt:
      "Digital fantasy character illustration of a human warrior standing " +
      "facing the viewer, full body from head to feet, arms relaxed at their " +
      "sides, both hands completely empty and holding nothing. Leather and " +
      "plate armour, detailed painterly RPG art style, simple muted " +
      "background. No weapons anywhere in the image.",
  },
  {
    path: "eval/character-upper-body.png",
    size: { width: 768, height: 1024 },
    prompt:
      "Digital fantasy character illustration of an elven ranger facing the " +
      "viewer, framed from the head to the hips, arms relaxed, both hands " +
      "completely empty and holding nothing. Green and brown travelling " +
      "leathers, detailed painterly RPG art style, simple muted background. " +
      "No weapons anywhere in the image.",
  },
  {
    path: "eval/character-portrait.png",
    size: { width: 768, height: 1024 },
    prompt:
      "Digital fantasy character illustration of a dwarven cleric facing the " +
      "viewer, framed from the head to the chest, shoulders visible, hands not " +
      "in frame. Chainmail and a heavy cloak, detailed painterly RPG art " +
      "style, simple muted background. No weapons anywhere in the image.",
  },
  {
    path: "eval/character-armed.png",
    size: { width: 682, height: 1024 },
    prompt:
      "Digital fantasy character illustration of an elderly human wizard " +
      "facing the viewer, full body from head to feet, in grey and green " +
      "robes. He is already holding a tall plain wooden walking staff " +
      "upright in one hand, gripped at chest height, its base resting on the " +
      "ground. Detailed painterly RPG art style, simple muted background.",
  },

  // ── Pose references ───────────────────────────────────────────────────────
  // Every one of these is derived from `great/right-hand-great.png`. The set
  // had drifted into three different mannequins — a smooth male one for the
  // swords, a smooth female one for the bows, and a jointed wooden artist's
  // figure for the ceremonial pose — which is style the model can leak out of
  // image 3 and into the result. Anchoring them all to one reference is the
  // cheapest way to stop that.
  pose(
    "two-hands/axe.png",
    "The mannequin now grips a huge plain two-handed battle axe with BOTH " +
      "hands on the wooden haft, held across the body at waist height. The " +
      "upper hand grips the haft just below the axe head; the lower hand " +
      "grips the very bottom of the haft near its butt. There is a clear gap " +
      "between the two hands. Each hand is individually wrapped around the " +
      "haft — the hands do not touch or hold each other. The axe head is " +
      "raised toward the upper right."
  ),
  pose(
    "two-hands/polearm.png",
    "The mannequin now grips a very long plain polearm with BOTH hands on the " +
      "shaft, held diagonally across the body. The hands are spaced far apart " +
      "— roughly shoulder width — one at chest height and one near the hip. " +
      "Each hand is individually wrapped around the shaft; the hands do not " +
      "touch each other. The shaft runs from near the floor on the lower left " +
      "to well above the head on the upper right."
  ),
  pose(
    "two-hands/crossbow.png",
    "The mannequin now holds a plain crossbow with BOTH hands, aimed forward " +
      "and slightly to its right. The butt of the crossbow's stock is pressed " +
      "firmly into its right shoulder, the right hand grips the pistol grip " +
      "behind the trigger, and the left hand is placed flat underneath the " +
      "forestock supporting it from below. The crossbow is level and " +
      "horizontal. The bow limbs are at the far end, pointing away."
  ),
  pose(
    // Rendered left-handed and flipped: asking for the bow on the viewer's
    // left reliably produced it on the viewer's right.
    "bow/draw-right.png",
    "The mannequin now holds a plain recurve bow in an archer's draw, but " +
      "still faces the viewer with its chest and hips square to camera, head " +
      "turned only slightly. One arm is extended out to the side holding the " +
      "bow's centre grip, so the bow is on the viewer's RIGHT. The other hand " +
      "draws the bowstring back to the jaw. The bow is upright and vertical, " +
      "its limbs pointing up and down, an arrow nocked and level.",
    { mirror: true }
  ),
  pose(
    // The pose a staff is almost always drawn in, and the one the app had no
    // asset for. Every placement a staff was offered showed a sword: a
    // longsword angled across the chest for one hand, a greatsword point-down
    // for ceremonial, a greatsword slung for on-back. The only way to get a
    // staff rendered at full length was the two-handed grip, which forces the
    // hands apart along the shaft — the length came from the geometry, not
    // from any instruction.
    "rest/staff-right.png",
    "The mannequin now stands relaxed, holding a tall plain quarterstaff " +
      "upright and perfectly vertical in its RIGHT hand, so the staff is on " +
      "the viewer's LEFT. The staff is a ROUND CYLINDRICAL wooden pole of " +
      "even thickness along its whole length, like a broom handle — it is " +
      "NOT a blade, it is not flat, and it does not taper to a point. The " +
      "hand wraps right around the pole at about chest height, the bottom " +
      "end rests on the ground beside the foot, and the top end reaches " +
      "above the head. The left arm hangs relaxed at the side."
  ),
  pose(
    "bow/rest-right.png",
    "The mannequin now stands relaxed holding a tall plain longbow upright " +
      "and vertical in its RIGHT hand, so the bow is on the viewer's left. " +
      "The lower limb rests near the floor beside the foot and the upper limb " +
      "reaches above the head. The bow is undrawn with no arrow nocked. The " +
      "left arm hangs relaxed at the side."
  ),
  pose(
    "bow/crossbow-rest.png",
    "The mannequin now stands relaxed holding a plain crossbow lowered in its " +
      "RIGHT hand, so the crossbow is on the viewer's left. The hand grips " +
      "the pistol grip behind the trigger and the crossbow hangs angled down " +
      "toward the floor, limbs horizontal. The left arm hangs relaxed at the " +
      "side. The crossbow is not aimed and not shouldered."
  ),
  pose(
    // The shipped asset renders two separate weapon fragments — a hilt over
    // the shoulder and a loose blade at the hip, with a hand touching it —
    // while the prompt insists neither hand touches the weapon.
    "great/on-back.png",
    "The mannequin now stands relaxed with BOTH arms hanging at its sides and " +
      "both hands empty and clearly visible. ONE single plain greatsword is " +
      "strapped diagonally across its BACK, behind the body. Only the hilt " +
      "and pommel are visible, peeking up over the right shoulder from " +
      "behind. The blade is entirely hidden behind the torso. Simple straps " +
      "cross the chest. There is exactly one weapon in the image and neither " +
      "hand touches it."
  ),
];

export { MANNEQUIN, POSE_SIZE };
