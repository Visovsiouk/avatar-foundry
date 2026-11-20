# Pose Reference Images

These 12 images are fed to FLUX 2 Edit as a third reference input ("image 3") to
guide how the character holds or wears a weapon. The templates in
[`src/lib/equipment.ts`](../../src/lib/equipment.ts) each name one.

They are cropped at request time to the character's detected framing — a
portrait gets the top 35% of the reference, so the model isn't shown a pair of
feet it then tries to match.

## House style

Every image is a **neutral grey 3D mannequin on a plain white background**,
rendered full-body and facing the viewer, holding a plain untextured prop.

That blandness is the point. The prompt tells the model to copy the pose and
*nothing else* ("Do NOT copy the appearance of the figure in image 3"), and a
featureless mannequin gives it nothing to accidentally borrow. A fantasy
warrior in armour here would leak that armour into the result.

> **Note:** an earlier version of this file described these as AI-generated
> fantasy warriors in upper-body portrait crops. That does not match what
> shipped, and following those prompts would produce references that bleed
> style into every forge. The guidance below reflects the actual assets.

**When adding or regenerating a reference:**

- Neutral grey mannequin, no face, no clothing, no distinctive features
- Plain white or very light background, soft shadow at most
- Full body, feet included, centred, facing the viewer
- Plain untextured prop — no ornament, no colour, no material detail
- The pose is the only information the image should carry

## Naming

`-left` / `-right` names the **limb**, not the direction of motion:

- `shield-left.png` — the shield is on the character's **left** arm
- `bow-action-left.png` — the bow is held in the character's **left** hand
  (so the right hand draws — the standard right-handed archer)

Getting this backwards is how `bow-draw-right` ended up pointing at the
left-hand reference for a while. Check the image, not the filename.

---

## Held weapons

### `two-hands.png`

Both hands on the hilt at waist height, blade angled up and across the body to
the character's right. Used by the generic two-handed template.

> A neutral grey 3D mannequin standing facing the viewer, holding a plain
> longsword with both hands on the hilt at waist height. The hands are spaced
> apart on the grip — one below the crossguard, one near the pommel — each
> individually wrapped around the hilt, not holding each other. The blade
> angles upward and across the body. Plain white background, full body, soft
> shadow, no clothing, no facial features, untextured grey prop.

### `hip.png`

Sword sheathed at the character's right hip on a belt with a leg strap; both
hands hang at the sides, untouched. Used by the at-hip template.

> A neutral grey 3D mannequin standing facing the viewer, arms relaxed at its
> sides. A plain sword hangs in a scabbard at the right hip, attached to a
> simple belt with a thigh strap, hilt angled forward and clearly visible.
> Neither hand touches the weapon. Plain white background, full body, soft
> shadow, no clothing, no facial features, untextured grey prop.

## Great weapons (`great/`)

### `right-hand-great.png`

Sword in the character's right hand, blade extending diagonally up and across
toward the character's left.

> A neutral grey 3D mannequin standing facing the viewer, gripping a plain
> longsword in its right hand with a single-handed grip at chest height. The
> blade extends diagonally upward across the body. The left arm hangs relaxed.
> Plain white background, full body, soft shadow, no clothing, no facial
> features, untextured grey prop.

### `left-hand-great.png`

The mirror of the above — sword in the left hand. Used with mirror mode.

> As `right-hand-great.png`, with the sword in the left hand and the blade
> extending diagonally upward across the body to the right. The right arm hangs
> relaxed.

### `ceremonial.png`

Blade down, both hands on the hilt at chest height, solemn stance.

> A neutral grey 3D mannequin standing facing the viewer, holding a plain
> greatsword vertically in front of the body with the blade pointing downward
> toward the ground. Both hands grip the hilt at chest height, the pommel near
> the chin, the blade extending past the knees. Plain white background, full
> body, soft shadow, no clothing, no facial features, untextured grey prop.

### `on-back.png`

Weapon strapped across the back, seen from the front, hands free.

> A neutral grey 3D mannequin viewed from the front, facing the viewer. A plain
> greatsword is strapped diagonally across its back — only the hilt is visible,
> peeking over one shoulder from behind. Simple straps cross the chest in an
> X-pattern. Both hands hang at the sides, not touching the weapon. Plain white
> background, full body, soft shadow, no clothing, no facial features,
> untextured grey prop.

## Bows (`bow/`)

### `bow-action-left.png`

Bow in the **left** hand, right hand drawing the string to the face, arrow
pointing to the character's left. The standard right-handed archer.

> A neutral grey 3D mannequin in an archer's stance facing the viewer, holding
> a plain recurve bow in its left hand with the arm extended, while the right
> hand draws the bowstring back to the jaw. An arrow is nocked and level. Plain
> white background, full body, soft shadow, no clothing, no facial features,
> untextured grey prop.

### `bow-action-right.png`

The mirror of the above — bow in the right hand, left hand drawing.

> As `bow-action-left.png`, mirrored: the bow is held in the right hand and the
> left hand draws the string.

### `longbow-left.png`

A longbow held **at rest**, vertical, in the left hand, string slack, standing
upright. Note this is *not* a draw pose.

> A neutral grey 3D mannequin standing upright facing the viewer, holding a
> tall plain longbow vertically at its left side, the lower limb resting near
> the floor and the upper limb reaching above the head. The bow is undrawn, no
> arrow nocked. The right arm hangs relaxed. Plain white background, full body,
> soft shadow, no clothing, no facial features, untextured grey prop.

### `longbow-right.png`

The mirror of the above — longbow at rest in the right hand.

> As `longbow-left.png`, mirrored.

**Currently unused.** The longbow draw templates reference
`bow-action-right.png` / `bow-action-left.png` and carry the longbow's scale in
their prompt text instead, because these two show a resting pose rather than a
draw. They are kept for a future "longbow at rest" placement.

## Shields (`shield/`)

### `shield-left.png`

Round shield carried on the character's **left** forearm, covering the torso's
left side. The right arm is free.

> A neutral grey 3D mannequin standing facing the viewer, carrying a plain
> round shield strapped to its left forearm, held across the body at waist
> height so the shield face is toward the viewer. The right arm hangs relaxed
> at the side. Plain white background, full body, soft shadow, no clothing, no
> facial features, untextured grey prop.

### `shield-right.png`

The mirror of the above — shield on the right forearm.

> As `shield-left.png`, mirrored.
