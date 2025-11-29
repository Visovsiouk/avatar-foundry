# Character Forge

**AI-powered character equipment integration tool** — Upload a character image and a weapon/armor/equipment image, and let AI seamlessly forge them together with intelligent pose and grip alignment.

Built with **Next.js**, **fal.ai**, and **FLUX 2 Edit** models.

---

## How It Works

1. **Upload a character** — Your base character artwork (any art style)
2. **Upload equipment** (optional) — The weapon, armor, or item you want to add
3. **AI analyzes both images** — Detects item type, grip position, and character framing automatically
4. **Pick a pose template** — Choose how the character holds/wears the item (right hand, left hand, two-handed, on back, etc.)
5. **Forge!** — FLUX 2 Edit combines the images with automatic grip alignment, pose references, and style preservation

## Features

- **VLM-powered equipment analysis** — Automatically identifies item type, category, grip position, and generates a description using vision-language models
- **Character framing detection** — Detects full-body, upper-body, portrait, or close-up framing to intelligently crop pose references
- **Smart grip alignment** — Computes and applies horizontal/vertical flips to orient the weapon grip correctly for each pose
- **17 pose templates** — Pre-built templates for held weapons (one-hand, two-hand, at hip, on back, ceremonial), bows (draw left/right), shields (left/right arm), worn armor (head, body, hands, feet), and accessories
- **Pose reference images** — 13 reference PNGs guide the AI on hand/arm placement, cropped dynamically based on character framing
- **Mirror mode** — Automatically mirrors the character for left-hand poses, then flips the result back
- **Aspect ratio selection** — 6 output sizes with AI-suggested ratios based on weapon type and character dimensions
- **Great weapon detection** — Distinguishes greatswords, halberds, longbows, etc. from regular weapons for appropriate pose filtering
- **Image upload** — Drag & drop or click to upload, with instant preview
- **Model selection** — Choose between Dev (fast), Pro (recommended), or Flex (best structure adherence)
- **Gallery** — All your past generations in one place
- **Re-forge** — Use a generated result as a new character for iterative editing
- **Download** — Save results directly from the app

## Getting Started

### Prerequisites

- Node.js 18+
- A [fal.ai](https://fal.ai) account and API key

### Setup

```bash
# Clone the repo
git clone <your-repo-url>
cd character-forge

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env.local
# Edit .env.local and add your FAL_KEY
```

### Get your fal.ai API key

1. Go to [fal.ai/dashboard/keys](https://fal.ai/dashboard/keys)
2. Create a new key
3. Copy it into your `.env.local` as `FAL_KEY=key_id:key_secret`

### Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## AI Models

The app uses **FLUX 2 Edit** models via fal.ai:

| Model | Endpoint | Best For |
|-------|----------|----------|
| **FLUX 2 Pro Edit** | `fal-ai/flux-2-pro/edit` | Recommended — highest quality edits |
| **FLUX 2 Dev Edit** | `fal-ai/flux-2/edit` | Fast iteration, lower cost |
| **FLUX 2 Flex Edit** | `fal-ai/flux-2-flex/edit` | Best structural adherence |

VLM analysis uses `fal-ai/any-llm/vision` for equipment description and character framing detection.

## Architecture

```
src/
├── app/
│   ├── api/
│   │   ├── analyze-character/route.ts  # VLM character framing detection
│   │   ├── describe/route.ts           # VLM equipment analysis
│   │   ├── generate/route.ts           # Image generation (grip alignment, mirroring, pose refs)
│   │   └── upload/route.ts             # Image upload to fal storage
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                        # Main app page
├── components/
│   ├── AspectRatioSelector.tsx          # Output size picker with AI suggestions
│   ├── Gallery.tsx                      # Past generations grid
│   ├── ImageUploader.tsx                # Drag & drop image upload
│   ├── ModelSelector.tsx                # AI model picker
│   ├── PromptInput.tsx                  # Template system (17 pose templates)
│   └── ResultModal.tsx                  # Full-screen result viewer
└── lib/
    ├── fal.ts                           # fal.ai client configuration
    ├── types.ts                         # TypeScript types, model config, aspect ratios
    └── vlm.ts                           # VLM response parser utility
public/
└── poses/                               # 13 pose reference PNGs
    ├── hip.png
    ├── two-hands.png
    ├── bow/                             # Bow draw poses
    ├── great/                           # Great weapon poses
    └── shield/                          # Shield arm poses
```

### Generation Pipeline

1. **Character upload** — Detects framing (full-body/upper-body/portrait/close-up) and measures aspect ratio
2. **Equipment upload** — Flattens transparency, analyzes with VLM to extract item type, category, grip quadrant, and description
3. **Template selection** — Filters 17 templates by category/weapon size, auto-selects the first match
4. **Generation** — The `/api/generate` endpoint:
   - Mirrors character if using a left-hand template
   - Flips equipment image to align grip with target quadrant
   - Crops pose reference based on character framing
   - Sends 1-3 images to FLUX 2 Edit with a constructed prompt
   - Mirrors the result back if character was mirrored

## Deployment

### Vercel (Recommended)

1. Push to GitHub
2. Import in [vercel.com](https://vercel.com)
3. Add `FAL_KEY` environment variable
4. Deploy

### Other Platforms

Works on any platform that supports Next.js. Just ensure `FAL_KEY` is set as an environment variable.

## License

MIT
