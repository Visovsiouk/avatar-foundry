import { GenerationParams, GenerationResult } from "@/lib/types";

/**
 * Shared fixture for the reshaped generation record. Lives here because the
 * record now carries the full ~12-parameter provenance set, and three test
 * files would otherwise each keep their own copy of it in sync.
 */
export const DEFAULT_PARAMS: GenerationParams = {
  prompt: "Hold the sword in right hand",
  model: "flux2-pro-edit",
  itemType: "sword",
  category: "held-weapon",
  gripQuadrant: "bottom-left",
  gripTarget: "bottom-left",
  aspectRatio: "1:1",
  mirrorCharacter: false,
  poseRef: "",
  characterFraming: "upper-body",
  equipmentDescription: "",
};

type ResultOverrides = Partial<Omit<GenerationResult, "params">> & {
  params?: Partial<GenerationParams>;
};

export function makeResult(overrides: ResultOverrides = {}): GenerationResult {
  const { params, ...rest } = overrides;
  return {
    id: "r1",
    createdAt: new Date("2025-01-01"),
    requestId: "req-abc123",
    modelEndpoint: "fal-ai/flux-2-pro/edit",
    resultImageUrl: "https://img/result.png",
    characterImageUrl: "https://img/char.png",
    fullPrompt: "Take the character from image 1 and equip them…",
    ...rest,
    params: { ...DEFAULT_PARAMS, ...params },
  };
}
