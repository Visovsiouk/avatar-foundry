/**
 * Image analysis, in the browser, on the user's own fal key.
 *
 * This went through `claude-haiku-4-5` with structured outputs for a while.
 * That was reverted: the named model misidentified real equipment (a horned
 * staff came back as a "glaive") and misplaced the grip quadrant, which is the
 * one answer that silently changes the output — `calculateFlips` mirrors the
 * weapon to match it, so a wrong quadrant means a backwards weapon in a
 * picture someone paid for.
 *
 * So this is back on `fal-ai/any-llm/vision`, and back on full-size images. It
 * also moved off our key entirely: generation was already BYOK, and there is
 * no reason for us to carry the analysis bill for a service the user is
 * already paying fal for. The server now has no routes at all.
 *
 * The cost of the router is that its output shape is not guaranteed, which is
 * why {@link parseVLMResponse} and the keyword fallback below exist. That is a
 * real cost — but a parse failure is visible and recoverable, and a confidently
 * wrong grip quadrant is neither.
 */

import type { StorageSettings } from "@fal-ai/client";
import { flattenOnWhite, hasTransparency } from "./canvas-ops";
import { parseVLMResponse } from "./vlm";
import type { ItemCategory } from "./types";
import {
  resolveWeaponClass,
  type ItemAxis,
  type WeaponClass,
} from "./weapon-class";

/** fal's vision router. Opaque — you do not control which model answers. */
export const VISION_ENDPOINT = "fal-ai/any-llm/vision";

/** The flattened copy is a working file, not something to keep. */
const INTERMEDIATE_LIFECYCLE = { expiresIn: "1h" } as const;

export const EQUIPMENT_CATEGORIES = [
  "held-weapon",
  "shield",
  "worn-head",
  "worn-body",
  "worn-hands",
  "worn-feet",
  "accessory",
] as const satisfies readonly ItemCategory[];

export const CHARACTER_FRAMINGS = [
  "full-body",
  "upper-body",
  "portrait",
  "close-up",
] as const;

export type CharacterFraming = (typeof CHARACTER_FRAMINGS)[number];

export const DEFAULT_GRIP_QUADRANT = "bottom-left";
/** The "leave the image alone" answer — safe when the model is unsure. */
export const DEFAULT_AXIS: ItemAxis = "diagonal";

export function normalizeAxis(value: unknown): ItemAxis {
  const axis = typeof value === "string" ? value.trim().toLowerCase() : "";
  return axis === "vertical" || axis === "horizontal" || axis === "diagonal"
    ? axis
    : DEFAULT_AXIS;
}
export const DEFAULT_CATEGORY = "held-weapon";
/** The forgiving middle — crops the pose reference least destructively if the
 * real framing turns out to be something else. */
export const DEFAULT_FRAMING: CharacterFraming = "upper-body";

export interface EquipmentAnalysis {
  itemType: string;
  category: string;
  description: string;
  gripQuadrant: string;
  /**
   * How the item is held, independent of what it is called.
   *
   * Always populated: when the model does not answer the classification
   * questions, {@link resolveWeaponClass} derives it from the name instead.
   * Placement selection reads this and never the name — see
   * `lib/weapon-class.ts` for why.
   */
  weapon: WeaponClass;
  /**
   * How the item is lying in the uploaded image.
   *
   * Separate from {@link WeaponClass} because it describes the photograph,
   * not the weapon — the same bow is a different `axis` depending on how it
   * was scanned. Defaults to `diagonal`, which means "leave it alone".
   */
  axis: ItemAxis;
}

export interface FramingAnalysis {
  framing: string;
}

/** The slice of the fal client this module needs, so tests can supply a fake. */
export interface AnalysisClient {
  subscribe(
    endpointId: string,
    options: Record<string, unknown>
  ): Promise<{ data: unknown }>;
  storage: {
    upload(
      file: Blob,
      options?: { lifecycle?: StorageSettings }
    ): Promise<string>;
  };
}

const EQUIPMENT_PROMPT = `You are analyzing a fantasy RPG equipment image.

Respond in EXACTLY this JSON format, nothing else:
{
  "itemType": "specific item type, e.g. longsword, battle axe, kite shield, plate helmet, staff, shortbow, longbow, war hammer",
  "category": "one of: held-weapon, shield, worn-head, worn-body, worn-hands, worn-feet, accessory",
  "description": "concise visual description of the item: materials, colors, features. Under 40 words.",
  "gripQuadrant": "for held weapons and shields: where in the image is the GRIP/HILT/HANDLE? One of: top-left, top-right, bottom-left, bottom-right, top-center, bottom-center. For worn items: null",
  "shape": "one of: blade, axe-or-hammer, polearm, bow, crossbow, shield, other",
  "grip": "one of: one-handed, versatile, two-handed",
  "isLarge": true or false,
  "axis": "one of: vertical, horizontal, diagonal"
}

Rules for axis — how the item is LYING IN THIS IMAGE, not how it would be
held:
- "vertical": its long dimension runs up and down the image
- "horizontal": its long dimension runs left to right
- "diagonal": it runs corner to corner, or it has no clear long dimension
- When it is close to a corner-to-corner angle, answer "diagonal"

Rules for shape, grip and isLarge — these decide how the character will hold
the item, so answer them from what you can SEE, not from the item's name:
- "shape": the physical form. "blade" = sword/dagger/knife of any size.
  "axe-or-hammer" = a heavy head on a haft. "polearm" = a long shaft, with or
  without a head (spears, halberds, quarterstaffs). "bow" = a bow drawn with a
  string. "crossbow" = a bow mounted on a stock. "other" = wands, rods,
  anything else.
- "grip": how many adult hands fit side by side on the handle? Judge it by
  comparing the handle's LENGTH to its own THICKNESS — a hand is about as wide
  as a handle is thick. Room for one hand only = "one-handed" (daggers,
  hatchets, wands). Room for roughly two = "versatile" (longswords, battle
  axes, war hammers). A grip clearly longer than two hands, or any weapon on a
  long shaft = "two-handed" (greatswords, polearms). Bows and crossbows are
  always "two-handed".
- "isLarge": estimate the item's REAL-WORLD length, using the thickness of its
  handle as one hand-width (about 9 cm) for scale. Under about 12 hand-widths
  is not large: daggers, one-handed swords, hatchets, shortbows. Over about 15
  is large: greatswords, polearms, longbows, mauls.
  IMPORTANT: this is about the object's real size, NOT how much of the picture
  it fills. Assume every item was photographed to fill the frame, so framing
  tells you nothing about scale. A dagger photographed close up is still small.

Rules for gripQuadrant:
- Mentally divide the image into 4 quadrants. Which quadrant contains the grip/hilt/handle end?
- For swords: the hilt (opposite end from the blade tip) — where would you grab it?
- For axes/hammers: the bottom of the shaft/handle (opposite from the head)
- For staffs/wands: the thicker/plainer base end
- For bows: the center grip where the hand holds it
- For shields: the center (use whichever quadrant the center falls in)
- For worn items (armor, helmets, etc.): use null
- If the grip lies ON or very near the vertical centre line of the image — which is what happens when the item stands straight up or straight down, like an upright staff, spear, or vertically pointed sword — answer "bottom-center" or "top-center". Do NOT guess left or right in that case.
- Only answer left or right when the grip is clearly off to one side. Diagonal items will have the grip clearly in one quadrant.
- IGNORE text, labels, card borders, watermarks — only analyze the item itself

Rules for bow identification:
- If the bow is taller than the character would be (very long, reaches from head to toe or beyond), it is a "longbow"
- If the bow is compact and shorter (roughly arm-length or less), it is a "shortbow"
- Never output just "bow" — always specify "shortbow" or "longbow"`;

const FRAMING_PROMPT = `You are analyzing a character image to determine how much of the body is visible.

Respond in EXACTLY this JSON format, nothing else:
{
  "framing": "one of: full-body, upper-body, portrait, close-up"
}

Rules:
- "full-body": feet or ankles are visible, you can see most of the legs
- "upper-body": visible from roughly the head to the waist or hips. Legs may be partially visible but feet are cut off
- "portrait": visible from roughly the head to the chest or shoulders
- "close-up": only the face or head is visible

Pick the ONE option that best describes what is visible in the image.`;

/**
 * Keyword matching for when the router answers in prose instead of JSON.
 *
 * Order matters: the specific terms come before the general ones so that
 * "longsword" is not swallowed by "sword". Kept as-is from the original — the
 * list is tuned and the ordering is load-bearing.
 */
const TYPE_KEYWORDS: [string, string][] = [
  ["longsword", "held-weapon"], ["shortsword", "held-weapon"],
  ["greatsword", "held-weapon"], ["broadsword", "held-weapon"],
  ["sword", "held-weapon"], ["dagger", "held-weapon"],
  ["rapier", "held-weapon"], ["scimitar", "held-weapon"],
  ["katana", "held-weapon"], ["battle axe", "held-weapon"],
  ["war axe", "held-weapon"], ["axe", "held-weapon"],
  ["halberd", "held-weapon"], ["spear", "held-weapon"],
  ["mace", "held-weapon"], ["war hammer", "held-weapon"],
  ["hammer", "held-weapon"], ["flail", "held-weapon"],
  ["staff", "held-weapon"], ["wand", "held-weapon"],
  ["longbow", "held-weapon"], ["shortbow", "held-weapon"],
  ["crossbow", "held-weapon"], ["bow", "held-weapon"],
  ["shield", "shield"], ["buckler", "shield"],
  ["helmet", "worn-head"], ["helm", "worn-head"],
  ["crown", "worn-head"], ["circlet", "worn-head"],
  ["plate armor", "worn-body"], ["armor", "worn-body"],
  ["breastplate", "worn-body"], ["cloak", "worn-body"],
  ["robe", "worn-body"], ["gauntlets", "worn-hands"],
  ["boots", "worn-feet"], ["greaves", "worn-feet"],
  ["ring", "accessory"], ["amulet", "accessory"],
];

/**
 * Collapses a centred grip onto the side that will not be flipped.
 *
 * A vertically oriented item — an upright staff, a spear, a sword pointing
 * straight up — has its grip ON the vertical centre line, so "which quadrant"
 * has no true answer. Asked anyway, the router picks one arbitrarily: six
 * identical calls on the same vertical staff returned `bottom-right` five
 * times and `bottom-left` once. `calculateFlips` then compares that coin flip
 * against the template's target and mirrors the artwork when they disagree,
 * so the same image forges correctly or backwards depending on the toss.
 *
 * The prompt now lets the model say `bottom-center`/`top-center` instead of
 * guessing, and this maps that onto the left-hand quadrant.
 *
 * Why left: every grip target in `equipment.ts` is a left quadrant
 * (`bottom-left` or `top-left`) — there is no right-side target. So reporting
 * the left side makes `calculateFlips` return no horizontal flip, which is the
 * right outcome for an item whose grip has no side. That invariant is load
 * bearing and is asserted by a test, so adding a right-handed template fails
 * loudly here rather than quietly reintroducing the coin flip.
 */
export function normalizeGripQuadrant(quadrant: string): string {
  const q = quadrant.trim().toLowerCase();
  // Accept both spellings; the model is told "center" but is not reliable
  // about it, and either reading means the same thing.
  if (/^top-(center|centre)$/.test(q)) return "top-left";
  if (/^bottom-(center|centre)$/.test(q)) return "bottom-left";
  return q;
}

export function matchItemKeywords(
  output: string
): { itemType: string; category: string } | null {
  const lower = output.toLowerCase();
  for (const [itemType, category] of TYPE_KEYWORDS) {
    if (lower.includes(itemType)) return { itemType, category };
  }
  return null;
}

/** Pulls the text answer out of the router's response envelope. */
function outputOf(data: unknown): string {
  const payload = (data ?? {}) as Record<string, unknown>;
  return typeof payload.output === "string" ? payload.output : "";
}

async function ask(
  client: AnalysisClient,
  label: string,
  prompt: string,
  imageUrl: string
): Promise<string> {
  const result = await client.subscribe(VISION_ENDPOINT, {
    input: { prompt, image_url: imageUrl },
    logs: true,
  });
  const output = outputOf(result.data);
  // The server used to log this. Dropping it when the route moved into the
  // browser meant a wrong answer on screen was unattributable — no way to tell
  // the model's answer from our handling of it. It belongs wherever the call
  // happens, which is now here.
  console.log(`[${label}] Raw:`, output);
  return output;
}

/**
 * Transparent regions read as black to a vision model, which made it describe
 * dark backgrounds that were not there.
 *
 * Only PNG and WebP can carry an alpha channel, so a JPEG is passed straight
 * through without even being decoded. Anything that could be transparent gets
 * the real alpha probe, which is what the server did with sharp.
 */
async function flattenedUrl(
  client: AnalysisClient,
  file: Blob,
  imageUrl: string
): Promise<string> {
  if (!/png|webp/i.test(file.type)) return imageUrl;

  try {
    // Same short-circuit the server had: an opaque image has nothing to
    // flatten, and re-encoding it would cost an upload for no visual change.
    if (!(await hasTransparency(file))) return imageUrl;

    const flattened = await flattenOnWhite(file);
    return await client.storage.upload(flattened, {
      lifecycle: INTERMEDIATE_LIFECYCLE,
    });
  } catch (err) {
    // Not worth failing the analysis over — a dark background makes the
    // description slightly worse, not wrong.
    console.error("[Describe] Could not flatten transparency:", err);
    return imageUrl;
  }
}

/**
 * Identify an uploaded weapon or armour piece and locate its grip.
 *
 * Takes both the file and its fal URL: the file so transparency can be
 * flattened locally, the URL so the common case costs no extra upload.
 */
export async function describeEquipment(
  client: AnalysisClient,
  file: Blob,
  imageUrl: string
): Promise<EquipmentAnalysis> {
  const url = await flattenedUrl(client, file, imageUrl);
  const output = await ask(client, "Describe", EQUIPMENT_PROMPT, url);

  const parsed = parseVLMResponse<{
    itemType?: string;
    category?: string;
    description?: string;
    gripQuadrant?: string;
    shape?: unknown;
    grip?: unknown;
    isLarge?: unknown;
    axis?: unknown;
  }>(output);

  if (parsed) {
    const itemType = parsed.itemType || "";
    return {
      itemType,
      category: parsed.category || DEFAULT_CATEGORY,
      description: parsed.description || "",
      gripQuadrant: parsed.gripQuadrant
        ? normalizeGripQuadrant(parsed.gripQuadrant)
        : DEFAULT_GRIP_QUADRANT,
      weapon: resolveWeaponClass(itemType, parsed),
      axis: normalizeAxis(parsed.axis),
    };
  }

  // Prose instead of JSON — salvage what we can rather than losing the call.
  const matched = matchItemKeywords(output);
  const itemType = matched?.itemType ?? "";
  return {
    itemType,
    category: matched?.category ?? DEFAULT_CATEGORY,
    description: output.trim(),
    gripQuadrant: DEFAULT_GRIP_QUADRANT,
    // Nothing structured to read, so this is the name-based guess — which is
    // exactly what the whole pipeline used to run on.
    weapon: resolveWeaponClass(itemType),
    axis: DEFAULT_AXIS,
  };
}

/** Decide how much of the character's body is visible, which sets how far the
 * pose reference gets cropped. */
export async function analyzeCharacterFraming(
  client: AnalysisClient,
  imageUrl: string
): Promise<FramingAnalysis> {
  const output = await ask(client, "Analyze Character", FRAMING_PROMPT, imageUrl);

  const parsed = parseVLMResponse<{ framing?: string }>(output);
  if (parsed?.framing) return { framing: parsed.framing };

  const lower = output.toLowerCase();
  if (lower.includes("full-body") || lower.includes("full body")) {
    return { framing: "full-body" };
  }
  if (lower.includes("close-up") || lower.includes("close up")) {
    return { framing: "close-up" };
  }
  if (lower.includes("portrait")) return { framing: "portrait" };
  return { framing: DEFAULT_FRAMING };
}
