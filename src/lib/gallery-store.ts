/**
 * The gallery, on the user's device.
 *
 * Hybrid storage: every generation's full parameter set and a small local
 * thumbnail live in IndexedDB, while the full-size image stays on fal with
 * `expiresIn: "never"`. That split is chosen for its failure mode rather than
 * its tidiness — if a fal URL ever stops resolving, the user still has a
 * recognisable picture and every setting that produced it, which is enough to
 * forge it again. Storing full images locally would cost ~1.5 MB each and need
 * an eviction policy; this costs ~30 KB and does not.
 *
 * Nothing here is a backup. Browser storage is one "clear browsing data" away
 * from gone and WebKit drops it after seven days without a visit, so the export
 * in `gallery-export.ts` is the real durability story. `requestPersistentStorage`
 * helps against storage-pressure eviction but must not be relied on for the
 * seven-day rule.
 */

import { openDB, type IDBPDatabase } from "idb";
import type { GenerationResult } from "./types";

const DB_NAME = "character-forge";
const DB_VERSION = 1;
const STORE = "generations";
const BY_CREATED_AT = "createdAt";

/**
 * A generation as stored: everything needed to reproduce it, plus the local
 * thumbnails that let the gallery render without the network.
 */
export interface StoredGeneration extends GenerationResult {
  resultThumb: Blob;
  characterThumb?: Blob;
  equipmentThumb?: Blob;
}

type GalleryDb = IDBPDatabase<unknown>;

let dbPromise: Promise<GalleryDb> | null = null;

function connect(): Promise<GalleryDb> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: "id" });
          store.createIndex(BY_CREATED_AT, "createdAt");
        }
      },
    });
  }
  return dbPromise;
}

/**
 * True when IndexedDB is actually usable.
 *
 * Absent during server rendering, and present-but-throwing in some private
 * browsing modes — so the gallery degrades to in-memory rather than taking the
 * page down with it.
 */
export function isGalleryAvailable(): boolean {
  try {
    return typeof indexedDB !== "undefined" && indexedDB !== null;
  } catch {
    return false;
  }
}

/** Test seam — drops the cached connection. */
export function resetGalleryConnection(): void {
  dbPromise = null;
}

export async function saveGeneration(record: StoredGeneration): Promise<void> {
  if (!isGalleryAvailable()) return;
  try {
    const db = await connect();
    await db.put(STORE, record);
  } catch (err) {
    // A failed save must not lose the user the image they just paid for: it is
    // still on fal and still on screen. Losing the gallery entry is the lesser
    // harm, so this is logged rather than thrown.
    console.error("[Gallery] Could not save generation:", err);
  }
}

/** Newest first, matching the order the gallery renders in. */
export async function listGenerations(): Promise<StoredGeneration[]> {
  if (!isGalleryAvailable()) return [];
  try {
    const db = await connect();
    const all = (await db.getAllFromIndex(
      STORE,
      BY_CREATED_AT
    )) as StoredGeneration[];
    return all.reverse();
  } catch (err) {
    console.error("[Gallery] Could not read saved generations:", err);
    return [];
  }
}

export async function deleteGeneration(id: string): Promise<void> {
  if (!isGalleryAvailable()) return;
  try {
    const db = await connect();
    await db.delete(STORE, id);
  } catch (err) {
    console.error("[Gallery] Could not delete generation:", err);
  }
}

export async function clearGallery(): Promise<void> {
  if (!isGalleryAvailable()) return;
  try {
    const db = await connect();
    await db.clear(STORE);
  } catch (err) {
    console.error("[Gallery] Could not clear gallery:", err);
  }
}

/**
 * Asks the browser not to evict this origin under storage pressure.
 *
 * One line, helps everywhere, and costs nothing when refused. It does *not*
 * reliably exempt an origin from WebKit's seven-days-without-interaction rule —
 * the documentation is silent on that combination — so treat a `true` here as
 * a nice-to-have rather than a guarantee.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted?.()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export interface StorageUsage {
  usageBytes: number;
  quotaBytes: number;
}

/** `estimate()` needs Safari 17+, so this feature-detects rather than assuming. */
export async function estimateStorage(): Promise<StorageUsage | null> {
  try {
    if (!navigator.storage?.estimate) return null;
    const { usage, quota } = await navigator.storage.estimate();
    return { usageBytes: usage ?? 0, quotaBytes: quota ?? 0 };
  } catch {
    return null;
  }
}
