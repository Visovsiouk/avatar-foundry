import type { StorageSettings } from "@fal-ai/client";
import { ASPECT_RATIO_SIZES, AspectRatio } from "./types";
import { calculateFlips } from "./generate-utils";
import { resolveModelEndpoint } from "./models";
import { cropRatioForFraming, cropTop, flipImage } from "./canvas-ops";

/**
 * Client-side generation pipeline. This replaces `/api/generate` — under BYOK
 * the browser talks to fal directly on the user's key, so the orchestration
 * that used to live in the route lives here.
 *
 * The grip/mirror/pose logic is carried over unchanged: `calculateFlips` is
 * pure and independently tested, and the mirror round-trip (mirror the
 * character for left-hand poses, flip the result back) is the same trick the
 * server performed.
 */

/** Working copies — flipped equipment, cropped pose refs. Nobody wants these
 * cluttering their fal storage, and they only need to outlive the request. */
const INTERMEDIATE_LIFECYCLE = { expiresIn: "1h" } as const;

/** A result we re-upload ourselves (the mirror-back path) is the user's
 * finished artwork, not scratch — it must not expire. */
const RESULT_LIFECYCLE = { expiresIn: "never" } as const;

export class ForgeError extends Error {
  /**
   * Set only when the model produced an image we then failed to correct.
   *
   * The generation is already paid for at that point, so the image must not
   * simply vanish — but it is also not what was asked for, and presenting it
   * as the result would be exactly the silent-bad-output this guards against.
   * The UI offers it as a recovery, labelled.
   */
  readonly recoveredImageUrl?: string;

  constructor(message: string, recoveredImageUrl?: string) {
    super(message);
    this.name = "ForgeError";
    this.recoveredImageUrl = recoveredImageUrl;
  }
}

/** The slice of the fal client this module needs, so tests can supply a fake. */
export interface ForgeClient {
  subscribe(
    endpointId: string,
    options: Record<string, unknown>
  ): Promise<{ data: unknown; requestId?: string }>;
  storage: {
    upload(
      file: Blob,
      options?: { lifecycle?: StorageSettings }
    ): Promise<string>;
  };
}

/** Canvas operations, injected so the orchestrator is testable without a DOM. */
export interface ImageOps {
  flip(blob: Blob, flips: { flipH: boolean; flipV: boolean }): Promise<Blob>;
  cropTop(blob: Blob, cropRatio: number): Promise<Blob>;
}

export const canvasImageOps: ImageOps = {
  flip: flipImage,
  cropTop,
};

/**
 * Default image fetcher.
 *
 * Both checks matter. An expired fal URL returns a 403 whose body is HTML, and
 * a misconfigured host can return 200 with an error page — either way, handing
 * those bytes to Canvas produces a confusing decode error instead of the real
 * problem. The content-type check is skipped when the header is absent rather
 * than assumed to be a failure.
 */
export async function fetchImageBlob(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not fetch image (HTTP ${response.status})`);
  }

  const contentType = response.headers?.get?.("content-type");
  if (contentType && !contentType.startsWith("image/")) {
    throw new Error(`Expected an image but received ${contentType}`);
  }

  return response.blob();
}

export interface ForgeInput {
  characterImageUrl: string;
  equipmentImageUrl?: string;
  prompt: string;
  model?: string;
  equipmentDescription?: string;
  category?: string;
  gripQuadrant?: string;
  gripTarget?: string;
  aspectRatio?: string;
  mirrorCharacter?: boolean;
  poseRef?: string;
  characterFraming?: string;
}

export interface ForgeDeps {
  client: ForgeClient;
  imageOps?: ImageOps;
  /** Fetches an image URL or a static `/poses/...` path into a Blob. */
  fetchImage(url: string): Promise<Blob>;
  /** Progress and orientation reasoning, for the UI. */
  onProgress?: (message: string) => void;
  /** Fires before polling starts. The only place a requestId is observable in
   * the browser — `result.requestId` is always empty because fal does not
   * expose the `x-fal-request-id` header to cross-origin reads. */
  onEnqueue?: (requestId: string) => void;
}

export interface ForgeOutcome {
  imageUrl: string;
  requestId: string;
  modelEndpoint: string;
  fullPrompt: string;
}

export function resolveImageSize(aspectRatio: string | undefined): {
  width: number;
  height: number;
} {
  return (
    ASPECT_RATIO_SIZES[aspectRatio as AspectRatio] || ASPECT_RATIO_SIZES["1:1"]
  );
}

const POSE_INSTRUCTION =
  " CRITICAL: Image 3 is ONLY a pose/position reference. The output MUST match the art style, colors, lighting, and background of image 1 EXACTLY. Completely ignore the style, colors, background, and appearance of the figure in image 3.";

/** Assembles the model prompt. Wording is carried over verbatim — it is tuned. */
export function buildPrompt({
  prompt,
  equipmentDescription = "",
  hasEquipment,
  hasPoseRef = false,
}: {
  prompt: string;
  equipmentDescription?: string;
  hasEquipment: boolean;
  hasPoseRef?: boolean;
}): string {
  const equipDesc = equipmentDescription
    ? ` The equipment/item looks like: ${equipmentDescription}.`
    : "";

  if (!hasEquipment) {
    return `${prompt}.${equipDesc} Preserve the art style, proportions, face, and overall composition.`;
  }

  const poseInstruction = hasPoseRef ? POSE_INSTRUCTION : "";
  return `Take the character from image 1 and equip them with the exact item shown in image 2.${equipDesc} ${prompt}.${poseInstruction} The item must match the reference in image 2 exactly — same design, shape, colors, materials, and details. Preserve the art style, proportions, face, and composition of image 1. The item should look naturally integrated as if part of the original artwork. IMPORTANT: Position the weapon so it does not cover or obscure the character's face — the face must remain fully visible.`;
}

/** Pulls the image URL out of the two response shapes fal returns. */
export function extractImageUrl(data: unknown): string {
  const payload = (data ?? {}) as Record<string, unknown>;

  if (Array.isArray(payload.images) && payload.images.length > 0) {
    return (payload.images[0] as Record<string, string>)?.url ?? "";
  }
  if (payload.image && typeof payload.image === "object") {
    return (payload.image as Record<string, string>).url ?? "";
  }
  return "";
}

async function fetchBlob(url: string, deps: ForgeDeps): Promise<Blob> {
  return deps.fetchImage(url);
}

function reason(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Fetch an image, mirror it, and upload the result on the user's key.
 *
 * The server used to swallow failures here and carry on with the original
 * URL, which produced a backwards weapon and no error. It does not do that any
 * more: every caller but one runs *before* the model is invoked, so failing is
 * free and the alternative is charging someone for a picture we already know
 * is wrong.
 */
async function applyFlips(
  imageUrl: string,
  flips: { flipH: boolean; flipV: boolean },
  lifecycle: StorageSettings,
  deps: ForgeDeps,
  subject: string
): Promise<string> {
  if (!flips.flipH && !flips.flipV) return imageUrl;

  const imageOps = deps.imageOps ?? canvasImageOps;
  try {
    const source = await fetchBlob(imageUrl, deps);
    const flipped = await imageOps.flip(source, flips);
    return await deps.client.storage.upload(flipped, { lifecycle });
  } catch (err) {
    throw new ForgeError(
      `Could not reorient the ${subject}, which would have put the grip on the wrong side. Nothing was generated and you have not been charged. (${reason(err)})`
    );
  }
}

/**
 * Load a pre-baked pose reference, crop it to the character's framing, and
 * upload it.
 *
 * Also no longer degrades. Continuing without the reference produces a
 * perfectly good image of a pose the user did not pick — which costs them a
 * forge and looks like the model ignoring them.
 */
async function preparePoseRef(
  poseRef: string,
  characterFraming: string,
  deps: ForgeDeps
): Promise<string> {
  const imageOps = deps.imageOps ?? canvasImageOps;
  try {
    const source = await fetchBlob(`/poses/${poseRef}`, deps);
    const cropRatio = cropRatioForFraming(characterFraming);
    const cropped = await imageOps.cropTop(source, cropRatio);
    const url = await deps.client.storage.upload(cropped, {
      lifecycle: INTERMEDIATE_LIFECYCLE,
    });
    deps.onProgress?.(
      `Pose reference ${poseRef} prepared for ${characterFraming} framing`
    );
    return url;
  } catch (err) {
    throw new ForgeError(
      `The pose reference for this placement could not be loaded, so the result would not have matched the pose you picked. Nothing was generated and you have not been charged. (${reason(err)})`
    );
  }
}

export async function forge(
  input: ForgeInput,
  deps: ForgeDeps
): Promise<ForgeOutcome> {
  if (!input.characterImageUrl) {
    throw new ForgeError("Character image is required");
  }
  if (!input.prompt) {
    throw new ForgeError("Prompt is required");
  }

  const {
    characterImageUrl,
    equipmentImageUrl,
    prompt,
    model,
    equipmentDescription = "",
    category = "held-weapon",
    gripQuadrant = "bottom-left",
    gripTarget = "bottom-left",
    aspectRatio = "1:1",
    mirrorCharacter = false,
    poseRef = "",
    characterFraming = "upper-body",
  } = input;

  const imageSize = resolveImageSize(aspectRatio);
  const modelEndpoint = resolveModelEndpoint(model);

  // ── Mirror character if requested (for left-hand holding) ──
  // Diffusion models handle right-handed poses far better, so left-hand forges
  // run mirrored and get flipped back at the end.
  let finalCharacterUrl = characterImageUrl;
  if (mirrorCharacter) {
    deps.onProgress?.("Mirroring character for left-hand mode");
    finalCharacterUrl = await applyFlips(
      characterImageUrl,
      { flipH: true, flipV: false },
      INTERMEDIATE_LIFECYCLE,
      deps,
      "character image"
    );
  }

  // ── Auto-orient equipment image ──
  let finalEquipmentUrl = equipmentImageUrl;
  if (equipmentImageUrl) {
    const { flipH, flipV, reason } = calculateFlips(
      category,
      gripQuadrant,
      gripTarget
    );
    deps.onProgress?.(reason);
    finalEquipmentUrl = await applyFlips(
      equipmentImageUrl,
      { flipH, flipV },
      INTERMEDIATE_LIFECYCLE,
      deps,
      "equipment image"
    );
  }

  const imageUrls: string[] = [finalCharacterUrl];
  let hasPoseRef = false;

  if (finalEquipmentUrl) {
    imageUrls.push(finalEquipmentUrl);

    // Pose reference goes in as image 3, with explicit "copy pose only" wording.
    if (poseRef) {
      imageUrls.push(await preparePoseRef(poseRef, characterFraming, deps));
      hasPoseRef = true;
    }
  }

  const fullPrompt = buildPrompt({
    prompt,
    equipmentDescription,
    hasEquipment: !!finalEquipmentUrl,
    hasPoseRef,
  });

  let requestId = "";
  const result = await deps.client.subscribe(modelEndpoint, {
    input: {
      prompt: fullPrompt,
      image_urls: imageUrls,
      output_format: "png",
      image_size: imageSize,
    },
    logs: true,
    // Keeps the generated image indefinitely. Without this the output inherits
    // fal's ~7-day default and the user's finished artwork quietly disappears.
    storageSettings: RESULT_LIFECYCLE,
    onEnqueue: (id: string) => {
      requestId = id ?? "";
      deps.onEnqueue?.(requestId);
    },
    onQueueUpdate: (update: { status?: string; logs?: { message: string }[] }) => {
      if (update.status === "IN_PROGRESS" && update.logs?.length) {
        deps.onProgress?.(update.logs.map((l) => l.message).join(", "));
      }
    },
  });

  let imageUrl = extractImageUrl(result.data);
  if (!imageUrl) {
    throw new ForgeError("No image generated.");
  }

  // ── Mirror result back if the character was mirrored ──
  // This upload is the finished artwork, so it is kept indefinitely.
  //
  // The only failure past the point of payment. Returning the un-flipped image
  // would hand back a mirrored character as though it were correct, so this
  // raises instead — but carries the URL, because the user has already paid
  // for those pixels and they should not disappear into a log line.
  if (mirrorCharacter) {
    deps.onProgress?.("Mirroring result back for left-hand mode");
    const generated = imageUrl;
    try {
      imageUrl = await applyFlips(
        generated,
        { flipH: true, flipV: false },
        RESULT_LIFECYCLE,
        deps,
        "finished image"
      );
    } catch (err) {
      throw new ForgeError(
        `Your image was generated, but it could not be flipped back from left-hand mode — it is still mirrored. (${reason(err)})`,
        generated
      );
    }
  }

  return { imageUrl, requestId, modelEndpoint, fullPrompt };
}
