"use client";

import { useCallback, useState } from "react";
import {
  describeEquipment,
  DEFAULT_CATEGORY,
  DEFAULT_GRIP_QUADRANT,
  type AnalysisClient,
} from "@/lib/analysis";
import { getItemTypeOptions } from "@/lib/page-utils";
import { makeThumbnail, getDimensions } from "@/lib/canvas-ops";
import type { ImageSize } from "@/lib/pricing";

interface UseEquipmentAnalysisOptions {
  /** Analysis runs on the user's fal key, same as generation. Null before a
   * key is pasted — though an upload cannot have happened by then either. */
  client: AnalysisClient | null;
  /** Fires whenever the identified item changes — on analysis, and on a manual
   * correction. The page uses it to re-suggest a canvas ratio, which it can do
   * and this cannot because it depends on the character too. */
  onItemChanged?: (itemType: string, category: string) => void;
  onError?: (message: string) => void;
}

/**
 * The equipment image and what the vision model made of it.
 *
 * The model's answers are state rather than constants because they are
 * editable: it is right most of the time, and wrong in ways a person spots at
 * a glance.
 */
export function useEquipmentAnalysis({
  client,
  onItemChanged,
  onError,
}: UseEquipmentAnalysisOptions) {
  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState("");
  const [thumbnail, setThumbnail] = useState<Blob | null>(null);
  /** Pixel dimensions — the other half of the exact cost figure. */
  const [size, setSize] = useState<ImageSize | null>(null);
  const [description, setDescription] = useState("");
  const [itemType, setItemType] = useState("");
  const [category, setCategory] = useState(DEFAULT_CATEGORY);
  const [gripQuadrant, setGripQuadrant] = useState(DEFAULT_GRIP_QUADRANT);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  /** Clears what the model decided, without touching the image itself. */
  const resetAnalysis = useCallback(() => {
    setItemType("");
    setCategory(DEFAULT_CATEGORY);
    setGripQuadrant(DEFAULT_GRIP_QUADRANT);
    setDescription("");
  }, []);

  const analyze = useCallback(
    async (file: Blob, imageUrl: string) => {
      if (!client) return;
      setIsAnalyzing(true);
      try {
        const data = await describeEquipment(client, file, imageUrl);
        setItemType(data.itemType);
        setCategory(data.category);
        setGripQuadrant(data.gripQuadrant);
        setDescription(data.description);
        onItemChanged?.(data.itemType, data.category);
      } catch (err) {
        console.error("[Describe] Request failed:", err);
        onError?.(
          "Equipment analysis failed. Pick the item type and category below to carry on."
        );
      } finally {
        setIsAnalyzing(false);
      }
    },
    [client, onError, onItemChanged]
  );

  const accept = useCallback(
    (uploadedUrl: string, previewUrl: string, file: File) => {
      setUrl(uploadedUrl);
      setPreview(previewUrl);
      resetAnalysis();
      analyze(file, uploadedUrl);

      makeThumbnail(file)
        .then(setThumbnail)
        .catch((err) => {
          console.error("[Gallery] Could not thumbnail the equipment:", err);
          setThumbnail(null);
        });

      getDimensions(file)
        .then(setSize)
        .catch(() => setSize(null));
    },
    [analyze, resetAnalysis]
  );

  const changeItemType = useCallback(
    (next: string) => {
      setItemType(next);
      onItemChanged?.(next, category);
    },
    [category, onItemChanged]
  );

  const changeCategory = useCallback(
    (next: string) => {
      setCategory(next);
      // Carry the item type across only if the new category still offers it.
      const options = getItemTypeOptions(next);
      const nextItem = options.includes(itemType)
        ? itemType
        : options[0] || itemType;
      if (nextItem !== itemType) setItemType(nextItem);
      onItemChanged?.(nextItem, next);
    },
    [itemType, onItemChanged]
  );

  const clear = useCallback(() => {
    setUrl("");
    setPreview("");
    setThumbnail(null);
    setSize(null);
    resetAnalysis();
  }, [resetAnalysis]);

  return {
    url,
    preview,
    thumbnail,
    size,
    description,
    itemType,
    category,
    gripQuadrant,
    isAnalyzing,
    accept,
    setDescription,
    setGripQuadrant,
    changeItemType,
    changeCategory,
    resetAnalysis,
    clear,
  };
}
