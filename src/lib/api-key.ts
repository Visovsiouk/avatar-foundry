import type { StorageSettings } from "@fal-ai/client";
import { createBrowserFalClient } from "./fal-browser";

/**
 * The user's fal key never reaches our server — the whole generation path runs
 * in the browser.
 *
 * Where it is kept is the user's choice, and the default is the safe one:
 * `sessionStorage`, which dies with the tab. Ticking "remember on this device"
 * promotes it to `localStorage`, trading some safety for not re-pasting a key
 * every session. Only ever one of the two holds it, so unticking the box
 * genuinely removes it from disk rather than leaving a stale copy behind.
 */
const SESSION_KEY = "character-forge:fal-key";
const PERSISTENT_KEY = "character-forge:fal-key:remembered";

export type KeyStorage = "session" | "device";

function store(where: KeyStorage): Storage {
  return where === "device" ? localStorage : sessionStorage;
}

/** Where the saved key currently lives, if anywhere. */
export function apiKeyStorage(): KeyStorage | null {
  try {
    if (localStorage.getItem(PERSISTENT_KEY)) return "device";
  } catch {
    // Fall through — an unreadable localStorage just means "not there".
  }
  try {
    if (sessionStorage.getItem(SESSION_KEY)) return "session";
  } catch {
    // Same.
  }
  return null;
}

/** 68-byte 2×2 PNG. Uploading it is the cheapest call that still proves a key
 * is real: fal rejects a bad key with a 401 in one round-trip. */
const VALIDATION_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAC0lEQVR4nGNgQAcAABIAAXfx+gAAAAAASUVORK5CYII=";

/** The probe file is scratch — don't leave it in the user's storage forever. */
const VALIDATION_LIFECYCLE = { expiresIn: "1h" } as const;

export function loadApiKey(): string {
  try {
    const remembered = localStorage.getItem(PERSISTENT_KEY);
    if (remembered) return remembered;
  } catch {
    // Storage can be unavailable (private modes, blocked cookies). Treat it as
    // "no key saved" rather than breaking the app.
  }
  try {
    return sessionStorage.getItem(SESSION_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveApiKey(key: string, where: KeyStorage = "session"): void {
  const trimmed = key.trim();
  // Clear first, so switching where the key lives never leaves a copy behind
  // in the place it just moved out of.
  clearApiKey();
  try {
    store(where).setItem(
      where === "device" ? PERSISTENT_KEY : SESSION_KEY,
      trimmed
    );
  } catch {
    // Non-fatal: the key still works for this page's lifetime, held in state.
  }
}

export function clearApiKey(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Nothing to do — there is no stored key to worry about.
  }
  try {
    localStorage.removeItem(PERSISTENT_KEY);
  } catch {
    // Same.
  }
}

export function tinyPngBlob(): Blob {
  const binary = atob(VALIDATION_PNG_BASE64);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new Blob([bytes], { type: "image/png" });
}

export type KeyCheck =
  | { ok: true }
  | { ok: false; kind: "invalid" | "unreachable"; message: string };

/** The slice of a fal client needed to validate, so tests can inject a fake. */
export interface KeyProbeClient {
  storage: {
    upload(
      file: Blob,
      options?: { lifecycle?: StorageSettings }
    ): Promise<string>;
  };
}

function statusOf(error: unknown): number | undefined {
  if (error && typeof error === "object" && "status" in error) {
    const status = (error as { status: unknown }).status;
    if (typeof status === "number") return status;
  }
  return undefined;
}

/**
 * Checks a key against fal before we let the user spend money with it.
 *
 * Distinguishing "wrong key" from "fal is unreachable" matters: the first is
 * the user's to fix, the second isn't, and telling them to re-check a correct
 * key is its own kind of wrong.
 */
export async function validateApiKey(
  key: string,
  createClient: (credentials: string) => KeyProbeClient = createBrowserFalClient
): Promise<KeyCheck> {
  const trimmed = key.trim();
  if (!trimmed) {
    return {
      ok: false,
      kind: "invalid",
      message: "Paste your fal key to continue.",
    };
  }

  try {
    const client = createClient(trimmed);
    await client.storage.upload(tinyPngBlob(), {
      lifecycle: VALIDATION_LIFECYCLE,
    });
    return { ok: true };
  } catch (error) {
    const status = statusOf(error);
    if (status === 401 || status === 403) {
      return {
        ok: false,
        kind: "invalid",
        message: "fal rejected that key. Check you copied all of it.",
      };
    }
    return {
      ok: false,
      kind: "unreachable",
      message:
        error instanceof Error
          ? `Could not reach fal: ${error.message}`
          : "Could not reach fal.",
    };
  }
}
