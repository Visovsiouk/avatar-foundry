# Character Forge

**AI-powered character equipment integration tool** — Upload a character image and a weapon/armor/equipment image, and let AI forge them together with intelligent pose and grip alignment.

Built with **Next.js** and **FLUX 2 Edit** on [fal.ai](https://fal.ai).

---

## How It Works

1. **Upload a character** — Your base character artwork (any art style)
2. **Upload equipment** — The weapon, armor, or item you want to add
3. **AI analyzes both images** — Identifies item type, grip position, and how much of the character's body is in frame
4. **Pick a pose template** — Choose how the character holds or wears the item
5. **Forge** — FLUX 2 Edit combines the images with automatic grip alignment, pose references, and style preservation

## Bring your own key

**Image generation runs on your own fal account, from your own browser.** You paste a fal key, it is kept in this tab (or on this device, if you tick the box), and it never reaches our server. Every generation request goes straight from your browser to fal — there is no server in the middle to proxy, log, or leak it.

**There is no server.** Uploads, image analysis, and generation all run in the browser against fal, on your key. The app ships as static files with no API routes, no environment variables, and nothing to configure.

A forge costs roughly **$0.08** on your fal account at the default model.

## Features

- **Equipment analysis** — Identifies item type, category, grip position, and writes a description, via fal's vision router. Every answer is editable, including the grip quadrant, because that one decides which way the item gets flipped.
- **Centred grips are not guessed at** — A vertically oriented item (an upright staff, a spear) has its grip *on* the centre line, so "which quadrant" has no answer. Asked anyway, the router picks a side arbitrarily and the item gets mirrored on a coin toss. The model can now answer `bottom-center`, which resolves to the side that produces no flip.
- **Character framing detection** — Detects full-body, upper-body, portrait, or close-up, and crops the pose reference to match so the model doesn't zoom out
- **Smart grip alignment** — Computes horizontal/vertical flips to orient the weapon grip correctly for the chosen pose
- **23 pose templates** — Held weapons (one-hand, two-hand, at hip, on back, ceremonial), bows (draw and at-rest), longbows, crossbows (shouldered and at-rest), shields, worn armor (head, body, hands, feet), and accessories
- **Pose references per weapon shape** — Two hands on a greatsword hilt look nothing like two hands on a polearm shaft or a shouldered crossbow, so each gets its own reference. All of them are generated from one anchor pose by [`scripts/generate-assets.mjs`](scripts/generate-assets.mjs), which keeps the mannequin, lighting and backdrop identical across the set
- **Mirror mode** — Models conflate "the character's left hand" with "the left of the frame", so the pipeline never asks: it mirrors the character, generates the easy right-handed case, and flips the result back. Left-handed templates are *derived* from right-handed ones by `mirrorOf()` rather than written by hand, because mirroring has to happen exactly once — mirror the character, point at the opposite asset and say "LEFT" in the prompt, and the flips cancel out into a duplicate of the right-handed result
- **Classification, not naming** — Placements are selected from a weapon's shape (blade, axe, polearm, bow, crossbow, shield) and grip (one-handed, versatile, two-handed), not from its name. The vision model is unreliable about names — it reads a zweihander as a "longsword" — and routing on the name meant a misread silently removed the two-handed placements. "Does this need both hands?" is a question about a picture; "is this a greatsword?" is a question about D&D
- **Post-generation self-check** — Every result goes back through the vision model: is there exactly one weapon, is the face clear, do the hands look like hands, is the item complete? Problems appear as a warning beside the image, never as a reason to withhold it — you paid for those pixels. The first version of this prompt confidently reported *one* bow in a picture of two, so [a live test](src/tests/live/self-check.live.test.ts) pins it against real images
- **Weapon orientation** — A bow uploaded lying on its side is stood upright before it is sent, and the grip quadrant is rotated with it. Only bows and crossbows, which have an orientation worth being confident about
- **Aspect ratio selection** — 6 output sizes, suggested from the weapon type and the character's proportions
- **Persistent gallery** — Generations are saved on your device with a local thumbnail and the full parameter set, so the gallery survives a reload and renders offline
- **ZIP export** — Download every full-size image plus a `manifest.json` of the settings that produced them
- **Re-forge** — Use a generated result as the new character for iterative editing

## Getting Started

### Prerequisites

- Node.js 18+
- A [fal.ai](https://fal.ai) account — the key is pasted into the app at runtime, not configured here

### Setup

```bash
git clone <your-repo-url>
cd character-forge
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and paste a fal key into the app.

No `.env.local` is required to run it.

### Environment

| Variable | Where | Why |
|---|---|---|
| `FAL_E2E_KEY` | Local only, optional | Runs the e2e specs that upload, analyse, and forge. They spend real money, and skip themselves without it. |

The user's fal key is **not** an environment variable. It lives in the browser.

## AI Models

Image editing, via fal.ai:

| Model | Endpoint | Best For |
|-------|----------|----------|
| **FLUX 2 Pro Edit** | `fal-ai/flux-2-pro/edit` | Default — highest quality |
| **FLUX 2 Dev Edit** | `fal-ai/flux-2/edit` | Fast iteration, lower cost |
| **FLUX 2 Flex Edit** | `fal-ai/flux-2-flex/edit` | Best structural adherence |

Image analysis uses `fal-ai/any-llm/vision`, on the same key, at full resolution.

This briefly ran on `claude-haiku-4-5` with structured outputs and 512px inputs. It was reverted: the named model misidentified real equipment and, more seriously, misplaced the grip quadrant — which silently mirrors the weapon, producing a backwards result in a picture someone paid for. The router's output shape is not guaranteed, which is why `parseVLMResponse` and the keyword fallback exist; that is a worse-looking failure but a visible and recoverable one.

## Architecture

Static files. There is no server-side code at all — no API routes, no environment variables, nothing that holds a credential.

```
src/
├── app/
│   ├── layout.tsx
│   └── page.tsx                        # Composition root
├── components/                         # Presentational
│   ├── ApiKeyPanel.tsx                 # fal key entry and storage choice
│   ├── EquipmentAnalysis.tsx           # What the model found, and corrections
│   ├── Gallery.tsx                     # Grid, rendered from local thumbnails
│   ├── ImageUploader.tsx               # Direct-to-fal upload
│   └── …                               # ForgeButton, ErrorBanner, etc.
├── hooks/
│   ├── useCharacterUpload.ts           # Character image + framing
│   ├── useEquipmentAnalysis.ts         # Equipment image + identification
│   ├── useFalKey.ts                    # Key, storage, and the fal client
│   └── useGallery.ts                   # Saved generations and export
└── lib/                                # Pure functions and I/O boundaries
    ├── analysis.ts                     # Equipment + framing, via fal's vision router
    ├── api-key.ts                      # fal key storage and validation
    ├── canvas-ops.ts                   # Flip, crop, flatten, resize, thumbnail
    ├── equipment.ts                    # 23 pose templates and grip vocabulary
    ├── errors.ts                       # Digs the real cause out of SDK errors
    ├── eval-matrix.ts                  # Fixture grid for the /eval harness
    ├── fal-browser.ts                  # Per-key fal client
    ├── forge.ts                        # The generation pipeline
    ├── gallery-export.ts               # ZIP + manifest
    ├── gallery-store.ts                # IndexedDB
    ├── generate-utils.ts               # calculateFlips
    ├── models.ts                       # Model endpoints
    ├── pricing.ts                      # Verified per-model rates
    ├── vlm.ts                          # Tolerant JSON parsing for the router
    └── weapon-class.ts                 # Shape and grip — what drives placements
scripts/
├── asset-manifest.mjs                  # The prompt behind every generated image
└── generate-assets.mjs                 # Renders pose refs and eval fixtures
public/
├── eval/                               # Fixtures for the generation harness
└── poses/                              # Pose reference images
```

### Measuring generation quality

`/eval` (development only) runs a fixture grid — weapon class × placement ×
character framing, around 70 generations — through the real pipeline on your
own key, and exports the images plus every resolved prompt as a zip. Run it
before and after a change to a prompt or a pose asset and compare.

It exists because judging by eye on whatever weapon happens to be open
conflates "this prompt is better" with "this roll was luckier", and the paths
that break are the ones nobody reaches for when spot-checking. The run that
motivated the current pose set found three UI buttons that were duplicates of
three others, a left-handed forge that produced two swords, and a crossbow
rendered as a rifle with no limbs — none of which a casual look had surfaced.

### Generation Pipeline

All client-side, on the user's key:

1. **Character upload** — Goes straight to fal storage. Framing detected, proportions measured.
2. **Equipment upload** — Flattened onto white and identified: item type, category, grip quadrant, and the weapon's shape and grip.
3. **Template selection** — `resolveTemplates()` filters the 23 templates by category and by weapon class, and picks the pose reference matching the weapon's shape.
4. **Forge** — `lib/forge.ts`:
   - Mirrors the character if the template is a left-hand pose
   - Flips the equipment image to align the grip with the target quadrant
   - Crops the pose reference to the character's framing
   - Sends 1–3 images to FLUX 2 Edit with the assembled prompt
   - Mirrors the result back if the character was mirrored

The prompt assigns an explicit role to each attached image before saying
anything else — image 1 is the only source of the character *and the
background*, image 2 is the only source of the item, image 3 contributes limb
positions and nothing else. Each clause there is pinned to a measured failure:
results coming back on flat white having copied the mannequin's backdrop, a
mirrored forge producing two bows, and a crossbow losing its prod because the
model substituted the silhouette it expected.

If any step before generation fails, the forge stops with an error rather than producing a picture that is wrong in a way you can't see. You are not charged for a run that refuses.

### Storage and retention

| What | Where | Retention |
|---|---|---|
| Results | fal (your account) | Never expire |
| Working copies (flipped equipment, cropped pose refs) | fal (your account) | 1 hour |
| Thumbnails + full parameters | Your browser (IndexedDB) | Until you clear browser data |
| fal key | Your browser (session, or device if you opt in) | Until cleared |

Browser storage is not a backup — use **Export all** for anything you want to keep.

## Testing

```bash
npm run test:run     # unit tests
npm run test:live    # calls fal for real; skips without FAL_E2E_KEY
npm run test:e2e     # end-to-end; specs that spend money skip without FAL_E2E_KEY
```

`test:live` exists for the one thing mocks cannot cover: whether a prompt
gets the right answer out of the model. A unit test can prove that a reported
count of two becomes a "duplicate" warning; only a real call can show that the
model says two when there are two. The first self-check prompt said one.

## Deployment

### Vercel

1. Push to GitHub
2. Import at [vercel.com](https://vercel.com)
3. Deploy

Nothing to configure. There is no key to set and no spend of yours to cap — every request the app makes is billed to the user who made it.

### Other Platforms

Anywhere that serves static files. No native dependencies, no server runtime.

## License

MIT
