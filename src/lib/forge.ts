import type { StorageSettings } from "@fal-ai/client";
import { ASPECT_RATIO_SIZES, AspectRatio } from "./types";
import { calculateFlips, rotateQuadrant } from "./generate-utils";
import { resolveModelEndpoint } from "./models";
import {
  cropRatioForFraming,
  cropTop,
  flipImage,
  rotateQuarterTurn,
} from "./canvas-ops";
import { rotationFor, type ItemAxis, type WeaponClass } from "./weapon-class";
import { CLEAN, type SelfCheck } from "./self-check";
import { describeError } from "./errors";
import { minCropRatio } from "./equipment";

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
  rotate(blob: Blob, direction: "cw" | "ccw"): Promise<Blob>;
}

export const canvasImageOps: ImageOps = {
  flip: flipImage,
  cropTop,
  rotate: rotateQuarterTurn,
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
  /** Names the item in the prompt, including in the "exactly one" clause. */
  itemType?: string;
  category?: string;
  /** Shape and grip. Absent means no rotation is attempted. */
  weapon?: WeaponClass;
  /** How the uploaded item is lying, so a sideways bow can be stood up. */
  axis?: ItemAxis;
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
  /**
   * Grades the finished image. Injected rather than imported so a forge can
   * run without spending a second vision call — the eval harness skips it,
   * and the unit tests do not need it.
   */
  checkResult?: (
    imageUrl: string,
    item: { itemType: string; category: string }
  ) => Promise<SelfCheck>;
}

export interface ForgeOutcome {
  imageUrl: string;
  requestId: string;
  modelEndpoint: string;
  fullPrompt: string;
  /** What inspecting the finished image turned up. Empty when no inspector
   * was supplied, which is how the unit tests and old callers behave. */
  check: SelfCheck;
}

export function resolveImageSize(aspectRatio: string | undefined): {
  width: number;
  height: number;
} {
  return (
    ASPECT_RATIO_SIZES[aspectRatio as AspectRatio] || ASPECT_RATIO_SIZES["1:1"]
  );
}

/**
 * Assembles the model prompt.
 *
 * Rewritten from a trailing pile of clauses into an explicit role assignment
 * at the top, which is what BFL's own guidance recommends for multi-reference
 * edits: say which image supplies structure and which supplies identity
 * before you say anything else.
 *
 * Each rule here is pinned to a failure seen in a measured run:
 *
 * - **Background.** Results intermittently came back on flat white, having
 *   copied the pose reference's blank backdrop instead of the character's
 *   painted scene. The old wording mentioned the background once, in a
 *   negative clause, at the very end.
 * - **Duplication.** A mirrored bow forge produced two bows; the baseline's
 *   left-hand sword produced two swords. Nothing in the prompt ever said how
 *   many of the item there should be.
 * - **Fidelity.** A crossbow came back as a rifle stock with its prod and
 *   limbs missing — the model kept the silhouette it expected rather than the
 *   one in image 2.
 */
export function buildPrompt({
  prompt,
  equipmentDescription = "",
  hasEquipment,
  hasPoseRef = false,
  itemType = "",
  category = "held-weapon",
  isLarge = false,
}: {
  prompt: string;
  equipmentDescription?: string;
  hasEquipment: boolean;
  hasPoseRef?: boolean;
  itemType?: string;
  category?: string;
  /** Large weapons get an explicit "fit the whole thing in" instruction. */
  isLarge?: boolean;
}): string {
  /** Both the description and the templates already end in a full stop, so
   * appending one produced "flared base.." and "full length and size..". */
  const sentence = (text: string) => text.trim().replace(/\.+$/, "") + ".";

  const equipDesc = equipmentDescription
    ? ` It looks like: ${sentence(equipmentDescription)}`
    : "";

  if (!hasEquipment) {
    return `${prompt}.${equipDesc} Preserve the art style, proportions, face, and overall composition.`;
  }

  const item = itemType || "item";
  const isHeld = category === "held-weapon" || category === "shield";

  const roles = [
    `Image 1 is the ONLY source of the character and the scene. Keep its art style, colour palette, lighting and brushwork, and keep the character's face, hair, body and clothing exactly as they are. Keep the background of image 1 exactly as it is — do not replace it, do not simplify it, and do not flatten it to a plain or white backdrop.`,
    `Image 2 is the ONLY source of the ${item}. Reproduce it exactly — the same design, silhouette, proportions, colours and materials, including every part of it. Do not substitute a more familiar version of the object.`,
  ];

  if (hasPoseRef) {
    // The reference is a grey mannequin on white. Everything about it except
    // the limb positions is something the result must not inherit.
    roles.push(
      `Image 3 is a plain grey mannequin, included only to show a pose. Copy ONLY the position of its limbs, hands and fingers. Take nothing else from image 3 — not its grey colour, not its blank background, not its body, face or proportions.`
    );
  }

  return [
    `Edit the character in image 1 so they are equipped with the ${item} from image 2.${equipDesc}`,
    ``,
    `HOW TO USE EACH IMAGE:`,
    ...roles.map((role) => `- ${role}`),
    ``,
    `PLACEMENT: ${sentence(prompt)}`,
    ``,
    // Characters arrive already armed far more often than not — the obvious
    // thing to upload is finished character art, and finished character art
    // is usually holding something. Nothing here used to say to take it off.
    // "Keep their clothing exactly as it is" reads as including it, and the
    // "exactly one" line below is a count rather than an instruction, so the
    // model would keep the old weapon, or fuse the two into one object.
    ...(isHeld
      ? [
          `If the character in image 1 is already holding or carrying a weapon, REMOVE it completely. The ${item} from image 2 replaces it. Do not leave the old weapon anywhere in the picture, do not leave a second weapon on their back or belt, and do not merge the two into one object — no part of the old weapon survives.`,
          ``,
        ]
      : []),
    `The finished image contains exactly one ${item} and no other weapons or duplicates.`,
    `The ${item} looks naturally integrated, as though it were part of the original artwork.`,
    // Only for large weapons, matching the warning the UI already shows. A
    // staff or polearm is taller than an upper-body crop, so fitting it means
    // pulling the camera back — which has to be allowed explicitly or the
    // model keeps the framing and runs the weapon off the edge instead.
    ...(isLarge
      ? [
          `The ${item} is long. Show the WHOLE of it, from end to end, inside the frame — neither end is cut off by the edge of the picture. Zoom out and show more of the character and more space around them if that is what it takes.`,
        ]
      : []),
    ...(isHeld
      ? [
          `The character's face stays fully visible — the ${item} must not cover or obscure it.`,
        ]
      : []),
  ].join("\n");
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

const reason = describeError;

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
    // The wrapped message is for the user; this is for whoever has to work out
    // why. Canvas failures in particular arrive stripped of everything but a
    // name, so the raw object is worth more than the string we build from it.
    console.error(`[Forge] Reorienting the ${subject} failed:`, err);
    throw new ForgeError(
      `Could not reorient the ${subject}, which would have put the grip on the wrong side. Nothing was generated and you have not been charged. (${reason(err)})`
    );
  }
}

/**
 * Rotate an image a quarter turn and upload the result.
 *
 * Fails loudly for the same reason {@link applyFlips} does: this runs before
 * the model is invoked, so raising costs nothing, and the alternative is
 * sending a sideways weapon against an upright pose reference.
 */
async function applyRotation(
  imageUrl: string,
  direction: "cw" | "ccw",
  deps: ForgeDeps,
  subject: string
): Promise<string> {
  const imageOps = deps.imageOps ?? canvasImageOps;
  try {
    const source = await fetchBlob(imageUrl, deps);
    const rotated = await imageOps.rotate(source, direction);
    return await deps.client.storage.upload(rotated, {
      lifecycle: INTERMEDIATE_LIFECYCLE,
    });
  } catch (err) {
    console.error(`[Forge] Rotating the ${subject} failed:`, err);
    throw new ForgeError(
      `Could not stand the ${subject} upright, which would have left it lying on its side. Nothing was generated and you have not been charged. (${reason(err)})`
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
    // Never crop past the point where the hands or the prop disappear — a
    // reference with the pose cropped out of it is worse than none, because
    // it still costs an input image and still influences the result.
    const cropRatio = Math.max(
      cropRatioForFraming(characterFraming),
      minCropRatio(poseRef)
    );
    const cropped = await imageOps.cropTop(source, cropRatio);
    const url = await deps.client.storage.upload(cropped, {
      lifecycle: INTERMEDIATE_LIFECYCLE,
    });
    deps.onProgress?.(
      `Pose reference ${poseRef} prepared for ${characterFraming} framing`
    );
    return url;
  } catch (err) {
    console.error(`[Forge] Preparing pose reference ${poseRef} failed:`, err);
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
    weapon,
    axis = "diagonal",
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
    // Stand the item up first, where its shape has an orientation we can be
    // confident about. Mirroring alone could put a grip on the correct side
    // but never on the correct axis, so a bow uploaded lying flat reached the
    // model flat, against a pose reference of an upright one.
    let quadrant = gripQuadrant;
    const turn = weapon ? rotationFor(weapon, axis) : null;
    if (turn) {
      deps.onProgress?.(`Standing the ${weapon!.shape} upright (${turn})`);
      finalEquipmentUrl = await applyRotation(
        finalEquipmentUrl!,
        turn,
        deps,
        "equipment image"
      );
      // The quadrant was reported against the un-rotated image, and
      // `calculateFlips` is about to compare it with the template's target.
      quadrant = rotateQuadrant(quadrant, turn);
    }

    const { flipH, flipV, reason } = calculateFlips(
      category,
      quadrant,
      gripTarget
    );
    deps.onProgress?.(reason);
    finalEquipmentUrl = await applyFlips(
      finalEquipmentUrl!,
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
    itemType: input.itemType,
    category,
    isLarge: weapon?.isLarge ?? false,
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

  // ── Inspect what came back ──
  // Deliberately last, after the mirror-back: the point is to grade the image
  // the user is actually shown, and a mirrored one would be graded on the
  // wrong orientation. Never throws — a picture that could not be inspected
  // is still the picture they paid for.
  const check = deps.checkResult
    ? await deps.checkResult(imageUrl, { itemType: input.itemType ?? "", category })
    : CLEAN;

  if (check.issues.length > 0) {
    deps.onProgress?.(
      `Self-check found: ${check.issues.map((i) => i.kind).join(", ")}`
    );
  }

  return { imageUrl, requestId, modelEndpoint, fullPrompt, check };
}
