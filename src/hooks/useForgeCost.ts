"use client";

import { useEffect, useState } from "react";
import {
  estimateForgeCost,
  type ImageSize,
  type ForgeCostInput,
} from "@/lib/pricing";
import { cropRatioForFraming, getDimensions } from "@/lib/canvas-ops";
import { minCropRatio } from "@/lib/equipment";
import { ASPECT_RATIO_SIZES, type AspectRatio, type ModelOption } from "@/lib/types";

/**
 * Pose reference dimensions, measured once per asset and remembered.
 *
 * Measured rather than hardcoded in a table: the references are a set of
 * static files that someone will eventually re-export at a different size, and
 * a stale constant would quietly make the price wrong. Twelve small local
 * files, fetched once each per session.
 */
const poseSizes = new Map<string, ImageSize>();

async function poseReferenceSize(poseRef: string): Promise<ImageSize | null> {
  const cached = poseSizes.get(poseRef);
  if (cached) return cached;

  try {
    const response = await fetch(`/poses/${poseRef}`);
    if (!response.ok) return null;
    const size = await getDimensions(await response.blob());
    poseSizes.set(poseRef, size);
    return size;
  } catch {
    // The forge itself will report this properly if it matters; here it only
    // means we cannot quote a price yet.
    return null;
  }
}

/** Test seam. */
export function clearPoseSizeCache() {
  poseSizes.clear();
}

interface UseForgeCostOptions {
  model: ModelOption;
  aspectRatio: AspectRatio;
  characterSize: ImageSize | null;
  equipmentSize: ImageSize | null;
  /** Empty when no pose reference applies to the chosen placement. */
  poseRef: string;
  characterFraming: string;
}

/**
 * The exact price of the forge as currently configured, updating as the model,
 * canvas size, or placement changes.
 *
 * Returns `null` until every billable dimension is known — showing a number
 * that is about to change is worse than showing none, because the first figure
 * is the one people remember.
 */
export function useForgeCost({
  model,
  aspectRatio,
  characterSize,
  equipmentSize,
  poseRef,
  characterFraming,
}: UseForgeCostOptions): number | null {
  const [poseSize, setPoseSize] = useState<ImageSize | null>(null);

  useEffect(() => {
    if (!poseRef) {
      setPoseSize(null);
      return;
    }
    let active = true;
    poseReferenceSize(poseRef).then((size) => {
      if (active) setPoseSize(size);
    });
    return () => {
      active = false;
    };
  }, [poseRef]);

  if (!characterSize) return null;
  // A pose reference is in play but not yet measured — wait rather than quote
  // a figure that is about to go up.
  if (poseRef && !poseSize) return null;

  const inputs: ImageSize[] = [characterSize];
  if (equipmentSize) inputs.push(equipmentSize);
  if (poseSize) {
    // The reference is cropped to the character's framing before upload, so
    // only the kept portion is ever billed. This has to use the same clamp
    // `forge` applies — quoting the unclamped crop would under-bill every
    // pose whose floor is higher than the framing asks for, which is most of
    // them at portrait framing.
    const cropRatio = Math.max(
      cropRatioForFraming(characterFraming),
      minCropRatio(poseRef)
    );
    inputs.push({
      width: poseSize.width,
      height: Math.max(1, Math.round(poseSize.height * cropRatio)),
    });
  }

  const input: ForgeCostInput = {
    model,
    output: ASPECT_RATIO_SIZES[aspectRatio],
    inputs,
  };
  return estimateForgeCost(input);
}
