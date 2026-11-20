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
- **19 pose templates** — Held weapons (one-hand, two-hand, at hip, on back, ceremonial), bows (draw left/right), longbows, shields (left/right arm), worn armor (head, body, hands, feet), and accessories
- **12 pose reference images** — Guide the model on hand and arm placement, cropped dynamically based on character framing
- **Mirror mode** — Mirrors the character for left-hand poses, then flips the result back; diffusion models handle right-handed poses far better
- **Great weapon detection** — Distinguishes greatswords, halberds, longbows, etc. for appropriate pose filtering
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
    ├── equipment.ts                    # 19 pose templates and grip vocabulary
    ├── fal-browser.ts                  # Per-key fal client
    ├── forge.ts                        # The generation pipeline
    ├── gallery-export.ts               # ZIP + manifest
    ├── gallery-store.ts                # IndexedDB
    ├── generate-utils.ts               # calculateFlips
    ├── models.ts                       # Model endpoints
    ├── pricing.ts                      # Verified per-model rates
    └── vlm.ts                          # Tolerant JSON parsing for the router
public/
└── poses/                              # 12 pose reference images
```

### Generation Pipeline

All client-side, on the user's key:

1. **Character upload** — Goes straight to fal storage. Framing detected, proportions measured.
2. **Equipment upload** — Flattened onto white, downscaled, and identified; grip quadrant recorded.
3. **Template selection** — Filters the 19 templates by category and weapon size.
4. **Forge** — `lib/forge.ts`:
   - Mirrors the character if the template is a left-hand pose
   - Flips the equipment image to align the grip with the target quadrant
   - Crops the pose reference to the character's framing
   - Sends 1–3 images to FLUX 2 Edit with the assembled prompt
   - Mirrors the result back if the character was mirrored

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
npm run test:e2e     # end-to-end; specs that spend money skip without FAL_E2E_KEY
```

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
