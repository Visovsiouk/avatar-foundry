"use client";

import { useCallback, useEffect, useState } from "react";
import {
  listGenerations,
  saveGeneration,
  requestPersistentStorage,
  type StoredGeneration,
} from "@/lib/gallery-store";
import { buildGalleryExport, downloadBlob } from "@/lib/gallery-export";
import { fetchImageBlob } from "@/lib/forge";

export interface ExportOutcome {
  /** How many entries fell back to a thumbnail because the full-size image
   * could not be downloaded. Zero on a clean export. */
  degradedCount: number;
}

/**
 * The saved gallery: restored on mount, appended to after each forge, and
 * exportable as a ZIP.
 *
 * Saving is deliberately not awaited by callers — the image is already on fal
 * and already on screen, so a storage failure costs a gallery entry rather
 * than the user's work.
 */
export function useGallery() {
  const [results, setResults] = useState<StoredGeneration[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    listGenerations().then(setResults);
    // One line, asks the browser not to evict us under storage pressure.
    requestPersistentStorage();
  }, []);

  const add = useCallback((record: StoredGeneration) => {
    setResults((prev) => [record, ...prev]);
    saveGeneration(record);
  }, []);

  const exportAll = useCallback(async (): Promise<ExportOutcome> => {
    setIsExporting(true);
    try {
      const archive = await buildGalleryExport(results, {
        fetchImage: fetchImageBlob,
      });
      downloadBlob(archive.blob, archive.filename);
      return { degradedCount: archive.degradedCount };
    } finally {
      setIsExporting(false);
    }
  }, [results]);

  return { results, add, exportAll, isExporting };
}
