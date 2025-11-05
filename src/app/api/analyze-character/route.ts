import { NextRequest, NextResponse } from "next/server";
import { fal } from "@/lib/fal";
import { parseVLMResponse } from "@/lib/vlm";

const ANALYSIS_PROMPT = `You are analyzing a character image to determine how much of the body is visible.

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

export async function POST(request: NextRequest) {
  try {
    const { imageUrl } = await request.json();

    if (!imageUrl) {
      return NextResponse.json(
        { error: "Image URL is required" },
        { status: 400 }
      );
    }

    console.log("[Analyze Character] Detecting framing...");

    const result = await fal.subscribe("fal-ai/any-llm/vision", {
      input: {
        prompt: ANALYSIS_PROMPT,
        image_url: imageUrl,
      },
      logs: true,
    });

    const data = result.data as Record<string, unknown>;
    const output = (data.output || "") as string;
    console.log("[Analyze Character] Raw:", output);

    let framing = "upper-body"; // safe default

    const parsed = parseVLMResponse<{ framing?: string }>(output);
    if (parsed) {
      framing = parsed.framing || "upper-body";
    } else {
      // Fallback: look for keywords
      const lower = output.toLowerCase();
      if (lower.includes("full-body") || lower.includes("full body")) framing = "full-body";
      else if (lower.includes("close-up") || lower.includes("close up")) framing = "close-up";
      else if (lower.includes("portrait")) framing = "portrait";
      else framing = "upper-body";
    }

    console.log(`[Analyze Character] Framing: "${framing}"`);

    return NextResponse.json({ framing });
  } catch (error: unknown) {
    console.error("[Analyze Character] Error:", error);
    const message = error instanceof Error ? error.message : "Analysis failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
