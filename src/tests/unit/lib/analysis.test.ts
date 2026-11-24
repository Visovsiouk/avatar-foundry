import { describe, it, expect, vi, beforeEach } from "vitest";

const { flattenOnWhite, hasTransparency } = vi.hoisted(() => ({
  flattenOnWhite: vi.fn(),
  hasTransparency: vi.fn(),
}));
vi.mock("@/lib/canvas-ops", () => ({ flattenOnWhite, hasTransparency }));

import {
  describeEquipment,
  analyzeCharacterFraming,
  matchItemKeywords,
  normalizeGripQuadrant,
  VISION_ENDPOINT,
  DEFAULT_FRAMING,
  DEFAULT_CATEGORY,
  DEFAULT_GRIP_QUADRANT,
  EQUIPMENT_CATEGORIES,
  CHARACTER_FRAMINGS,
  type AnalysisClient,
} from "@/lib/analysis";
import { PROMPT_TEMPLATES } from "@/lib/equipment";
import { resolveWeaponClass } from "@/lib/weapon-class";
import { calculateFlips } from "@/lib/generate-utils";

const IMAGE_URL = "https://v3.fal.media/files/sword.png";

type SubscribeArgs = [string, { input: Record<string, unknown> }];

function makeClient(output: string) {
  const subscribe = vi.fn(async (..._args: SubscribeArgs) => ({
    data: { output },
  }));
  const upload = vi.fn(async () => "https://v3.fal.media/files/flat.png");
  const client: AnalysisClient = { subscribe, storage: { upload } };
  return { client, subscribe, upload };
}

/** The `input` object handed to fal on the Nth call. */
function inputOf(
  subscribe: ReturnType<typeof makeClient>["subscribe"],
  call = 0
): Record<string, unknown> {
  return subscribe.mock.calls[call][1].input;
}

function pngFile() {
  return new File([new Uint8Array([1, 2, 3])], "sword.png", {
    type: "image/png",
  });
}

function jpegFile() {
  return new File([new Uint8Array([1, 2, 3])], "sword.jpg", {
    type: "image/jpeg",
  });
}

const LONGSWORD = JSON.stringify({
  itemType: "longsword",
  category: "held-weapon",
  description: "A gleaming steel longsword",
  gripQuadrant: "bottom-right",
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => {});
  flattenOnWhite.mockResolvedValue(
    new Blob([new Uint8Array([9])], { type: "image/png" })
  );
  hasTransparency.mockResolvedValue(true);
});

describe("describeEquipment", () => {
  it("asks fal's vision router on the user's key", async () => {
    const { client, subscribe } = makeClient(LONGSWORD);

    await describeEquipment(client, jpegFile(), IMAGE_URL);

    expect(subscribe).toHaveBeenCalledOnce();
    expect(subscribe.mock.calls[0][0]).toBe(VISION_ENDPOINT);
    expect(VISION_ENDPOINT).toBe("fal-ai/any-llm/vision");
  });

  it("sends the image by URL at full size", async () => {
    // No downscaling: shrinking the image is what made grip detection
    // unreliable, and the user pays for their own analysis now.
    const { client, subscribe } = makeClient(LONGSWORD);

    await describeEquipment(client, jpegFile(), IMAGE_URL);
    const input = inputOf(subscribe);
    expect(input.image_url).toBe(IMAGE_URL);
    expect(input.prompt).toContain("Rules for gripQuadrant");
  });

  it("returns the parsed fields", async () => {
    const { client } = makeClient(LONGSWORD);

    await expect(describeEquipment(client, jpegFile(), IMAGE_URL)).resolves.toEqual(
      {
        itemType: "longsword",
        category: "held-weapon",
        description: "A gleaming steel longsword",
        gripQuadrant: "bottom-right",
        // This fixture predates the classification fields, so the weapon
        // class comes from the name — the documented fallback path.
        weapon: { shape: "blade", grip: "versatile", isLarge: false },
        // Likewise: no `axis` reported means "leave the image alone".
        axis: "diagonal",
      }
    );
  });

  it("prefers the model's classification over the item name", () => {
    // The point of the whole mechanism: a zweihander that the analyser calls
    // a "longsword" must still be routed as a two-handed weapon.
    expect(
      resolveWeaponClass("longsword", {
        shape: "blade",
        grip: "two-handed",
        isLarge: true,
      })
    ).toEqual({ shape: "blade", grip: "two-handed", isLarge: true });
  });

  it("fills each classification field independently", () => {
    // A model that answers one field and garbles another should keep the one
    // it got right rather than losing the whole classification.
    expect(
      resolveWeaponClass("shortbow", { shape: "bow", grip: "nonsense" })
    ).toEqual({ shape: "bow", grip: "two-handed", isLarge: false });
  });

  it("parses a response wrapped in markdown fences", async () => {
    const { client } = makeClient(
      '```json\n{"itemType":"battle axe","category":"held-weapon","description":"Heavy","gripQuadrant":"bottom-left"}\n```'
    );

    const result = await describeEquipment(client, jpegFile(), IMAGE_URL);
    expect(result.itemType).toBe("battle axe");
  });

  // ── Transparency ──
  // Transparent regions read as black to a vision model, which made it
  // describe dark backgrounds that were not there.

  it("flattens a PNG onto white and analyses the flattened copy", async () => {
    const { client, subscribe, upload } = makeClient(LONGSWORD);

    await describeEquipment(client, pngFile(), IMAGE_URL);

    expect(flattenOnWhite).toHaveBeenCalled();
    expect(upload).toHaveBeenCalledWith(expect.any(Blob), {
      lifecycle: { expiresIn: "1h" },
    });
    const input = inputOf(subscribe);
    expect(input.image_url).toBe("https://v3.fal.media/files/flat.png");
  });

  it("skips the flatten for a JPEG, which cannot carry alpha", async () => {
    const { client, upload } = makeClient(LONGSWORD);

    await describeEquipment(client, jpegFile(), IMAGE_URL);

    expect(flattenOnWhite).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    // Not even decoded — the mime type already settles it.
    expect(hasTransparency).not.toHaveBeenCalled();
  });

  it("skips the flatten for an opaque PNG, which has nothing to flatten", async () => {
    // Re-encoding an opaque image costs an upload and changes nothing a model
    // can see. A Canvas PNG is 2.6-6x the size of the file it came from.
    hasTransparency.mockResolvedValue(false);
    const { client, subscribe, upload } = makeClient(LONGSWORD);

    await describeEquipment(client, pngFile(), IMAGE_URL);

    expect(flattenOnWhite).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(inputOf(subscribe).image_url).toBe(IMAGE_URL);
  });

  it("carries on with the original image when flattening fails", async () => {
    flattenOnWhite.mockRejectedValue(new Error("decode failed"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client, subscribe } = makeClient(LONGSWORD);

    await describeEquipment(client, pngFile(), IMAGE_URL);
    const input = inputOf(subscribe);
    expect(input.image_url).toBe(IMAGE_URL);
  });

  // ── Prose fallback ──
  // The router is opaque, so its output shape is not guaranteed. A parse
  // failure is visible and recoverable; losing the call outright is not.

  it("falls back to keyword matching when the router answers in prose", async () => {
    const { client } = makeClient(
      "This appears to be a long sword with ornate decorations and a jeweled hilt."
    );

    const result = await describeEquipment(client, jpegFile(), IMAGE_URL);
    expect(result.itemType).toBe("sword");
    expect(result.category).toBe("held-weapon");
  });

  it("keeps the prose as the description", async () => {
    const { client } = makeClient("A round wooden shield with iron bands.");

    const result = await describeEquipment(client, jpegFile(), IMAGE_URL);
    expect(result.description).toBe("A round wooden shield with iron bands.");
    expect(result.category).toBe("shield");
  });

  it("defaults the grip quadrant in the fallback path", async () => {
    const { client } = makeClient("A glowing magical staff with runes.");

    const result = await describeEquipment(client, jpegFile(), IMAGE_URL);
    expect(result.gripQuadrant).toBe(DEFAULT_GRIP_QUADRANT);
  });

  it("defaults the category when nothing matches at all", async () => {
    const { client } = makeClient("I am not sure what this is.");

    const result = await describeEquipment(client, jpegFile(), IMAGE_URL);
    expect(result.itemType).toBe("");
    expect(result.category).toBe(DEFAULT_CATEGORY);
  });

  it("fills a null grip quadrant for worn items", async () => {
    const { client } = makeClient(
      JSON.stringify({
        itemType: "plate helmet",
        category: "worn-head",
        description: "A visored helm",
        gripQuadrant: null,
      })
    );

    const result = await describeEquipment(client, jpegFile(), IMAGE_URL);
    expect(result.gripQuadrant).toBe(DEFAULT_GRIP_QUADRANT);
  });

  it("propagates a failed call rather than inventing an answer", async () => {
    const client: AnalysisClient = {
      subscribe: vi.fn(async () => {
        throw new Error("fal is down");
      }),
      storage: { upload: vi.fn() },
    };

    await expect(
      describeEquipment(client, jpegFile(), IMAGE_URL)
    ).rejects.toThrow("fal is down");
  });
});

// ── Centred grips ──
// A vertically oriented item has its grip ON the centre line, so "which
// quadrant" has no true answer. Six identical live calls on one vertical staff
// returned bottom-right five times and bottom-left once; calculateFlips then
// mirrors the artwork whenever that toss disagrees with the template.

describe("normalizeGripQuadrant", () => {
  it("maps a centred grip onto the side that will not be flipped", () => {
    expect(normalizeGripQuadrant("bottom-center")).toBe("bottom-left");
    expect(normalizeGripQuadrant("top-center")).toBe("top-left");
  });

  it("accepts the British spelling too", () => {
    expect(normalizeGripQuadrant("bottom-centre")).toBe("bottom-left");
    expect(normalizeGripQuadrant("top-centre")).toBe("top-left");
  });

  it("tolerates case and surrounding whitespace", () => {
    expect(normalizeGripQuadrant("  Bottom-Center ")).toBe("bottom-left");
  });

  it("leaves a real quadrant alone", () => {
    for (const q of ["top-left", "top-right", "bottom-left", "bottom-right"]) {
      expect(normalizeGripQuadrant(q)).toBe(q);
    }
  });

  it("does not invent a quadrant for an answer it does not recognise", () => {
    expect(normalizeGripQuadrant("middle")).toBe("middle");
  });
});

describe("centred grips survive the whole describe path", () => {
  it("reports a centred grip as the no-flip side", async () => {
    const { client } = makeClient(
      JSON.stringify({
        itemType: "staff",
        category: "held-weapon",
        description: "A horned staff",
        gripQuadrant: "bottom-center",
      })
    );

    const result = await describeEquipment(client, jpegFile(), IMAGE_URL);
    expect(result.gripQuadrant).toBe("bottom-left");
  });

  it("offers the centre options in the prompt", async () => {
    const { client, subscribe } = makeClient(LONGSWORD);

    await describeEquipment(client, jpegFile(), IMAGE_URL);
    const prompt = inputOf(subscribe).prompt as string;
    expect(prompt).toContain("bottom-center");
    expect(prompt).toContain("top-center");
    // The model must be told not to guess, or it picks a side anyway.
    expect(prompt).toMatch(/do NOT guess left or right/i);
  });
});

describe("the invariant that makes centre-to-left safe", () => {
  it("has no right-hand grip target in any template", () => {
    // normalizeGripQuadrant sends a centred grip to the LEFT side precisely
    // because no template ever asks for a right one, which makes
    // calculateFlips return no horizontal flip. If someone adds a right-handed
    // template, that reasoning breaks and a centred grip starts getting
    // mirrored on a coin flip again — so fail here, loudly, with the reason.
    const targets = PROMPT_TEMPLATES.map((t) => t.gripTarget);
    expect(targets.length).toBeGreaterThan(0);
    expect(targets.filter((t) => t.includes("right"))).toEqual([]);
  });

  it("agrees with calculateFlips: a centred grip is never flipped", () => {
    const centred = normalizeGripQuadrant("bottom-center");
    for (const template of PROMPT_TEMPLATES) {
      const { flipH } = calculateFlips(
        "held-weapon",
        centred,
        template.gripTarget
      );
      expect(flipH, `template ${template.id} mirrored a centred grip`).toBe(
        false
      );
    }
  });
});

describe("matchItemKeywords", () => {
  it("prefers the specific term over the general one", () => {
    // Ordering is load-bearing: "longsword" must not be swallowed by "sword".
    expect(matchItemKeywords("a fine longsword")).toEqual({
      itemType: "longsword",
      category: "held-weapon",
    });
  });

  it("maps categories", () => {
    expect(matchItemKeywords("a kite shield")?.category).toBe("shield");
    expect(matchItemKeywords("a plate helmet")?.category).toBe("worn-head");
    expect(matchItemKeywords("leather boots")?.category).toBe("worn-feet");
    expect(matchItemKeywords("a gold ring")?.category).toBe("accessory");
  });

  it("is case-insensitive", () => {
    expect(matchItemKeywords("A GREATSWORD")?.itemType).toBe("greatsword");
  });

  it("returns null when nothing matches", () => {
    expect(matchItemKeywords("an unidentifiable object")).toBeNull();
  });

  it("only produces known categories", () => {
    for (const text of ["sword", "shield", "helm", "robe", "greaves", "amulet"]) {
      const match = matchItemKeywords(text);
      expect(EQUIPMENT_CATEGORIES).toContain(match!.category);
    }
  });
});

describe("analyzeCharacterFraming", () => {
  it.each(CHARACTER_FRAMINGS)("returns %s from parsed JSON", async (framing) => {
    const { client } = makeClient(JSON.stringify({ framing }));

    await expect(
      analyzeCharacterFraming(client, IMAGE_URL)
    ).resolves.toEqual({ framing });
  });

  it("does not flatten or re-upload the character", async () => {
    const { client, upload } = makeClient('{"framing":"full-body"}');

    await analyzeCharacterFraming(client, IMAGE_URL);

    expect(flattenOnWhite).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it.each([
    ["The image shows a full body visible character", "full-body"],
    ["This is a full-body framing shot", "full-body"],
    ["A close up of the face only", "close-up"],
    ["It appears to be a portrait composition", "portrait"],
  ])("falls back to keywords for %s", async (output, expected) => {
    const { client } = makeClient(output);

    await expect(analyzeCharacterFraming(client, IMAGE_URL)).resolves.toEqual({
      framing: expected,
    });
  });

  it("defaults to the least destructive crop for unrecognised text", async () => {
    const { client } = makeClient("I see a character in an image");

    await expect(analyzeCharacterFraming(client, IMAGE_URL)).resolves.toEqual({
      framing: DEFAULT_FRAMING,
    });
    expect(DEFAULT_FRAMING).toBe("upper-body");
  });
});
