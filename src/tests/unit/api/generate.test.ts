import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Mock fal
vi.mock("@/lib/fal", () => ({
  fal: {
    subscribe: vi.fn(),
    storage: { upload: vi.fn().mockResolvedValue("https://fal.media/uploaded.png") },
    config: vi.fn(),
  },
}));

// Mock sharp
vi.mock("sharp", () => {
  const instance = {
    metadata: vi.fn().mockResolvedValue({ width: 1024, height: 1024 }),
    flop: vi.fn().mockReturnThis(),
    flip: vi.fn().mockReturnThis(),
    extract: vi.fn().mockReturnThis(),
    png: vi.fn().mockReturnThis(),
    toBuffer: vi.fn().mockResolvedValue(Buffer.from("mock-image")),
  };
  return { default: vi.fn().mockReturnValue(instance) };
});

// Mock fs
vi.mock("fs", () => ({
  existsSync: vi.fn().mockReturnValue(false),
  readFileSync: vi.fn().mockReturnValue(Buffer.from("pose-data")),
}));

// Mock global fetch
vi.stubGlobal(
  "fetch",
  vi.fn().mockResolvedValue({
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
  })
);

import { POST } from "@/app/api/generate/route";
import { fal } from "@/lib/fal";

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const BASE_BODY = {
  characterImageUrl: "https://fal.media/character.png",
  prompt: "Hold the sword in right hand",
};

describe("POST /api/generate", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default successful response
    vi.mocked(fal.subscribe).mockResolvedValue({
      data: { images: [{ url: "https://fal.media/result.png" }] },
      requestId: "req-123",
    } as any);

    vi.mocked(fal.storage.upload).mockResolvedValue(
      "https://fal.media/uploaded.png" as any
    );
  });

  // ── Validation ──

  it("returns 400 when missing characterImageUrl", async () => {
    const res = await POST(makeRequest({ prompt: "test" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe("Character image is required");
  });

  it("returns 400 when missing prompt", async () => {
    const res = await POST(
      makeRequest({ characterImageUrl: "https://fal.media/char.png" })
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe("Prompt is required");
  });

  // ── Model mapping ──

  it("maps flux2-pro-edit to fal-ai/flux-2-pro/edit", async () => {
    await POST(makeRequest({ ...BASE_BODY, model: "flux2-pro-edit" }));
    expect(fal.subscribe).toHaveBeenCalledWith(
      "fal-ai/flux-2-pro/edit",
      expect.any(Object)
    );
  });

  it("maps flux2-dev-edit to fal-ai/flux-2/edit", async () => {
    await POST(makeRequest({ ...BASE_BODY, model: "flux2-dev-edit" }));
    expect(fal.subscribe).toHaveBeenCalledWith(
      "fal-ai/flux-2/edit",
      expect.any(Object)
    );
  });

  it("maps flux2-flex-edit to fal-ai/flux-2-flex/edit", async () => {
    await POST(makeRequest({ ...BASE_BODY, model: "flux2-flex-edit" }));
    expect(fal.subscribe).toHaveBeenCalledWith(
      "fal-ai/flux-2-flex/edit",
      expect.any(Object)
    );
  });

  it("defaults unknown model to fal-ai/flux-2-pro/edit", async () => {
    await POST(makeRequest({ ...BASE_BODY, model: "unknown-model" }));
    expect(fal.subscribe).toHaveBeenCalledWith(
      "fal-ai/flux-2-pro/edit",
      expect.any(Object)
    );
  });

  // ── Aspect ratio / image size ──

  it("uses correct size for 2:3 aspect ratio", async () => {
    await POST(makeRequest({ ...BASE_BODY, aspectRatio: "2:3" }));
    const call = vi.mocked(fal.subscribe).mock.calls[0];
    const input = (call[1] as any).input;
    expect(input.image_size).toEqual({ width: 682, height: 1024 });
  });

  it("uses correct size for 16:9 aspect ratio", async () => {
    await POST(makeRequest({ ...BASE_BODY, aspectRatio: "16:9" }));
    const call = vi.mocked(fal.subscribe).mock.calls[0];
    const input = (call[1] as any).input;
    expect(input.image_size).toEqual({ width: 1024, height: 576 });
  });

  it("defaults to 1:1 for unknown aspect ratio", async () => {
    await POST(makeRequest({ ...BASE_BODY, aspectRatio: "unknown" }));
    const call = vi.mocked(fal.subscribe).mock.calls[0];
    const input = (call[1] as any).input;
    expect(input.image_size).toEqual({ width: 1024, height: 1024 });
  });

  // ── Success response ──

  it("returns imageUrl, requestId, and model on success", async () => {
    const res = await POST(makeRequest(BASE_BODY));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.imageUrl).toBe("https://fal.media/result.png");
    expect(json.requestId).toBe("req-123");
    expect(json.model).toBe("fal-ai/flux-2-pro/edit");
  });

  it("handles alternate response format (data.image.url)", async () => {
    vi.mocked(fal.subscribe).mockResolvedValue({
      data: { image: { url: "https://fal.media/alt-result.png" } },
      requestId: "req-456",
    } as any);

    const res = await POST(makeRequest(BASE_BODY));
    const json = await res.json();
    expect(json.imageUrl).toBe("https://fal.media/alt-result.png");
  });

  // ── Image URLs construction ──

  it("sends only character URL when no equipment", async () => {
    await POST(makeRequest(BASE_BODY));
    const call = vi.mocked(fal.subscribe).mock.calls[0];
    const input = (call[1] as any).input;
    expect(input.image_urls).toHaveLength(1);
    expect(input.image_urls[0]).toBe("https://fal.media/character.png");
  });

  it("sends character + equipment URLs when equipment provided", async () => {
    await POST(
      makeRequest({
        ...BASE_BODY,
        equipmentImageUrl: "https://fal.media/sword.png",
        category: "worn-head",
        gripTarget: "none",
      })
    );
    const call = vi.mocked(fal.subscribe).mock.calls[0];
    const input = (call[1] as any).input;
    expect(input.image_urls).toHaveLength(2);
  });

  // ── Prompt construction ──

  it("includes equipment description in prompt when provided", async () => {
    await POST(
      makeRequest({
        ...BASE_BODY,
        equipmentImageUrl: "https://fal.media/sword.png",
        equipmentDescription: "A golden longsword",
        category: "worn-head",
        gripTarget: "none",
      })
    );
    const call = vi.mocked(fal.subscribe).mock.calls[0];
    const input = (call[1] as any).input;
    expect(input.prompt).toContain("A golden longsword");
  });

  it("preserves art style instruction in prompt without equipment", async () => {
    await POST(makeRequest(BASE_BODY));
    const call = vi.mocked(fal.subscribe).mock.calls[0];
    const input = (call[1] as any).input;
    expect(input.prompt).toContain("Preserve the art style");
  });

  // ── Error handling ──

  it("returns 500 when fal.subscribe throws", async () => {
    vi.mocked(fal.subscribe).mockRejectedValue(new Error("API quota exceeded"));

    const res = await POST(makeRequest(BASE_BODY));
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toBe("API quota exceeded");
  });

  it("returns 500 when no image in response", async () => {
    vi.mocked(fal.subscribe).mockResolvedValue({
      data: { other: "stuff" },
      requestId: "req-bad",
    } as any);

    const res = await POST(makeRequest(BASE_BODY));
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toBe("No image generated.");
  });
});
