export interface GenerationResult {
  id: string;
  characterImageUrl: string;
  equipmentImageUrl?: string;
  resultImageUrl: string;
  prompt: string;
  model: string;
  createdAt: Date;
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

export const AVAILABLE_MODELS: ModelInfo[] = [
  {
    id: "flux2-pro-edit",
    name: "FLUX.2 Pro Edit",
    description:
      "Best quality multi-reference. Strongly matches equipment from reference image.",
    price: "~$0.03/MP",
    recommended: true,
  },
  {
    id: "flux2-dev-edit",
    name: "FLUX.2 Dev Edit",
    description:
      "Faster & cheaper multi-reference. Good for experimentation.",
    price: "~$0.012/MP",
  },
  {
    id: "flux2-flex-edit",
    name: "FLUX.2 Flex Edit",
    description:
      "Adjustable inference steps. Up to 10 reference images.",
    price: "~$0.06/MP",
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
