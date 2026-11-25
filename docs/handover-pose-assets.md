# Handover: pose asset consistency

Self-contained brief for a fresh session. Nothing here depends on prior
conversation.

## Background

`public/poses/*` holds the pose reference images fed to FLUX.2 Edit as
"image 3". Each tells the model where to put the character's limbs. They are
generated, not hand-made — the recipes live in
[`scripts/asset-manifest.mjs`](../scripts/asset-manifest.mjs) and are rendered
by [`scripts/generate-assets.mjs`](../scripts/generate-assets.mjs):

```sh
node scripts/generate-assets.mjs poses/                      # anything missing
node scripts/generate-assets.mjs --force poses/two-hands/axe.png
```

A recent pass rebuilt the bow and two-handed poses and fixed the mirror
wiring. That pass **checked each new asset in isolation and never checked the
set against itself**, which is how everything below survived. The audit was
triggered by a user report: with "Two hands" selected, a staff came out
visibly held in the character's *left* hand.

### The mirror convention (read before touching anything)

Models conflate "the character's left hand" with "the left of the frame", so
the pipeline never asks for a left-handed pose. It mirrors the character,
generates the easy right-handed case, and flips the result back. Left-handed
templates are therefore **derived** from right-handed ones by `mirrorOf()` in
[`src/lib/equipment.ts`](../src/lib/equipment.ts) — same prompt, same pose
asset, only `useMirror` differs.

Two consequences:

- Every pose asset should be **right-handed/right-lead**. There should be no
  `-left` asset wired to anything.
- `-left` / `-right` in a filename names the **limb**, not the side of the
  frame. A figure facing the viewer has its right hand on the viewer's **left**.
  **Verify against the image, never the filename.** The generator also tends to
  render handedness backwards from the prompt; `asset-manifest.mjs` has a
  `mirror: true` flag for that (see `bow/draw-right.png`).

## Findings

**Start with finding 0 — it subsumes much of the rest.**

### 0. Only `two-hands` has per-shape pose assets — 19 mismatched pairings

Every other placement shows a **sword**, whatever the weapon is. Audited by
resolving every item type and comparing the pose asset against what that
image actually depicts:

| Weapon shape | Placement | Asset | Shows |
|---|---|---|---|
| axe-or-hammer | `right-hand` / `right-hand-great` | `great/right-hand-great.png` | longsword ❌ |
| axe-or-hammer | `ceremonial` | `great/ceremonial.png` | greatsword ❌ |
| axe-or-hammer | `on-back` | `great/on-back.png` | greatsword ❌ |
| axe-or-hammer | `at-hip` | `hip.png` | sword + scabbard ❌ |
| polearm | `right-hand-great` | `great/right-hand-great.png` | longsword ❌ |
| polearm | `ceremonial` | `great/ceremonial.png` | greatsword ❌ |
| polearm | `on-back` | `great/on-back.png` | greatsword ❌ |

Affects `battle axe`, `greataxe`, `war hammer`, `maul`, `quarterstaff`,
`spear`, `halberd`. Bows, crossbows and shields are clean. Blades are clean by
definition.

This is the general form of a user-reported problem: a staff could not be
rendered at full height under any placement **except** the two-handed grip —
and that one only worked by accident, because spreading the hands along a
shaft forces the model to draw a long object. The length came from the pose
geometry, not from any instruction.

**Partly fixed.** `rest/staff-right.png` has been added — a shaft weapon stood
on the ground, held in one hand at chest height, full height in frame. It is
wired as `staff-upright-right` (+ mirror) and listed first so polearms default
to it. The equivalents for axes and hammers do not exist yet.

**Remaining:** per-shape assets for `right-hand`, `ceremonial`, `on-back` and
`at-hip`. An axe resting on the shoulder, a hammer hanging from a belt loop, a
polearm slung across the back. Each is one manifest entry plus a `poseRefFor`
on the template — the mechanism already exists, it was only ever used for
`two-hands`.

**Design note worth carrying forward.** `grip` (`one-handed` / `versatile` /
`two-handed`) is a *combat-mechanics* question — how many hands to swing it.
Placements are a question of *depiction* — how it is held in a standing
portrait. Those diverge: a staff is two-handed to fight with and one-handed to
stand holding. Gating which placements appear on `grip` is the root of this
whole family of problems. Prefer driving placements from **shape**, and let
`grip` only shape the two-handed grip *wording*.

---

Findings A–F below are asset-level: consistency, orientation and format.

Ordered by user impact. A–B were the first report; C–F are latent.

### A. The two-handed poses disagree on handedness — **user-visible**

| Asset | Weapon leans toward | Leading (upper) hand |
|---|---|---|
| `two-hands/sword.png` | viewer's left | character's **right** ✅ |
| `two-hands/axe.png` | viewer's right | character's **left** ❌ |
| `two-hands/polearm.png` | viewer's right | character's **left** ❌ |
| `two-hands/crossbow.png` | aimed viewer's right | right hand on grip, aimed across to character's left ⚠ |

Sword follows the right-lead convention. Axe and polearm are mirrored relative
to it. A staff classifies as `polearm`, gets the polearm pose, and comes out
left-led — which is exactly the report.

**Fix:** regenerate `axe.png` and `polearm.png` right-lead (add `mirror: true`
in the manifest, or reword, then verify by *looking*). Decide separately
whether the crossbow's aim direction should match.

### B. Four handed poses have no mirrored twin — **user-visible**

From a scan of `PROMPT_TEMPLATES`:

```
two-hands/sword.png     two-hands      (also axe/polearm/crossbow via poseRefFor)
great/ceremonial.png    ceremonial
great/on-back.png       on-back
hip.png                 at-hip
```

Every other placement has a left/right pair. These four do not, so the user
cannot flip them at all. `ceremonial` is roughly symmetric (blade straight
down, hands centred) so it is arguably fine; `on-back` (hilt over one
shoulder), `at-hip` (scabbard on one hip) and `two-hands` are definitely
handed and should pair.

**Fix:** add `mirrorOf()` twins. Note `two-hands` selects its asset
dynamically through `poseRefFor`, so the mirrored twin inherits that — check it
works for all four shapes.

**Naming is an open question.** "Two hands" reads as handedness-neutral, so
"Two hands" / "Two hands (left)" may confuse. Consider labelling by the lead
hand or by which way the weapon leans. Worth asking the user.

### C. Two live assets are still landscape

| Asset | Size | Crop floor | Used by |
|---|---|---|---|
| `hip.png` | 1024×768 | **0.95** | `at-hip` |
| `shield/shield-right.png` | 1024×768 | 0.70 | `shield-right`, `shield-left` |

References are cropped from the top to the character's framing. A landscape
source becomes an unusable wide strip, and the prop sits low, so the crop floor
in `POSE_MIN_CROP` has to be pushed so high it effectively disables cropping —
`hip.png` keeps 95% of the image regardless of framing. The bow assets had this
same defect and were re-rendered portrait; these two were missed.

**Fix:** re-render both at 768×1024, centred, then lower their floors.

### D. Eight assets are JPEGs with a `.png` extension

`great/right-hand-great.png`, `great/ceremonial.png`, `two-hands/sword.png`,
`hip.png`, `shield/shield-right.png`, and the four unused `bow/` originals.

Browsers sniff content so nothing breaks today. But JPEG puts ringing
artefacts around the mannequin against flat white, and carries no alpha — for
an image whose whole job is to be clean and bland, that is avoidable noise in
the model's input.

**Fix:** re-encode or re-render as real PNG. Low priority on its own; free if
they are being re-rendered for C and E anyway.

### E. At least three different mannequins

- Smooth anatomical male — `right-hand-great`, `on-back`, all `two-hands/*`
- **Jointed wooden artist's figure with shoes** — `ceremonial`
- **Segmented, part-robotic arm** — `shield-right`
- Smooth female — the four unused `bow/` originals

`public/poses/README.md` claims a single house style, and the prompt tells the
model to take nothing from image 3 but limb positions. Style still leaks —
white-background bleed from these references was a measured, fixed bug. A
wooden artist's figure is a distinctive look to risk leaking.

**Fix:** regenerate `ceremonial` and `shield-right` from the anchor
(`great/right-hand-great.png`) the way the newer assets are, via the `pose()`
helper in the manifest.

### F. `on-back` contradicts its own recipe

The manifest asks for the hilt "over the right shoulder"; the render puts it
over the character's **left**. Same backwards-handedness the bow draw needed
`mirror: true` for. Harmless until `on-back` gets a mirrored twin (finding B),
at which point the pair will be inverted.

### G. `hatchet` classifies as shape `other`

`inferWeaponClass` matches axes on `/axe|hammer|mace|flail|morningstar|maul/`,
and "hatchet" contains none of them, so it falls through to `other`. It then
gets the sword poses and no axe pose would ever apply even once axe assets
exist. Only affects the name-based fallback — the vision model would normally
answer `axe-or-hammer` directly — but the fallback is what runs whenever the
analyser returns prose instead of JSON.

Worth a sweep of `getItemTypeOptions("held-weapon")` in
[`src/lib/page-utils.ts`](../src/lib/page-utils.ts) against
`inferWeaponClass` to find other names that fall through: `morningstar`,
`trident`, `javelin` and `scepter` are the ones to check first.

### H. The self-check misses *adjacent* duplicates

`src/lib/self-check.ts` asks the vision model to enumerate the weapons it can
see and then count them. That was added precisely because an earlier version
answered "1" for a picture containing two bows; enumerating first fixed it,
and `npm run test:live` pins that case.

It still misses duplicates that **overlap**. Verifying the new planted pose,
`staff-upright-left` produced two parallel staves held together in the same
hand and the check reported no issues. Two bows on opposite sides of the
frame are countable; two shafts side by side read as one object with a split
end.

Worth trying: ask for the count of *grip points* or *distinct top ends*
rather than whole weapons, or ask the model to describe the silhouette before
counting. Add any fix to the live suite with a real image — this is exactly
the class of thing a mocked test cannot catch.

### I. Duplicates: two separate causes, one understood

Observed duplicate failures:

| Case | Mirrored? | Note |
|---|---|---|
| baseline `left-hand`, longsword | yes | two swords |
| `longbow-draw-left` | yes | two bows |
| `staff-upright-left` | yes | two staves — **but clean on a re-roll** |
| `left-hand-great`, armed character | yes | flagged by the self-check |
| `on-back`, quarterstaff | **no** | staff in hand *plus* a sword over the shoulder |

**`on-back` is understood and fixable.** Its pose asset shows a greatsword
strapped to the mannequin's back. The model draws that sword *in addition to*
the actual weapon, so the duplicate is the reference's own prop leaking into
the output. This is the strongest argument for finding 0 — a per-shape
`on-back` asset would likely fix it outright.

**The mirrored ones remain unexplained.** Four observations, but
`staff-upright-left` duplicated once and came back clean on a re-run of the
identical case, so whatever it is, it is probabilistic rather than
deterministic. It may be nothing more than variance that happens to have
landed on mirrored cases.

Before investing in a fix, get evidence: run one weapon's canonical and
mirrored variants ten times each through `/eval` and compare flagged counts.
If the effect is real, the likely mechanism is that a mirrored character
image is slightly off-distribution — reversed lighting, mirrored background
detail — and the model compensates by duplicating. A fallback would be to drop
mirroring where the pose asset is near-symmetric.

### J. No test enforces any of this

`src/tests/unit/lib/equipment.test.ts` now carries a `DEPICTS` table naming
what each wired asset actually shows, with two guards: every wired asset must
have an entry, and bows/crossbows/shields must never be shown another shape's
prop. **Blades, axes and polearms are deliberately excluded from the strict
check** — they share sword assets today (finding 0), so asserting them would
fail on a known backlog rather than on a regression. Widen the `strict` list
as each shape gets real assets; that is the finish line for finding 0.

Still unasserted:

- a handed pose **has** a mirrored twin
- assets are portrait
- assets are actually PNG

Add those and A–F become a red test list rather than a reading exercise.

## Suggested order

1. **J** — tests for orientation, format and mirror coverage. They should fail.
2. **0** — per-shape assets for `right-hand`, `ceremonial`, `on-back`,
   `at-hip`, starting with axe/hammer (7 of the 19 mismatches). Use
   `poseRefFor`, as `two-hands` already does. Widen `strict` in the fit test
   as you go.
3. **A** — regenerate `axe.png`, `polearm.png` right-lead for internal
   consistency. *Low urgency:* a user confirmed they liked the current
   left-lead polearm result, so this is a consistency fix, not a correction.
4. **C + E** — re-render `hip.png`, `shield-right.png`, `ceremonial.png`
   portrait, PNG, from the anchor. Lower their `POSE_MIN_CROP` floors.
5. **B** — add the missing `mirrorOf()` twins; agree labelling with the user.
6. **F** — fix `on-back` handedness when its twin is added.
7. **G** — fix `hatchet` and sweep the rest of `getItemTypeOptions`.
8. **H + I** — tighten the duplicate check, and run the ten-each comparison to
   confirm or kill the mirroring hypothesis. Do **I** before investing in any
   fix for it.
9. **D** — re-encode any stragglers.
10. Delete the now-unused originals (`great/left-hand-great.png`,
   `shield/shield-left.png`, `bow/bow-action-*.png`, `bow/longbow-*.png`,
   ~700 KB) — but confirm with the user, they are documented as kept for
   reference in `public/poses/README.md`.

## Known gaps elsewhere — not pose assets, but do not trip over them

Out of scope for this brief. Listed so they are not rediscovered as
surprises, or fixed twice.

1. **The cost figure understates by one vision call per forge.**
   `estimateForgeCost` in [`src/lib/pricing.ts`](../src/lib/pricing.ts) prices
   only the FLUX call's megapixels. The post-generation self-check added a
   `fal-ai/any-llm/vision` call to every forge and the estimate was never
   updated. The equipment and framing analyses are likewise unpriced, though
   those are per-upload rather than per-forge. This matters beyond the few
   cents: `pricing.ts` states that "a figure presented as certain is a figure
   nobody re-checks", and the certain figure is now wrong.

2. **Self-check results are not persisted.** `ForgeOutcome.check` drives a
   warning beside the latest result and is then discarded —
   `StoredGeneration` in [`src/lib/gallery-store.ts`](../src/lib/gallery-store.ts)
   has no field for it. Reopen a flagged generation from the gallery and the
   warning is gone.

3. **Worn items are untested by the harness.** `WEAPON_FIXTURES` in
   [`src/lib/eval-matrix.ts`](../src/lib/eval-matrix.ts) is twelve weapons and
   a shield — no helmet, armour, gauntlets, boots or amulet. Five of the
   twenty-three templates have never been exercised. This is the same blind
   spot that hid the "character already holding something" bug: fixtures were
   built for the paths under active debugging.

4. **The e2e suite needs `npx playwright install` first.** It had never run in
   this environment, which is how a strict-mode violation survived in
   `upload-flow.spec.ts` from the day it was written. Fixed in `06d491a`, but
   check the browser is present before trusting a green run.

## Verifying

- `npm run test:run` — 600 unit tests, all green before you start.
- `npm run test:e2e` — 7 pass, 10 skip without `FAL_E2E_KEY`. Needs
  `npx playwright install chromium` on a fresh machine.
- `npm run test:live` — opt-in, needs `FAL_E2E_KEY`, calls fal for real.
- **`/eval`** (dev only) runs a fixture grid through the real pipeline and
  flags bad results via the post-generation self-check. This is the only way to
  tell "this prompt is better" from "this roll was luckier". Export a run before
  and after.
- **Look at every regenerated asset.** Every single handedness bug in this
  project's history came from trusting a filename or a prompt instead of
  opening the image.

### Gotchas

- fal's queue has been slow in stretches — single generations taking minutes
  rather than 10–30s. If a run stalls, suspect the queue before the code;
  check `preview_network` for `202` polling.
- Editing any source file hot-reloads `/eval` and **destroys an in-flight
  run's results**. Do not edit mid-run.
- A full grid is ~70 generations. Select a subset while iterating.
- `.env.local` holds `FAL_KEY`; `next.config.js` exposes it to the dev client
  for the harness only, gated on `isDev`. Verified absent from production
  builds — keep it that way.
