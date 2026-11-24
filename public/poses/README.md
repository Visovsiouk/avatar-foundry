# Pose Reference Images

These images are fed to FLUX 2 Edit as a third reference input ("image 3") to
guide how the character holds or wears a weapon. The templates in
[`src/lib/equipment.ts`](../../src/lib/equipment.ts) name them.

They are cropped at request time to the character's detected framing — a
portrait gets the top 35% of the reference, so the model isn't shown a pair of
feet it then tries to match.

## They are generated, not hand-made

Every asset here is produced by
[`scripts/generate-assets.mjs`](../../scripts/generate-assets.mjs) from the
recipe in [`scripts/asset-manifest.mjs`](../../scripts/asset-manifest.mjs):

```sh
node scripts/generate-assets.mjs poses/          # anything missing
node scripts/generate-assets.mjs --force poses/two-hands/axe.png
```

Edit the prompt in the manifest, re-run with `--force`, and look at the result.
Do not hand-edit a PNG here without updating its prompt, or the next person to
regenerate the set will silently undo your fix.

## House style

Every image is a **neutral grey 3D mannequin on a plain white background**,
rendered full-body and facing the viewer, holding a plain untextured prop.

That blandness is the point. The prompt tells the model to copy the pose and
*nothing else*, and a featureless mannequin gives it nothing to accidentally
borrow. A fantasy warrior in armour here would leak that armour into the result.

New poses are generated **from `great/right-hand-great.png`** rather than from
scratch, via the `refs` field in the manifest. The set had drifted into three
different mannequins — a smooth male one for the swords, a smooth female one
for the bows, and a jointed wooden artist's figure for the ceremonial pose —
and that inconsistency is style the model can pull into the output. Growing
each new pose out of one anchor keeps the body, lighting and backdrop identical
across the set.

**When adding or regenerating a reference:**

- Neutral grey mannequin, no face, no clothing, no distinctive features
- Plain white or very light background, soft shadow at most
- Full body, feet included, centred, facing the viewer
- Portrait aspect (768×1024) — a landscape reference becomes an unusable strip
  once it has been cropped to the character's framing
- Plain untextured prop — no ornament, no colour, no material detail
- The pose is the only information the image should carry

## Naming, and the trap in it

`-left` / `-right` names the **limb**, not the side of the frame:

- `shield-right.png` — the shield is on the character's **right** arm, which
  appears on the **viewer's left**, because the figure faces the viewer

Getting this backwards is how `bow-draw-right` ended up pointing at the
left-hand reference for a long time. **Check the image, not the filename.**

The model makes this mistake too: asked for a bow in the mannequin's right
hand, it reliably rendered the left. `bow/draw-right.png` therefore carries
`mirror: true` in the manifest, which flips the render after download. If a
generated pose comes out the wrong way round, set that flag rather than
re-rolling.

## Only right-handed poses are needed

There is no left-handed asset for any placement, and there should not be one.

Left-handed placements are produced by mirroring: the character image is
flipped, the normal right-handed pose is generated, and the result is flipped
back. `mirrorOf()` in `equipment.ts` derives the left template from the right
one so the two can never drift apart — same prompt, same pose reference, one
flip. Adding a `-left` asset and pointing a mirrored template at it reintroduces
a second flip, the two cancel, and the placement silently becomes a duplicate
of its right-handed twin. That is exactly the bug this arrangement exists to
prevent, and a test in `equipment.test.ts` fails if it comes back.

## In use

| File | Used by | Pose |
|---|---|---|
| `great/right-hand-great.png` | `right-hand`, `right-hand-great` (+ mirrors) | Single-handed grip at chest height, blade angled up across the body |
| `great/ceremonial.png` | `ceremonial` | Blade down, both hands on the hilt at chest height |
| `great/on-back.png` | `on-back` | One weapon strapped across the back, hilt over the shoulder, hands empty |
| `hip.png` | `at-hip` | Sheathed at the hip, hands at the sides |
| `two-hands/sword.png` | `two-hands` (blades) | Both hands on the hilt, one below the crossguard, one near the pommel |
| `two-hands/axe.png` | `two-hands` (axes, hammers) | Upper hand below the head, lower hand at the butt of the haft |
| `two-hands/polearm.png` | `two-hands` (polearms) | Hands a shoulder-width apart on a long diagonal shaft |
| `two-hands/crossbow.png` | `two-hands` (crossbows) | Stock braced in the shoulder, support hand under the forestock |
| `bow/draw-right.png` | `bow-draw-right`, `longbow-draw-right` (+ mirrors) | Archer's draw, square to camera, bow in the right hand |
| `bow/rest-right.png` | `bow-rest-right` (+ mirror) | Bow upright and undrawn at the right side |
| `bow/crossbow-rest.png` | `crossbow-rest-right` (+ mirror) | Crossbow lowered in the right hand |
| `shield/shield-right.png` | `shield-right` (+ mirror) | Shield on the right forearm, face toward the viewer |

## Superseded, kept for reference

These are no longer wired to any template. They are retained because they
document the old arrangement, not because anything reads them.

- `bow/bow-action-left.png`, `bow/bow-action-right.png` — the original draw
  poses. Landscape, three-quarter profile, aiming across the frame, roughly 40%
  empty. Character uploads face the viewer, so these asked the model to rotate
  the character into profile *and* leave their face unchanged, and the
  crop-to-framing step then cut the bow in half. Replaced by
  `bow/draw-right.png`.
- `bow/longbow-left.png`, `bow/longbow-right.png` — a longbow at rest, correct
  but landscape. Replaced by the portrait `bow/rest-right.png`.
- `great/left-hand-great.png`, `shield/shield-left.png` — left-handed mirrors,
  made redundant by `mirrorOf()`. See the section above before wiring either
  back in.
