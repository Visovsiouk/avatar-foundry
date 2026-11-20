import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  forge,
  buildPrompt,
  extractImageUrl,
  resolveImageSize,
  ForgeError,
  type ForgeDeps,
} from "@/lib/forge";

/**
 * Ported from the deleted `unit/api/generate.test.ts`. The route is gone — the
 * browser calls fal directly — but these assertions encode model selection,
 * prompt construction, pose-ref inclusion and the mirror round-trip, so they
 * follow the orchestration to its new home.
 *
 * HTTP status assertions became thrown `ForgeError`s; there is no response to
 * carry a status code any more.
 */

const RESULT_URL = "https://fal.media/result.png";

function makeDeps(
  overrides: Partial<ForgeDeps> = {},
  subscribeResult?: { data: unknown; requestId?: string }
) {
  let uploadCount = 0;

  const subscribe = vi.fn(
    async (_endpoint: string, options: Record<string, unknown>) => {
      // The real SDK reports the id here, before polling begins.
      (options.onEnqueue as ((id: string) => void) | undefined)?.(
        "req-enqueued-123"
      );
      return (
        subscribeResult ?? {
          data: { images: [{ url: RESULT_URL }] },
          // Always empty in the browser — fal does not expose the
          // x-fal-request-id header cross-origin.
          requestId: "",
        }
      );
    }
  );

  const upload = vi.fn(async () => `https://fal.media/upload-${++uploadCount}.png`);

  const deps: ForgeDeps = {
    client: { subscribe, storage: { upload } },
    imageOps: {
      flip: vi.fn(async () => new Blob(["flipped"])),
      cropTop: vi.fn(async () => new Blob(["cropped"])),
    },
    fetchImage: vi.fn(async () => new Blob(["source"])),
    ...overrides,
  };

  return { deps, subscribe, upload };
}

const BASE_INPUT = {
  characterImageUrl: "https://fal.media/character.png",
  prompt: "Hold the sword in right hand",
};

/** The input payload handed to fal on the first subscribe call. */
function inputOf(subscribe: ReturnType<typeof vi.fn>) {
  return subscribe.mock.calls[0][1].input as {
    prompt: string;
    image_urls: string[];
    image_size: { width: number; height: number };
    output_format: string;
  };
}

describe("forge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ── Validation ──

  it("rejects a missing character image", async () => {
    const { deps } = makeDeps();
    await expect(forge({ ...BASE_INPUT, characterImageUrl: "" }, deps)).rejects.toThrow(
      "Character image is required"
    );
  });

  it("rejects a missing prompt", async () => {
    const { deps } = makeDeps();
    await expect(forge({ ...BASE_INPUT, prompt: "" }, deps)).rejects.toThrow(
      "Prompt is required"
    );
  });

  it("throws ForgeError rather than a bare Error for bad input", async () => {
    const { deps } = makeDeps();
    await expect(
      forge({ ...BASE_INPUT, prompt: "" }, deps)
    ).rejects.toBeInstanceOf(ForgeError);
  });

  it("does not call fal when input is invalid", async () => {
    const { deps, subscribe } = makeDeps();
    await expect(forge({ ...BASE_INPUT, prompt: "" }, deps)).rejects.toThrow();
    expect(subscribe).not.toHaveBeenCalled();
  });

  // ── Model mapping ──

  it("maps flux2-pro-edit to fal-ai/flux-2-pro/edit", async () => {
    const { deps, subscribe } = makeDeps();
    await forge({ ...BASE_INPUT, model: "flux2-pro-edit" }, deps);
    expect(subscribe).toHaveBeenCalledWith(
      "fal-ai/flux-2-pro/edit",
      expect.any(Object)
    );
  });

  it("maps flux2-dev-edit to fal-ai/flux-2/edit", async () => {
    const { deps, subscribe } = makeDeps();
    await forge({ ...BASE_INPUT, model: "flux2-dev-edit" }, deps);
    expect(subscribe).toHaveBeenCalledWith(
      "fal-ai/flux-2/edit",
      expect.any(Object)
    );
  });

  it("maps flux2-flex-edit to fal-ai/flux-2-flex/edit", async () => {
    const { deps, subscribe } = makeDeps();
    await forge({ ...BASE_INPUT, model: "flux2-flex-edit" }, deps);
    expect(subscribe).toHaveBeenCalledWith(
      "fal-ai/flux-2-flex/edit",
      expect.any(Object)
    );
  });

  it("defaults an unknown model to fal-ai/flux-2-pro/edit", async () => {
    const { deps, subscribe } = makeDeps();
    await forge({ ...BASE_INPUT, model: "unknown-model" }, deps);
    expect(subscribe).toHaveBeenCalledWith(
      "fal-ai/flux-2-pro/edit",
      expect.any(Object)
    );
  });

  // ── Aspect ratio / image size ──

  it("uses the correct size for a 2:3 aspect ratio", async () => {
    const { deps, subscribe } = makeDeps();
    await forge({ ...BASE_INPUT, aspectRatio: "2:3" }, deps);
    expect(inputOf(subscribe).image_size).toEqual({ width: 682, height: 1024 });
  });

  it("uses the correct size for a 16:9 aspect ratio", async () => {
    const { deps, subscribe } = makeDeps();
    await forge({ ...BASE_INPUT, aspectRatio: "16:9" }, deps);
    expect(inputOf(subscribe).image_size).toEqual({ width: 1024, height: 576 });
  });

  it("defaults to 1:1 for an unknown aspect ratio", async () => {
    const { deps, subscribe } = makeDeps();
    await forge({ ...BASE_INPUT, aspectRatio: "unknown" }, deps);
    expect(inputOf(subscribe).image_size).toEqual({
      width: 1024,
      height: 1024,
    });
  });

  // ── Success response ──

  it("returns the image URL, endpoint, and assembled prompt", async () => {
    const { deps } = makeDeps();
    const outcome = await forge(BASE_INPUT, deps);
    expect(outcome.imageUrl).toBe(RESULT_URL);
    expect(outcome.modelEndpoint).toBe("fal-ai/flux-2-pro/edit");
    expect(outcome.fullPrompt).toContain("Hold the sword in right hand");
  });

  it("handles the alternate response shape (data.image.url)", async () => {
    const { deps } = makeDeps({}, {
      data: { image: { url: "https://fal.media/alt-result.png" } },
      requestId: "",
    });
    const outcome = await forge(BASE_INPUT, deps);
    expect(outcome.imageUrl).toBe("https://fal.media/alt-result.png");
  });

  // ── requestId (B4a / spike finding 3) ──

  it("captures requestId from onEnqueue, not from the result", async () => {
    const { deps } = makeDeps();
    const outcome = await forge(BASE_INPUT, deps);
    expect(outcome.requestId).toBe("req-enqueued-123");
  });

  it("reports the enqueued id to the caller", async () => {
    const onEnqueue = vi.fn();
    const { deps } = makeDeps({ onEnqueue });
    await forge(BASE_INPUT, deps);
    expect(onEnqueue).toHaveBeenCalledWith("req-enqueued-123");
  });

  it("yields an empty requestId when onEnqueue never fires", async () => {
    const { deps } = makeDeps({
      client: {
        subscribe: vi.fn(async () => ({
          data: { images: [{ url: RESULT_URL }] },
          requestId: "ignored-header-value",
        })),
        storage: { upload: vi.fn(async () => "https://fal.media/u.png") },
      },
    });
    const outcome = await forge(BASE_INPUT, deps);
    expect(outcome.requestId).toBe("");
  });

  // ── Image URL construction ──

  it("sends only the character URL when there is no equipment", async () => {
    const { deps, subscribe } = makeDeps();
    await forge(BASE_INPUT, deps);
    expect(inputOf(subscribe).image_urls).toEqual([
      "https://fal.media/character.png",
    ]);
  });

  it("sends character + equipment URLs when equipment is provided", async () => {
    const { deps, subscribe } = makeDeps();
    await forge(
      {
        ...BASE_INPUT,
        equipmentImageUrl: "https://fal.media/sword.png",
        category: "worn-head",
        gripTarget: "none",
      },
      deps
    );
    expect(inputOf(subscribe).image_urls).toHaveLength(2);
  });

  it("requests PNG output", async () => {
    const { deps, subscribe } = makeDeps();
    await forge(BASE_INPUT, deps);
    expect(inputOf(subscribe).output_format).toBe("png");
  });

  // ── Prompt construction ──

  it("includes the equipment description in the prompt", async () => {
    const { deps, subscribe } = makeDeps();
    await forge(
      {
        ...BASE_INPUT,
        equipmentImageUrl: "https://fal.media/sword.png",
        equipmentDescription: "A golden longsword",
        category: "worn-head",
        gripTarget: "none",
      },
      deps
    );
    expect(inputOf(subscribe).prompt).toContain("A golden longsword");
  });

  it("preserves the art-style instruction with no equipment", async () => {
    const { deps, subscribe } = makeDeps();
    await forge(BASE_INPUT, deps);
    expect(inputOf(subscribe).prompt).toContain("Preserve the art style");
  });

  // ── Error handling ──

  it("propagates an upstream failure", async () => {
    const { deps } = makeDeps({
      client: {
        subscribe: vi.fn(async () => {
          throw new Error("API quota exceeded");
        }),
        storage: { upload: vi.fn(async () => "https://fal.media/u.png") },
      },
    });
    await expect(forge(BASE_INPUT, deps)).rejects.toThrow("API quota exceeded");
  });

  it("fails when the response carries no image", async () => {
    const { deps } = makeDeps({}, { data: { other: "stuff" }, requestId: "" });
    await expect(forge(BASE_INPUT, deps)).rejects.toThrow("No image generated.");
  });

  // ── Equipment orientation (calculateFlips carried over unchanged) ──

  it("flips the equipment image when the grip is on the wrong side", async () => {
    const { deps } = makeDeps();
    await forge(
      {
        ...BASE_INPUT,
        equipmentImageUrl: "https://fal.media/sword.png",
        category: "held-weapon",
        gripQuadrant: "bottom-left",
        gripTarget: "bottom-right",
      },
      deps
    );
    expect(deps.imageOps!.flip).toHaveBeenCalledWith(expect.any(Blob), {
      flipH: true,
      flipV: false,
    });
  });

  it("leaves the equipment image alone when the grip already matches", async () => {
    const { deps, subscribe } = makeDeps();
    await forge(
      {
        ...BASE_INPUT,
        equipmentImageUrl: "https://fal.media/sword.png",
        category: "held-weapon",
        gripQuadrant: "bottom-left",
        gripTarget: "bottom-left",
      },
      deps
    );
    expect(deps.imageOps!.flip).not.toHaveBeenCalled();
    // The original URL is passed straight through, unmodified.
    expect(inputOf(subscribe).image_urls[1]).toBe("https://fal.media/sword.png");
  });

  it("reports the orientation reasoning", async () => {
    const onProgress = vi.fn();
    const { deps } = makeDeps({ onProgress });
    await forge(
      {
        ...BASE_INPUT,
        equipmentImageUrl: "https://fal.media/sword.png",
        category: "held-weapon",
        gripQuadrant: "top-left",
        gripTarget: "bottom-left",
      },
      deps
    );
    expect(onProgress).toHaveBeenCalledWith(
      expect.stringContaining("V-flip (top → bottom)")
    );
  });

  // ── Mirror round-trip ──

  it("mirrors the character and flips the result back", async () => {
    const { deps, subscribe } = makeDeps();
    const outcome = await forge({ ...BASE_INPUT, mirrorCharacter: true }, deps);

    // Twice: once on the character going in, once on the result coming out.
    expect(deps.imageOps!.flip).toHaveBeenCalledTimes(2);
    expect(deps.imageOps!.flip).toHaveBeenNthCalledWith(1, expect.any(Blob), {
      flipH: true,
      flipV: false,
    });
    expect(deps.imageOps!.flip).toHaveBeenNthCalledWith(2, expect.any(Blob), {
      flipH: true,
      flipV: false,
    });

    // The mirrored character goes to the model, and the returned image is the
    // flipped-back upload rather than fal's raw output.
    expect(inputOf(subscribe).image_urls[0]).toBe(
      "https://fal.media/upload-1.png"
    );
    expect(outcome.imageUrl).toBe("https://fal.media/upload-2.png");
  });

  it("does not touch the result when the character was not mirrored", async () => {
    const { deps } = makeDeps();
    const outcome = await forge({ ...BASE_INPUT, mirrorCharacter: false }, deps);
    expect(deps.imageOps!.flip).not.toHaveBeenCalled();
    expect(outcome.imageUrl).toBe(RESULT_URL);
  });

  // ── Retention split (persistence decision 1) ──

  it("uploads intermediates as short-lived and the mirrored result as permanent", async () => {
    const { deps, upload } = makeDeps();
    await forge({ ...BASE_INPUT, mirrorCharacter: true }, deps);

    expect(upload).toHaveBeenNthCalledWith(1, expect.any(Blob), {
      lifecycle: { expiresIn: "1h" },
    });
    expect(upload).toHaveBeenNthCalledWith(2, expect.any(Blob), {
      lifecycle: { expiresIn: "never" },
    });
  });

  it("asks fal to keep the generated image permanently", async () => {
    const { deps, subscribe } = makeDeps();
    await forge(BASE_INPUT, deps);
    expect(subscribe.mock.calls[0][1].storageSettings).toEqual({
      expiresIn: "never",
    });
  });

  it("uploads a cropped pose reference as short-lived", async () => {
    const { deps, upload } = makeDeps();
    await forge(
      {
        ...BASE_INPUT,
        equipmentImageUrl: "https://fal.media/sword.png",
        category: "worn-head",
        gripTarget: "none",
        poseRef: "two-hands.png",
      },
      deps
    );
    expect(upload).toHaveBeenCalledWith(expect.any(Blob), {
      lifecycle: { expiresIn: "1h" },
    });
  });

  // ── Pose reference ──

  it("adds the pose reference as image 3", async () => {
    const { deps, subscribe } = makeDeps();
    await forge(
      {
        ...BASE_INPUT,
        equipmentImageUrl: "https://fal.media/sword.png",
        category: "worn-head",
        gripTarget: "none",
        poseRef: "two-hands.png",
      },
      deps
    );
    const sent = inputOf(subscribe);
    expect(sent.image_urls).toHaveLength(3);
    expect(sent.prompt).toContain("Image 3 is ONLY a pose/position reference");
  });

  it("fetches the pose reference from the static pose assets", async () => {
    const { deps } = makeDeps();
    await forge(
      {
        ...BASE_INPUT,
        equipmentImageUrl: "https://fal.media/sword.png",
        category: "worn-head",
        gripTarget: "none",
        poseRef: "shield/shield-left.png",
      },
      deps
    );
    expect(deps.fetchImage).toHaveBeenCalledWith("/poses/shield/shield-left.png");
  });

  it("crops the pose reference to the character's framing", async () => {
    const { deps } = makeDeps();
    await forge(
      {
        ...BASE_INPUT,
        equipmentImageUrl: "https://fal.media/sword.png",
        category: "worn-head",
        gripTarget: "none",
        poseRef: "two-hands.png",
        characterFraming: "portrait",
      },
      deps
    );
    expect(deps.imageOps!.cropTop).toHaveBeenCalledWith(expect.any(Blob), 0.35);
  });

  it("ignores a pose reference when there is no equipment image", async () => {
    const { deps, subscribe } = makeDeps();
    await forge({ ...BASE_INPUT, poseRef: "two-hands.png" }, deps);
    expect(inputOf(subscribe).image_urls).toHaveLength(1);
    expect(deps.fetchImage).not.toHaveBeenCalled();
  });

  // ── Refusing rather than degrading ──
  // Every one of these used to carry on and hand back a picture that was
  // wrong in a way the user could not see. Under BYOK that is a picture they
  // paid for, so the pipeline stops instead.

  it("refuses rather than forging without a pose reference it could not load", async () => {
    const { deps, subscribe } = makeDeps({
      fetchImage: vi.fn(async () => {
        throw new Error("404");
      }),
    });

    await expect(
      forge(
        {
          ...BASE_INPUT,
          equipmentImageUrl: "https://fal.media/sword.png",
          category: "worn-head",
          gripTarget: "none",
          poseRef: "missing.png",
        },
        deps
      )
    ).rejects.toThrow(/pose reference/i);

    // Crucially, before spending anything.
    expect(subscribe).not.toHaveBeenCalled();
  });

  it("refuses rather than forging with equipment it could not reorient", async () => {
    const { deps, subscribe } = makeDeps({
      imageOps: {
        flip: vi.fn(async () => {
          throw new Error("decode failed");
        }),
        cropTop: vi.fn(async () => new Blob(["cropped"])),
      },
    });

    await expect(
      forge(
        {
          ...BASE_INPUT,
          equipmentImageUrl: "https://fal.media/sword.png",
          category: "held-weapon",
          gripQuadrant: "bottom-left",
          gripTarget: "bottom-right",
        },
        deps
      )
    ).rejects.toThrow(/grip on the wrong side/i);

    expect(subscribe).not.toHaveBeenCalled();
  });

  it("says nothing was charged when it refuses before generating", async () => {
    const { deps } = makeDeps({
      imageOps: {
        flip: vi.fn(async () => {
          throw new Error("decode failed");
        }),
        cropTop: vi.fn(async () => new Blob(["cropped"])),
      },
    });

    await expect(
      forge({ ...BASE_INPUT, mirrorCharacter: true }, deps)
    ).rejects.toThrow(/have not been charged/i);
  });

  it("hands back the generated image when the mirror-back fails", async () => {
    // The one failure that happens after the model has run and been paid for.
    const flip = vi
      .fn()
      .mockResolvedValueOnce(new Blob(["mirrored-character"]))
      .mockRejectedValueOnce(new Error("decode failed"));

    const { deps } = makeDeps({
      imageOps: { flip, cropTop: vi.fn(async () => new Blob(["cropped"])) },
    });

    const failure = await forge(
      { ...BASE_INPUT, mirrorCharacter: true },
      deps
    ).catch((err: unknown) => err);

    expect(failure).toBeInstanceOf(ForgeError);
    expect((failure as ForgeError).message).toMatch(/still mirrored/i);
    // Not lost: the user can still retrieve what they paid for.
    expect((failure as ForgeError).recoveredImageUrl).toBe(RESULT_URL);
  });

  it("carries no recovery URL for failures that cost nothing", async () => {
    const { deps } = makeDeps({
      fetchImage: vi.fn(async () => {
        throw new Error("404");
      }),
    });

    const failure = await forge(
      { ...BASE_INPUT, mirrorCharacter: true },
      deps
    ).catch((err: unknown) => err);

    expect(failure).toBeInstanceOf(ForgeError);
    expect((failure as ForgeError).recoveredImageUrl).toBeUndefined();
  });
});

// ── Pure helpers ──

describe("resolveImageSize", () => {
  it("resolves a known ratio", () => {
    expect(resolveImageSize("3:4")).toEqual({ width: 768, height: 1024 });
  });

  it("falls back to square for an unknown ratio", () => {
    expect(resolveImageSize("bogus")).toEqual({ width: 1024, height: 1024 });
  });

  it("falls back to square when undefined", () => {
    expect(resolveImageSize(undefined)).toEqual({ width: 1024, height: 1024 });
  });
});

describe("buildPrompt", () => {
  it("uses the character-only wording with no equipment", () => {
    const result = buildPrompt({ prompt: "Wield the axe", hasEquipment: false });
    expect(result).toBe(
      "Wield the axe. Preserve the art style, proportions, face, and overall composition."
    );
  });

  it("references both images when equipment is present", () => {
    const result = buildPrompt({ prompt: "Hold it", hasEquipment: true });
    expect(result).toContain("Take the character from image 1");
    expect(result).toContain("the exact item shown in image 2");
  });

  it("includes the equipment description when given", () => {
    const result = buildPrompt({
      prompt: "Hold it",
      hasEquipment: true,
      equipmentDescription: "a rusty dagger",
    });
    expect(result).toContain("The equipment/item looks like: a rusty dagger.");
  });

  it("adds the pose-only instruction only when a pose ref is used", () => {
    const withPose = buildPrompt({
      prompt: "Hold it",
      hasEquipment: true,
      hasPoseRef: true,
    });
    const withoutPose = buildPrompt({ prompt: "Hold it", hasEquipment: true });
    expect(withPose).toContain("Image 3 is ONLY a pose/position reference");
    expect(withoutPose).not.toContain("Image 3");
  });

  it("keeps the face-visibility instruction for equipment forges", () => {
    const result = buildPrompt({ prompt: "Hold it", hasEquipment: true });
    expect(result).toContain("the face must remain fully visible");
  });
});

describe("extractImageUrl", () => {
  it("reads the images array", () => {
    expect(extractImageUrl({ images: [{ url: "a.png" }] })).toBe("a.png");
  });

  it("reads a single image object", () => {
    expect(extractImageUrl({ image: { url: "b.png" } })).toBe("b.png");
  });

  it("prefers the images array when both are present", () => {
    expect(
      extractImageUrl({ images: [{ url: "a.png" }], image: { url: "b.png" } })
    ).toBe("a.png");
  });

  it("returns empty for an unrecognised shape", () => {
    expect(extractImageUrl({ other: "stuff" })).toBe("");
  });

  it("returns empty for an empty images array", () => {
    expect(extractImageUrl({ images: [] })).toBe("");
  });

  it("tolerates null and undefined", () => {
    expect(extractImageUrl(null)).toBe("");
    expect(extractImageUrl(undefined)).toBe("");
  });
});
