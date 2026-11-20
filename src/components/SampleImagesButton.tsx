"use client";

import { useCallback, useState } from "react";
import { SAMPLE_PAIR, loadSamplePair } from "@/lib/examples";

interface SampleImagesButtonProps {
  onLoaded: (files: { character: File; equipment: File }) => void;
  onError: (message: string) => void;
  /** Uploading runs on the user's key, so there is nothing to offer without
   * one. */
  hasKey: boolean;
}

/**
 * Loads a bundled character and weapon so the first forge needs no uploading.
 *
 * Hidden entirely when no sample pair is configured — see
 * [`lib/examples.ts`](../lib/examples.ts). After the key itself, finding two
 * suitable images is the next obstacle between someone and their first result,
 * and this removes it.
 */
export default function SampleImagesButton({
  onLoaded,
  onError,
  hasKey,
}: SampleImagesButtonProps) {
  const [isLoading, setIsLoading] = useState(false);

  const handleClick = useCallback(async () => {
    if (!SAMPLE_PAIR) return;
    setIsLoading(true);
    try {
      onLoaded(await loadSamplePair(SAMPLE_PAIR));
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Could not load the sample images."
      );
    } finally {
      setIsLoading(false);
    }
  }, [onError, onLoaded]);

  if (!SAMPLE_PAIR || !hasKey) return null;

  return (
    <button
      onClick={handleClick}
      disabled={isLoading}
      className="self-start text-xs font-body px-3 py-1.5 rounded border border-forge-border
                 text-forge-muted hover:text-forge-accent hover:border-forge-accent/40
                 disabled:opacity-50 disabled:cursor-wait transition-all"
    >
      {isLoading
        ? "Loading…"
        : `✨ Try with sample images (${SAMPLE_PAIR.label})`}
    </button>
  );
}
