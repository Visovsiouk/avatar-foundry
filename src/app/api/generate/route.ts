import { NextRequest, NextResponse } from "next/server";
import { fal } from "@/lib/fal";
import { ASPECT_RATIO_SIZES, AspectRatio } from "@/lib/types";
import { calculateFlips } from "@/lib/generate-utils";

const MODELS = {
  "flux2-pro-edit": "fal-ai/flux-2-pro/edit",
  "flux2-dev-edit": "fal-ai/flux-2/edit",
  "flux2-flex-edit": "fal-ai/flux-2-flex/edit",
} as const;

type ModelKey = keyof typeof MODELS;

async function applyFlips(imageUrl: string, flipH: boolean, flipV: boolean): Promise<string> {
  if (!flipH && !flipV) return imageUrl;

  try {
    const response = await fetch(imageUrl);
    const buffer = Buffer.from(await response.arrayBuffer());

    const sharp = (await import("sharp")).default;
    let img = sharp(buffer);
    if (flipH) img = img.flop();
    if (flipV) img = img.flip();

    const flippedBuffer = await img.png().toBuffer();
    const flippedFile = new File([new Uint8Array(flippedBuffer)], "oriented.png", { type: "image/png" });
    const uploadedUrl = await fal.storage.upload(flippedFile);

    console.log(`[Generate] Oriented image uploaded: ${uploadedUrl}`);
    return uploadedUrl;
  } catch (err) {
    console.error("[Generate] Flip failed, using original:", err);
    return imageUrl;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      characterImageUrl,
      equipmentImageUrl,
      prompt,
      model = "flux2-pro-edit",
      equipmentDescription = "",
      category = "held-weapon",
      gripQuadrant = "bottom-left",
      gripTarget = "bottom-left",
      aspectRatio = "1:1",
      mirrorCharacter = false,
      poseRef = "",
      characterFraming = "upper-body",
    } = body;

    if (!characterImageUrl) {
      return NextResponse.json({ error: "Character image is required" }, { status: 400 });
    }
    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const imageSize = ASPECT_RATIO_SIZES[aspectRatio as AspectRatio] || ASPECT_RATIO_SIZES["1:1"];

    const modelKey: ModelKey = (model as ModelKey) in MODELS ? (model as ModelKey) : "flux2-pro-edit";
    const modelId = MODELS[modelKey];

    // ── Mirror character if requested (for left-hand holding) ──
    let finalCharacterUrl = characterImageUrl;
    if (mirrorCharacter) {
      console.log("[Generate] Mirroring character image for left-hand mode");
      finalCharacterUrl = await applyFlips(characterImageUrl, true, false);
    }

    // ── Auto-orient equipment image ──
    let finalEquipmentUrl = equipmentImageUrl;
    if (equipmentImageUrl) {
      const { flipH, flipV, reason } = calculateFlips(category, gripQuadrant, gripTarget);
      console.log(`[Generate] Orientation: ${reason}`);
      finalEquipmentUrl = await applyFlips(equipmentImageUrl, flipH, flipV);
    }

    const equipDesc = equipmentDescription
      ? ` The equipment/item looks like: ${equipmentDescription}.`
      : "";

    const imageUrls: string[] = [finalCharacterUrl];
    let fullPrompt: string;

    if (finalEquipmentUrl) {
      imageUrls.push(finalEquipmentUrl);

      // Add pose reference as image 3 if available
      let poseInstruction = "";
      if (poseRef) {
        try {
          const fs = await import("fs");
          const path = await import("path");
          const sharp = (await import("sharp")).default;
          const posePath = path.join(process.cwd(), "public", "poses", poseRef);
          if (fs.existsSync(posePath)) {
            let poseBuffer: Buffer | Uint8Array = fs.readFileSync(posePath);

            // Crop pose image to match character framing
            const metadata = await sharp(Buffer.from(poseBuffer)).metadata();
            const imgW = metadata.width || 1024;
            const imgH = metadata.height || 1024;

            // Determine crop region based on character framing
            // Crop from the top — show only the portion that matches the character's visible area
            let cropRatio = 1.0; // full image
            if (characterFraming === "upper-body") {
              cropRatio = 0.55; // top 55% — head to waist
            } else if (characterFraming === "portrait") {
              cropRatio = 0.35; // top 35% — head to chest
            } else if (characterFraming === "close-up") {
              cropRatio = 0.2; // top 20% — face only
            }
            // full-body → no crop (1.0)

            if (cropRatio < 1.0) {
              const cropH = Math.round(imgH * cropRatio);
              poseBuffer = await sharp(Buffer.from(poseBuffer))
                .extract({ left: 0, top: 0, width: imgW, height: cropH })
                .toBuffer();
              console.log(`[Generate] Pose cropped for ${characterFraming}: ${imgW}x${imgH} → ${imgW}x${cropH}`);
            }

            const poseFile = new File([new Uint8Array(poseBuffer)], poseRef, { type: "image/png" });
            const poseUrl = await fal.storage.upload(poseFile);
            imageUrls.push(poseUrl);
            poseInstruction = " CRITICAL: Image 3 is ONLY a pose/position reference. The output MUST match the art style, colors, lighting, and background of image 1 EXACTLY. Completely ignore the style, colors, background, and appearance of the figure in image 3.";
            console.log(`[Generate] Pose reference added: ${poseRef} → ${poseUrl} (framing: ${characterFraming})`);
          } else {
            console.log(`[Generate] Pose reference not found: ${posePath} — skipping`);
          }
        } catch (err) {
          console.error("[Generate] Failed to load pose reference:", err);
        }
      }

      fullPrompt = `Take the character from image 1 and equip them with the exact item shown in image 2.${equipDesc} ${prompt}.${poseInstruction} The item must match the reference in image 2 exactly — same design, shape, colors, materials, and details. Preserve the art style, proportions, face, and composition of image 1. The item should look naturally integrated as if part of the original artwork. IMPORTANT: Position the weapon so it does not cover or obscure the character's face — the face must remain fully visible.`;
    } else {
      fullPrompt = `${prompt}.${equipDesc} Preserve the art style, proportions, face, and overall composition.`;
    }

    console.log(`[Generate] Model: ${modelId}`);
    console.log(`[Generate] Prompt: ${fullPrompt.slice(0, 200)}...`);

    const result = await fal.subscribe(modelId, {
      input: { prompt: fullPrompt, image_urls: imageUrls, output_format: "png", image_size: imageSize },
      logs: true,
      onQueueUpdate: (u) => {
        if (u.status === "IN_PROGRESS") console.log("[Generate]", u.logs?.map((l) => l.message).join(", "));
      },
    });

    const data = result.data as Record<string, unknown>;
    let imageUrl = "";
    if (data.images && Array.isArray(data.images) && data.images.length > 0) {
      imageUrl = (data.images[0] as Record<string, string>).url;
    } else if (data.image && typeof data.image === "object") {
      imageUrl = (data.image as Record<string, string>).url;
    }

    if (!imageUrl) {
      console.error("[Generate] Bad response:", JSON.stringify(data).slice(0, 500));
      return NextResponse.json({ error: "No image generated." }, { status: 500 });
    }

    // ── Mirror result back if character was mirrored ──
    if (mirrorCharacter) {
      console.log("[Generate] Mirroring result back for left-hand mode");
      imageUrl = await applyFlips(imageUrl, true, false);
    }

    return NextResponse.json({ imageUrl, requestId: result.requestId, model: modelId });
  } catch (error: unknown) {
    console.error("[Generate] Error:", error);
    const message = error instanceof Error ? error.message : "Generation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
