"use client";

import { useCallback, useState } from "react";
import {
  analyzeCharacterFraming,
  DEFAULT_FRAMING,
  type AnalysisClient,
} from "@/lib/analysis";
import { detectAspectRatio } from "@/lib/page-utils";
import { makeThumbnail } from "@/lib/canvas-ops";
import type { AspectRatio } from "@/lib/types";
import type { ImageSize } from "@/lib/pricing";

interface UseCharacterUploadOptions {
  /** Framing detection runs on the user's fal key, same as generation. */
  client: AnalysisClient | null;
  /** Fires once the image's proportions are known, so the page can set the
   * default canvas size. Measured here because it is the character's shape
   * that decides it. */
  onRatioDetected?: (ratio: AspectRatio) => void;
}

/**
 * The character image: where it lives, what it looks like, and how much of the
 * body is in frame.
 *
 * Framing matters beyond display — it decides how far the pose reference gets
 * cropped, so a full-body reference isn't fed against a portrait.
 */
export function useCharacterUpload({
  client,
  onRatioDetected,
}: UseCharacterUploadOptions) {
  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState("");
  const [thumbnail, setThumbnail] = useState<Blob | null>(null);
  const [ratio, setRatio] = useState<AspectRatio>("1:1");
  /** Pixel dimensions, kept because fal bills input megapixels — this is half
   * of what makes the cost shown before the click an exact figure. */
  const [size, setSize] = useState<ImageSize | null>(null);
  const [framing, setFraming] = useState<string>(DEFAULT_FRAMING);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const analyze = useCallback(
    async (imageUrl: string) => {
      if (!client) return;
      setIsAnalyzing(true);
      try {
        const result = await analyzeCharacterFraming(client, imageUrl);
        setFraming(result.framing);
      } catch (err) {
        // Non-fatal: the default crops the pose reference least destructively,
        // so a forge is still worth attempting.
        console.error("[Character] Analysis failed:", err);
      } finally {
        setIsAnalyzing(false);
      }
    },
    [client]
  );

  const accept = useCallback(
    (uploadedUrl: string, previewUrl: string, file: File) => {
      setUrl(uploadedUrl);
      setPreview(previewUrl);
      analyze(uploadedUrl);

      makeThumbnail(file)
        .then(setThumbnail)
        .catch((err) => {
          console.error("[Gallery] Could not thumbnail the character:", err);
          setThumbnail(null);
        });

      const img = new Image();
      img.onload = () => {
        setSize({ width: img.naturalWidth, height: img.naturalHeight });
        const detected = detectAspectRatio(img.naturalWidth, img.naturalHeight);
        setRatio(detected);
        onRatioDetected?.(detected);
      };
      img.src = previewUrl;
    },
    [analyze, onRatioDetected]
  );

  /** Re-forge: a previous result becomes the new character. Its framing is
   * inherited, since the result was generated at the same framing. */
  const useAsCharacter = useCallback(
    (resultUrl: string, resultSize?: ImageSize) => {
      setUrl(resultUrl);
      setPreview(resultUrl);
      // The result's own dimensions become the next forge's input cost.
      if (resultSize) setSize(resultSize);
    },
    []
  );

  const clear = useCallback(() => {
    setUrl("");
    setPreview("");
    setThumbnail(null);
    setSize(null);
    setFraming(DEFAULT_FRAMING);
  }, []);

  return {
    url,
    preview,
    thumbnail,
    ratio,
    size,
    framing,
    isAnalyzing,
    accept,
    useAsCharacter,
    clear,
  };
}
