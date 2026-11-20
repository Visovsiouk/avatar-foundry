/**
 * Everything needed to reproduce a generation. Previously only `prompt` and
 * `model` were kept, which made "make another like this" work but "make that
 * exact one again" impossible.
 */
export interface GenerationParams {
  prompt: string;
  model: ModelOption;
  itemType: string;
  category: string;
  gripQuadrant: string;
  gripTarget: GripTarget;
  aspectRatio: AspectRatio;
  mirrorCharacter: boolean;
  poseRef: string;
  characterFraming: string;
  equipmentDescription: string;
}

export interface GenerationResult {
  id: string;
  createdAt: Date;
  /**
   * fal queue id, captured from `onEnqueue`. The only trace of a generation
   * that survives having no server — users quote it for support and can match
   * it against their own fal dashboard. Empty if the enqueue callback never
   * fired.
   */
  requestId: string;
  /** Resolved fal endpoint, e.g. `fal-ai/flux-2-pro/edit`. */
  modelEndpoint: string;
  /**
   * Durable fal URLs — never `blob:` object URLs, which die on page unload and
   * would leave every thumbnail broken after a reload.
   */
  resultImageUrl: string;
  characterImageUrl: string;
  equipmentImageUrl?: string;
  /** The full prompt sent to the model, after assembly. */
  fullPrompt: string;
  params: GenerationParams;
}

export type ModelOption =
  | "flux2-pro-edit"
  | "flux2-dev-edit"
  | "flux2-flex-edit";

export interface ModelInfo {
  id: ModelOption;
  name: string;
  description: string;
  price: string;
  recommended?: boolean;
}

/**
 * `price` is a human-readable rate summary only — the figure actually shown to
 * a user is computed by `lib/pricing.ts` from the real image dimensions.
 *
 * These strings were previously wrong in two ways: they described Pro's
 * first-megapixel rate as if it applied to every megapixel, and listed Flex at
 * $0.06 when fal charges $0.05. Verified against fal's model pages 2026-11-17.
 */
export const AVAILABLE_MODELS: ModelInfo[] = [
  {
    id: "flux2-pro-edit",
    name: "FLUX.2 Pro Edit",
    description:
      "Best quality multi-reference. Strongly matches equipment from reference image.",
    price: "$0.03 first MP, then $0.015/MP",
    recommended: true,
  },
  {
    id: "flux2-dev-edit",
    name: "FLUX.2 Dev Edit",
    description:
      "Faster & cheaper multi-reference. Good for experimentation.",
    price: "$0.012/MP, inputs capped at 1MP",
  },
  {
    id: "flux2-flex-edit",
    name: "FLUX.2 Flex Edit",
    description:
      "Adjustable inference steps. Up to 10 reference images.",
    price: "$0.05/MP",
  },
];

export type GripTarget =
  | "bottom-left"
  | "bottom-right"
  | "top-left"
  | "top-right"
  | "none";

export type AspectRatio = "1:1" | "3:4" | "2:3" | "9:16" | "4:3" | "16:9";

export type ItemCategory =
  | "held-weapon"
  | "shield"
  | "worn-head"
  | "worn-body"
  | "worn-hands"
  | "worn-feet"
  | "accessory";

export const ASPECT_RATIO_SIZES: Record<AspectRatio, { width: number; height: number }> = {
  "1:1": { width: 1024, height: 1024 },
  "3:4": { width: 768, height: 1024 },
  "2:3": { width: 682, height: 1024 },
  "9:16": { width: 576, height: 1024 },
  "4:3": { width: 1024, height: 768 },
  "16:9": { width: 1024, height: 576 },
};

export const ASPECT_RATIO_VALUES: { value: AspectRatio; ratio: number }[] = [
  { value: "1:1", ratio: 1 },
  { value: "3:4", ratio: 3 / 4 },
  { value: "2:3", ratio: 2 / 3 },
  { value: "9:16", ratio: 9 / 16 },
  { value: "4:3", ratio: 4 / 3 },
  { value: "16:9", ratio: 16 / 9 },
];
