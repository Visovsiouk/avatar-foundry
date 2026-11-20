/**
 * "Download everything" — the durability backstop.
 *
 * Local storage is one cleared-browsing-data away from gone, so the gallery is
 * never the only copy of anything. This produces a ZIP of the full-size images
 * plus a `manifest.json` carrying every parameter behind them, which covers
 * backup, moving to another machine, and dropping the results into a campaign
 * folder.
 *
 * Full-size images are fetched from fal at export time. When one cannot be
 * retrieved the export does not fail — it falls back to the stored thumbnail
 * and says so in the manifest, because a mostly-complete archive is worth
 * considerably more than an error message.
 */

import { zip } from "fflate";
import type { StoredGeneration } from "./gallery-store";
import type { GenerationParams } from "./types";

export const MANIFEST_VERSION = 1;

export interface ManifestEntry {
  id: string;
  createdAt: string;
  requestId: string;
  modelEndpoint: string;
  fullPrompt: string;
  params: GenerationParams;
  resultImageUrl: string;
  characterImageUrl: string;
  equipmentImageUrl?: string;
  /** Path inside the archive. */
  file: string;
  /**
   * True when `file` is the small local thumbnail because the full-size image
   * could not be downloaded — the entry is still reproducible from `params`.
   */
  thumbnailOnly: boolean;
  /** Why the full-size fetch failed, when it did. */
  unavailableReason?: string;
}

export interface Manifest {
  manifestVersion: number;
  exportedAt: string;
  generationCount: number;
  generations: ManifestEntry[];
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  manifest: Manifest;
  /** How many entries fell back to a thumbnail. Surfaced so the UI can warn. */
  degradedCount: number;
}

export interface ExportDeps {
  fetchImage(url: string): Promise<Blob>;
  now?: () => Date;
}

function extensionFor(blob: Blob, fallback: string): string {
  const subtype = blob.type?.split("/")[1];
  if (!subtype) return fallback;
  return subtype.split(/[+;]/)[0] || fallback;
}

/** `2026-11-17T14-32-05` — safe on every filesystem we care about. */
function stamp(date: Date): string {
  return date.toISOString().replace(/\.\d+Z$/, "").replace(/:/g, "-");
}

async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

function zipAsync(files: Record<string, Uint8Array>): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    // level 0: PNG and WebP are already compressed, so deflating them again
    // costs time and saves nothing.
    zip(files, { level: 0 }, (err, data) => {
      if (err) reject(err);
      else resolve(data);
    });
  });
}

export async function buildGalleryExport(
  generations: StoredGeneration[],
  deps: ExportDeps
): Promise<ExportResult> {
  const now = deps.now?.() ?? new Date();
  const files: Record<string, Uint8Array> = {};
  const entries: ManifestEntry[] = [];
  let degradedCount = 0;

  for (const record of generations) {
    let fullSize: Blob | null = null;
    let unavailableReason: string | undefined;

    try {
      fullSize = await deps.fetchImage(record.resultImageUrl);
    } catch (err) {
      unavailableReason =
        err instanceof Error ? err.message : "Could not download the image";
    }

    const thumbnailOnly = fullSize === null;
    if (thumbnailOnly) degradedCount++;

    const imageBlob = fullSize ?? record.resultThumb;
    const file = `images/${record.id}.${extensionFor(
      imageBlob,
      thumbnailOnly ? "webp" : "png"
    )}`;
    files[file] = await bytesOf(imageBlob);

    entries.push({
      id: record.id,
      createdAt: new Date(record.createdAt).toISOString(),
      requestId: record.requestId,
      modelEndpoint: record.modelEndpoint,
      fullPrompt: record.fullPrompt,
      params: record.params,
      resultImageUrl: record.resultImageUrl,
      characterImageUrl: record.characterImageUrl,
      equipmentImageUrl: record.equipmentImageUrl,
      file,
      thumbnailOnly,
      ...(unavailableReason ? { unavailableReason } : {}),
    });
  }

  const manifest: Manifest = {
    manifestVersion: MANIFEST_VERSION,
    exportedAt: now.toISOString(),
    generationCount: entries.length,
    generations: entries,
  };

  files["manifest.json"] = new TextEncoder().encode(
    JSON.stringify(manifest, null, 2)
  );

  const zipped = await zipAsync(files);

  return {
    // Copy into a fresh buffer: the view fflate returns may be backed by a
    // larger pooled ArrayBuffer, which Blob would otherwise capture whole.
    blob: new Blob([zipped.slice()], { type: "application/zip" }),
    filename: `character-forge-${stamp(now)}.zip`,
    manifest,
    degradedCount,
  };
}

/** Hands the archive to the browser's downloader and cleans up after itself. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
