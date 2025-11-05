import { NextRequest, NextResponse } from "next/server";
import { fal } from "@/lib/fal";
import { parseVLMResponse } from "@/lib/vlm";

async function flattenTransparency(imageUrl: string): Promise<string> {
  const sharp = (await import("sharp")).default;
  const res = await fetch(imageUrl);
  const buf = Buffer.from(await res.arrayBuffer());
  const { hasAlpha } = await sharp(buf).metadata();
  if (!hasAlpha) return imageUrl;

  console.log("[Describe] Flattening transparent image onto white background");
  const flattened = await sharp(buf)
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .png()
    .toBuffer();

  const file = new File([new Uint8Array(flattened)], "flattened.png", { type: "image/png" });
  const uploaded = await fal.storage.upload(file);
  return uploaded;
}

const ANALYSIS_PROMPT = `You are analyzing a fantasy RPG equipment image.

Respond in EXACTLY this JSON format, nothing else:
{
  "itemType": "specific item type, e.g. longsword, battle axe, kite shield, plate helmet, staff, shortbow, longbow, war hammer",
  "category": "one of: held-weapon, shield, worn-head, worn-body, worn-hands, worn-feet, accessory",
  "description": "concise visual description of the item: materials, colors, features. Under 40 words.",
  "gripQuadrant": "for held weapons and shields: which QUADRANT of the image contains the GRIP/HILT/HANDLE? One of: top-left, top-right, bottom-left, bottom-right. For worn items: null"
}

Rules for gripQuadrant:
- Mentally divide the image into 4 quadrants. Which quadrant contains the grip/hilt/handle end?
- For swords: the hilt (opposite end from the blade tip) — where would you grab it?
- For axes/hammers: the bottom of the shaft/handle (opposite from the head)
- For staffs/wands: the thicker/plainer base end
- For bows: the center grip where the hand holds it
- For shields: the center (use whichever quadrant the center falls in)
- For worn items (armor, helmets, etc.): use null
- IMPORTANT: Pick the quadrant, not a cardinal direction. Diagonal items will have the grip clearly in one quadrant.
- IGNORE text, labels, card borders, watermarks — only analyze the item itself

Rules for bow identification:
- If the bow is taller than the character would be (very long, reaches from head to toe or beyond), it is a "longbow"
- If the bow is compact and shorter (roughly arm-length or less), it is a "shortbow"
- Never output just "bow" — always specify "shortbow" or "longbow"`;

export async function POST(request: NextRequest) {
  try {
    const { imageUrl } = await request.json();

    if (!imageUrl) {
      return NextResponse.json(
        { error: "Image URL is required" },
        { status: 400 }
      );
    }

    console.log("[Describe] Analyzing equipment...");

    const processedUrl = await flattenTransparency(imageUrl);

    const result = await fal.subscribe("fal-ai/any-llm/vision", {
      input: {
        prompt: ANALYSIS_PROMPT,
        image_url: processedUrl,
      },
      logs: true,
    });

    const data = result.data as Record<string, unknown>;
    const output = (data.output || "") as string;
    console.log("[Describe] Raw:", output);

    let itemType = "";
    let category = "held-weapon";
    let description = "";
    let gripQuadrant = "bottom-left";

    const parsed = parseVLMResponse<{
      itemType?: string;
      category?: string;
      description?: string;
      gripQuadrant?: string;
    }>(output);

    if (parsed) {
      itemType = parsed.itemType || "";
      category = parsed.category || "held-weapon";
      description = parsed.description || "";
      gripQuadrant = parsed.gripQuadrant || "bottom-left";
    } else {
      description = output.trim();
      // Fallback item type detection
      const typeMap: [string, string][] = [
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
      const lower = output.toLowerCase();
      for (const [t, c] of typeMap) {
        if (lower.includes(t)) {
          itemType = t;
          category = c;
          break;
        }
      }
    }

    console.log(`[Describe] Type: "${itemType}", Category: "${category}", Grip: "${gripQuadrant}"`);

    return NextResponse.json({
      itemType,
      category,
      description,
      gripQuadrant,
    });
  } catch (error: unknown) {
    console.error("[Describe] Error:", error);
    const message = error instanceof Error ? error.message : "Analysis failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
