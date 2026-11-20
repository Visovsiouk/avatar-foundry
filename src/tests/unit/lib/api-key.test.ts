import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  loadApiKey,
  saveApiKey,
  clearApiKey,
  validateApiKey,
  tinyPngBlob,
  apiKeyStorage,
  type KeyProbeClient,
} from "@/lib/api-key";

const SESSION_KEY = "character-forge:fal-key";
const PERSISTENT_KEY = "character-forge:fal-key:remembered";

function fakeClient(upload: () => Promise<string>): KeyProbeClient {
  return { storage: { upload: vi.fn(upload) } };
}

/** fal returns an ApiError carrying an HTTP status; that status is how we tell
 * "bad key" from "fal is down". */
function apiError(status: number, detail = "nope") {
  return Object.assign(new Error(detail), { status });
}

describe("api key storage", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it("returns an empty string when no key is stored", () => {
    expect(loadApiKey()).toBe("");
  });

  it("round-trips a saved key", () => {
    saveApiKey("fal-abc123");
    expect(loadApiKey()).toBe("fal-abc123");
  });

  it("trims surrounding whitespace from a pasted key", () => {
    saveApiKey("  fal-abc123\n");
    expect(loadApiKey()).toBe("fal-abc123");
  });

  it("clears a stored key", () => {
    saveApiKey("fal-abc123");
    clearApiKey();
    expect(loadApiKey()).toBe("");
  });

  it("never writes the key to localStorage by default", () => {
    saveApiKey("fal-abc123");
    expect(localStorage.length).toBe(0);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("stores the key in sessionStorage so it dies with the tab", () => {
    saveApiKey("fal-abc123");
    expect(sessionStorage.getItem(SESSION_KEY)).toBe("fal-abc123");
  });

  // ── "Remember on this device" ──
  // Opt-in only, and never leaves a copy in the place it moved out of.

  it("promotes the key to localStorage when asked", () => {
    saveApiKey("fal-abc123", "device");

    expect(localStorage.getItem(PERSISTENT_KEY)).toBe("fal-abc123");
    expect(loadApiKey()).toBe("fal-abc123");
  });

  it("does not leave a session copy when remembering", () => {
    saveApiKey("fal-abc123");
    saveApiKey("fal-abc123", "device");

    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("does not leave a device copy when un-remembering", () => {
    saveApiKey("fal-abc123", "device");
    saveApiKey("fal-abc123", "session");

    expect(localStorage.getItem(PERSISTENT_KEY)).toBeNull();
    expect(sessionStorage.getItem(SESSION_KEY)).toBe("fal-abc123");
  });

  it("clearing removes the key from both places", () => {
    saveApiKey("fal-abc123", "device");
    clearApiKey();

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(loadApiKey()).toBe("");
  });

  it("reports where the key is kept", () => {
    expect(apiKeyStorage()).toBeNull();

    saveApiKey("fal-abc123");
    expect(apiKeyStorage()).toBe("session");

    saveApiKey("fal-abc123", "device");
    expect(apiKeyStorage()).toBe("device");
  });

  it("prefers a remembered key over a session one", () => {
    sessionStorage.setItem(SESSION_KEY, "stale-session-key");
    localStorage.setItem(PERSISTENT_KEY, "remembered-key");

    expect(loadApiKey()).toBe("remembered-key");
  });

  it("survives storage being unavailable", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    expect(() => saveApiKey("fal-abc123")).not.toThrow();
    spy.mockRestore();
  });

  it("returns an empty key when reading storage throws", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    expect(loadApiKey()).toBe("");
    spy.mockRestore();
  });
});

describe("tinyPngBlob", () => {
  it("decodes to a small PNG", () => {
    const blob = tinyPngBlob();
    expect(blob.type).toBe("image/png");
    // Small enough that validation is effectively free.
    expect(blob.size).toBeLessThan(200);
    expect(blob.size).toBeGreaterThan(0);
  });
});

describe("validateApiKey", () => {
  it("accepts a key that fal takes", async () => {
    const client = fakeClient(async () => "https://fal.media/probe.png");
    await expect(validateApiKey("fal-good", () => client)).resolves.toEqual({
      ok: true,
    });
  });

  it("rejects an empty key without calling fal", async () => {
    const createClient = vi.fn(() =>
      fakeClient(async () => "https://fal.media/probe.png")
    );
    const result = await validateApiKey("   ", createClient);
    expect(result).toEqual({
      ok: false,
      kind: "invalid",
      message: "Paste your fal key to continue.",
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it("passes the trimmed key to the client", async () => {
    const createClient = vi.fn(() =>
      fakeClient(async () => "https://fal.media/probe.png")
    );
    await validateApiKey("  fal-good  ", createClient);
    expect(createClient).toHaveBeenCalledWith("fal-good");
  });

  it("uploads the probe as a short-lived file", async () => {
    const client = fakeClient(async () => "https://fal.media/probe.png");
    await validateApiKey("fal-good", () => client);
    expect(client.storage.upload).toHaveBeenCalledWith(expect.any(Blob), {
      lifecycle: { expiresIn: "1h" },
    });
  });

  it("reports a 401 as an invalid key", async () => {
    const client = fakeClient(async () => {
      throw apiError(401, "No user found for Key ID and Secret");
    });
    const result = await validateApiKey("fal-bad", () => client);
    expect(result).toEqual({
      ok: false,
      kind: "invalid",
      message: "fal rejected that key. Check you copied all of it.",
    });
  });

  it("reports a 403 as an invalid key", async () => {
    const client = fakeClient(async () => {
      throw apiError(403);
    });
    const result = await validateApiKey("fal-bad", () => client);
    expect(result).toMatchObject({ ok: false, kind: "invalid" });
  });

  it("distinguishes a network failure from a bad key", async () => {
    const client = fakeClient(async () => {
      throw new Error("Failed to fetch");
    });
    const result = await validateApiKey("fal-maybe-fine", () => client);
    expect(result).toMatchObject({ ok: false, kind: "unreachable" });
    expect(result).toMatchObject({
      message: expect.stringContaining("Failed to fetch"),
    });
  });

  it("treats a 500 as unreachable rather than blaming the key", async () => {
    const client = fakeClient(async () => {
      throw apiError(500, "internal error");
    });
    const result = await validateApiKey("fal-good", () => client);
    expect(result).toMatchObject({ ok: false, kind: "unreachable" });
  });

  it("handles a thrown non-Error", async () => {
    const client = fakeClient(async () => {
      throw "something odd";
    });
    const result = await validateApiKey("fal-good", () => client);
    expect(result).toEqual({
      ok: false,
      kind: "unreachable",
      message: "Could not reach fal.",
    });
  });
});
