import { ModelOption } from "./types";

/** fal endpoint for each selectable model. */
export const MODEL_ENDPOINTS: Record<ModelOption, string> = {
  "flux2-pro-edit": "fal-ai/flux-2-pro/edit",
  "flux2-dev-edit": "fal-ai/flux-2/edit",
  "flux2-flex-edit": "fal-ai/flux-2-flex/edit",
};

export const DEFAULT_MODEL: ModelOption = "flux2-pro-edit";

/** Narrow an untrusted model string, falling back to the default. */
export function resolveModel(model: string | undefined): ModelOption {
  return model && model in MODEL_ENDPOINTS
    ? (model as ModelOption)
    : DEFAULT_MODEL;
}

export function resolveModelEndpoint(model: string | undefined): string {
  return MODEL_ENDPOINTS[resolveModel(model)];
}
