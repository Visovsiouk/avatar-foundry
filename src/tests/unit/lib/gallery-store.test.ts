import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  saveGeneration,
  listGenerations,
  deleteGeneration,
  clearGallery,
  isGalleryAvailable,
  resetGalleryConnection,
  requestPersistentStorage,
  estimateStorage,
  type StoredGeneration,
} from "@/lib/gallery-store";
import { makeResult } from "@/tests/fixtures/generation";

/**
 * jsdom has no IndexedDB, so these drive `idb` against an in-memory double
 * that covers the handful of operations this module uses. The point is the
 * module's contract — ordering, degradation, isolation — not re-testing idb.
 */
const records = new Map<string, StoredGeneration>();
let failWith: Error | null = null;

vi.mock("idb", () => ({
  openDB: vi.fn(async () => {
    if (failWith) throw failWith;
    return {
      put: async (_store: string, value: StoredGeneration) => {
        records.set(value.id, value);
      },
      getAllFromIndex: async () =>
        [...records.values()].sort(
          (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)
        ),
      delete: async (_store: string, id: string) => {
        records.delete(id);
      },
      clear: async () => {
        records.clear();
      },
      objectStoreNames: { contains: () => true },
    };
  }),
}));

function stored(
  id: string,
  createdAt: string,
  overrides: Partial<StoredGeneration> = {}
): StoredGeneration {
  return {
    ...makeResult({ id, createdAt: new Date(createdAt) }),
    resultThumb: new Blob([new Uint8Array([1])], { type: "image/webp" }),
    ...overrides,
  } as StoredGeneration;
}

beforeEach(() => {
  records.clear();
  failWith = null;
  resetGalleryConnection();
  vi.restoreAllMocks();
  // jsdom ships no IndexedDB at all. The module checks for it before touching
  // storage, so without this every operation correctly no-ops and the tests
  // would be asserting against the degraded path by accident.
  vi.stubGlobal("indexedDB", {});
});

afterEach(() => {
  resetGalleryConnection();
  vi.unstubAllGlobals();
});

describe("saveGeneration / listGenerations", () => {
  it("round-trips a record", async () => {
    await saveGeneration(stored("a", "2026-11-01"));

    const all = await listGenerations();
    expect(all).toHaveLength(1);
    expect(all[0].id).toBe("a");
  });

  it("returns newest first, matching the gallery order", async () => {
    await saveGeneration(stored("old", "2026-11-01"));
    await saveGeneration(stored("newest", "2026-11-03"));
    await saveGeneration(stored("middle", "2026-11-02"));

    expect((await listGenerations()).map((r) => r.id)).toEqual([
      "newest",
      "middle",
      "old",
    ]);
  });

  it("keeps the thumbnail alongside the record", async () => {
    await saveGeneration(stored("a", "2026-11-01"));

    const [record] = await listGenerations();
    expect(record.resultThumb).toBeInstanceOf(Blob);
    expect(record.resultThumb.type).toBe("image/webp");
  });

  it("keeps the full parameter set, not just the prompt", async () => {
    await saveGeneration(stored("a", "2026-11-01"));

    const [record] = await listGenerations();
    expect(record.params.gripQuadrant).toBe("bottom-left");
    expect(record.params.characterFraming).toBe("upper-body");
    expect(record.requestId).toBe("req-abc123");
  });

  it("keeps durable fal URLs rather than blob: previews", async () => {
    await saveGeneration(stored("a", "2026-11-01"));

    const [record] = await listGenerations();
    expect(record.resultImageUrl).not.toMatch(/^blob:/);
    expect(record.characterImageUrl).not.toMatch(/^blob:/);
  });

  it("overwrites rather than duplicating on the same id", async () => {
    await saveGeneration(stored("a", "2026-11-01"));
    await saveGeneration(
      stored("a", "2026-11-01", { params: { ...makeResult().params } })
    );

    expect(await listGenerations()).toHaveLength(1);
  });
});

describe("deleteGeneration / clearGallery", () => {
  it("removes one record and leaves the rest", async () => {
    await saveGeneration(stored("a", "2026-11-01"));
    await saveGeneration(stored("b", "2026-11-02"));

    await deleteGeneration("a");

    expect((await listGenerations()).map((r) => r.id)).toEqual(["b"]);
  });

  it("empties the gallery", async () => {
    await saveGeneration(stored("a", "2026-11-01"));
    await saveGeneration(stored("b", "2026-11-02"));

    await clearGallery();

    expect(await listGenerations()).toEqual([]);
  });
});

describe("degrading when storage is unavailable", () => {
  it("reports availability from the global", () => {
    expect(isGalleryAvailable()).toBe(true);

    vi.stubGlobal("indexedDB", undefined);
    expect(isGalleryAvailable()).toBe(false);
    vi.unstubAllGlobals();
  });

  it("returns an empty gallery rather than throwing when the db will not open", async () => {
    failWith = new Error("QuotaExceededError");
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await listGenerations()).toEqual([]);
    expect(logged).toHaveBeenCalled();
  });

  it("does not throw out of a failed save — the image is still on fal", async () => {
    failWith = new Error("QuotaExceededError");
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      saveGeneration(stored("a", "2026-11-01"))
    ).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalled();
  });

  it("skips storage entirely when IndexedDB is absent", async () => {
    vi.stubGlobal("indexedDB", undefined);

    await expect(
      saveGeneration(stored("a", "2026-11-01"))
    ).resolves.toBeUndefined();
    expect(await listGenerations()).toEqual([]);

    vi.unstubAllGlobals();
  });
});

describe("requestPersistentStorage", () => {
  it("asks the browser to keep the data", async () => {
    const persist = vi.fn(async () => true);
    vi.stubGlobal("navigator", {
      storage: { persist, persisted: async () => false },
    });

    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("does not ask twice when already granted", async () => {
    const persist = vi.fn(async () => true);
    vi.stubGlobal("navigator", {
      storage: { persist, persisted: async () => true },
    });

    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("reports false where the API is missing rather than throwing", async () => {
    vi.stubGlobal("navigator", {});
    expect(await requestPersistentStorage()).toBe(false);
    vi.unstubAllGlobals();
  });

  it("reports false when the browser refuses", async () => {
    vi.stubGlobal("navigator", {
      storage: { persist: async () => false, persisted: async () => false },
    });
    expect(await requestPersistentStorage()).toBe(false);
    vi.unstubAllGlobals();
  });
});

describe("estimateStorage", () => {
  it("reports usage when the browser supports it", async () => {
    vi.stubGlobal("navigator", {
      storage: { estimate: async () => ({ usage: 1024, quota: 4096 }) },
    });

    expect(await estimateStorage()).toEqual({
      usageBytes: 1024,
      quotaBytes: 4096,
    });
    vi.unstubAllGlobals();
  });

  it("returns null on Safari versions without estimate()", async () => {
    vi.stubGlobal("navigator", { storage: {} });
    expect(await estimateStorage()).toBeNull();
    vi.unstubAllGlobals();
  });
});
