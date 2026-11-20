import { describe, it, expect, vi } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import {
  buildGalleryExport,
  MANIFEST_VERSION,
  type Manifest,
} from "@/lib/gallery-export";
import type { StoredGeneration } from "@/lib/gallery-store";
import { makeResult } from "@/tests/fixtures/generation";

function stored(overrides: Partial<StoredGeneration> = {}): StoredGeneration {
  return {
    ...makeResult(),
    resultThumb: new Blob([new Uint8Array([1, 2, 3])], { type: "image/webp" }),
    ...overrides,
  } as StoredGeneration;
}

function pngBlob(bytes = [9, 9, 9, 9]) {
  return new Blob([new Uint8Array(bytes)], { type: "image/png" });
}

async function entriesOf(blob: Blob) {
  return unzipSync(new Uint8Array(await blob.arrayBuffer()));
}

async function manifestOf(blob: Blob): Promise<Manifest> {
  const files = await entriesOf(blob);
  return JSON.parse(strFromU8(files["manifest.json"]));
}

const fetchImage = vi.fn(async () => pngBlob());

describe("buildGalleryExport", () => {
  it("packs one image per generation plus a manifest", async () => {
    const records = [
      stored({ id: "a" }),
      stored({ id: "b" }),
      stored({ id: "c" }),
    ];

    const archive = await buildGalleryExport(records, { fetchImage });
    const files = await entriesOf(archive.blob);

    expect(Object.keys(files).sort()).toEqual([
      "images/a.png",
      "images/b.png",
      "images/c.png",
      "manifest.json",
    ]);
  });

  it("downloads the full-size image rather than exporting the thumbnail", async () => {
    const fullSize = vi.fn(async () => pngBlob([1, 2, 3, 4, 5, 6, 7, 8]));
    const archive = await buildGalleryExport([stored({ id: "a" })], {
      fetchImage: fullSize,
    });

    const files = await entriesOf(archive.blob);
    expect(fullSize).toHaveBeenCalledWith("https://img/result.png");
    expect(files["images/a.png"]).toHaveLength(8);
    expect(archive.degradedCount).toBe(0);
  });

  it("records every parameter needed to reproduce a generation", async () => {
    const record = stored({ id: "a" });
    const archive = await buildGalleryExport([record], { fetchImage });
    const manifest = await manifestOf(archive.blob);

    expect(manifest.manifestVersion).toBe(MANIFEST_VERSION);
    expect(manifest.generationCount).toBe(1);

    const entry = manifest.generations[0];
    expect(entry.params).toEqual(record.params);
    expect(entry.requestId).toBe(record.requestId);
    expect(entry.modelEndpoint).toBe(record.modelEndpoint);
    expect(entry.fullPrompt).toBe(record.fullPrompt);
    expect(entry.resultImageUrl).toBe(record.resultImageUrl);
    expect(entry.file).toBe("images/a.png");
  });

  it("serialises createdAt as an ISO string", async () => {
    const archive = await buildGalleryExport(
      [stored({ createdAt: new Date("2026-11-17T12:00:00.000Z") })],
      { fetchImage }
    );

    const manifest = await manifestOf(archive.blob);
    expect(manifest.generations[0].createdAt).toBe("2026-11-17T12:00:00.000Z");
  });

  // ── The whole point of the export is that it still works when fal doesn't ──

  it("falls back to the thumbnail when the full-size image is gone", async () => {
    const archive = await buildGalleryExport([stored({ id: "a" })], {
      fetchImage: vi.fn(async () => {
        throw new Error("Could not fetch image (HTTP 403)");
      }),
    });

    const files = await entriesOf(archive.blob);
    expect(files["images/a.webp"]).toBeDefined();
    expect(archive.degradedCount).toBe(1);
  });

  it("says in the manifest which entries are thumbnails, and why", async () => {
    const archive = await buildGalleryExport([stored({ id: "a" })], {
      fetchImage: vi.fn(async () => {
        throw new Error("Could not fetch image (HTTP 403)");
      }),
    });

    const entry = (await manifestOf(archive.blob)).generations[0];
    expect(entry.thumbnailOnly).toBe(true);
    expect(entry.unavailableReason).toBe("Could not fetch image (HTTP 403)");
    // Still reproducible, which is the point of keeping the params.
    expect(entry.params.prompt).toBeTruthy();
  });

  it("does not mark healthy entries as degraded", async () => {
    const archive = await buildGalleryExport([stored()], { fetchImage });
    const entry = (await manifestOf(archive.blob)).generations[0];

    expect(entry.thumbnailOnly).toBe(false);
    expect(entry.unavailableReason).toBeUndefined();
  });

  it("exports the survivors when only some images are missing", async () => {
    let call = 0;
    const flaky = vi.fn(async () => {
      call++;
      if (call === 2) throw new Error("gone");
      return pngBlob();
    });

    const archive = await buildGalleryExport(
      [stored({ id: "a" }), stored({ id: "b" }), stored({ id: "c" })],
      { fetchImage: flaky }
    );

    const files = await entriesOf(archive.blob);
    expect(files["images/a.png"]).toBeDefined();
    expect(files["images/b.webp"]).toBeDefined();
    expect(files["images/c.png"]).toBeDefined();
    expect(archive.degradedCount).toBe(1);
  });

  it("produces a readable archive for an empty gallery", async () => {
    const archive = await buildGalleryExport([], { fetchImage });
    const manifest = await manifestOf(archive.blob);

    expect(manifest.generationCount).toBe(0);
    expect(manifest.generations).toEqual([]);
  });

  it("names the file with a filesystem-safe timestamp", async () => {
    const archive = await buildGalleryExport([], {
      fetchImage,
      now: () => new Date("2026-11-17T14:32:05.123Z"),
    });

    expect(archive.filename).toBe("character-forge-2026-11-17T14-32-05.zip");
    expect(archive.filename).not.toMatch(/[:*?"<>|]/);
  });

  it("is a zip blob", async () => {
    const archive = await buildGalleryExport([stored()], { fetchImage });
    expect(archive.blob.type).toBe("application/zip");
    expect(archive.blob.size).toBeGreaterThan(0);
  });
});
