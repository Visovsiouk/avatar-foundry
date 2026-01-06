import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/fal", () => ({
  fal: {
    subscribe: vi.fn(),
    storage: { upload: vi.fn() },
    config: vi.fn(),
  },
}));

import { POST } from "@/app/api/analyze-character/route";
import { fal } from "@/lib/fal";

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/analyze-character", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/analyze-character", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 when no imageUrl", async () => {
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe("Image URL is required");
  });

  it("returns framing from parsed VLM JSON response", async () => {
    vi.mocked(fal.subscribe).mockResolvedValue({
      data: { output: '{"framing":"full-body"}' },
      requestId: "req-1",
    } as any);

    const res = await POST(makeRequest({ imageUrl: "https://fal.media/test.png" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.framing).toBe("full-body");
  });

  it("parses portrait framing", async () => {
    vi.mocked(fal.subscribe).mockResolvedValue({
      data: { output: '{"framing":"portrait"}' },
      requestId: "req-2",
    } as any);

    const res = await POST(makeRequest({ imageUrl: "https://fal.media/test.png" }));
    const json = await res.json();
    expect(json.framing).toBe("portrait");
  });

  it("parses close-up framing", async () => {
    vi.mocked(fal.subscribe).mockResolvedValue({
      data: { output: '{"framing":"close-up"}' },
      requestId: "req-3",
    } as any);

    const res = await POST(makeRequest({ imageUrl: "https://fal.media/test.png" }));
    const json = await res.json();
    expect(json.framing).toBe("close-up");
  });

  it("parses upper-body framing", async () => {
    vi.mocked(fal.subscribe).mockResolvedValue({
      data: { output: '{"framing":"upper-body"}' },
      requestId: "req-4",
    } as any);

    const res = await POST(makeRequest({ imageUrl: "https://fal.media/test.png" }));
    const json = await res.json();
    expect(json.framing).toBe("upper-body");
  });

  describe("fallback keyword detection", () => {
    it("detects 'full body' keyword → full-body", async () => {
      vi.mocked(fal.subscribe).mockResolvedValue({
        data: { output: "The image shows a full body visible character" },
        requestId: "req-5",
      } as any);

      const res = await POST(makeRequest({ imageUrl: "https://fal.media/test.png" }));
      const json = await res.json();
      expect(json.framing).toBe("full-body");
    });

    it("detects 'full-body' keyword", async () => {
      vi.mocked(fal.subscribe).mockResolvedValue({
        data: { output: "This is a full-body framing shot" },
        requestId: "req-6",
      } as any);

      const res = await POST(makeRequest({ imageUrl: "https://fal.media/test.png" }));
      const json = await res.json();
      expect(json.framing).toBe("full-body");
    });

    it("detects 'close up' keyword → close-up", async () => {
      vi.mocked(fal.subscribe).mockResolvedValue({
        data: { output: "A close up of the face only" },
        requestId: "req-7",
      } as any);

      const res = await POST(makeRequest({ imageUrl: "https://fal.media/test.png" }));
      const json = await res.json();
      expect(json.framing).toBe("close-up");
    });

    it("detects 'portrait' keyword", async () => {
      vi.mocked(fal.subscribe).mockResolvedValue({
        data: { output: "It appears to be a portrait composition" },
        requestId: "req-8",
      } as any);

      const res = await POST(makeRequest({ imageUrl: "https://fal.media/test.png" }));
      const json = await res.json();
      expect(json.framing).toBe("portrait");
    });

    it("defaults to upper-body for unrecognized text", async () => {
      vi.mocked(fal.subscribe).mockResolvedValue({
        data: { output: "I see a character in an image" },
        requestId: "req-9",
      } as any);

      const res = await POST(makeRequest({ imageUrl: "https://fal.media/test.png" }));
      const json = await res.json();
      expect(json.framing).toBe("upper-body");
    });
  });

  it("returns 500 when fal.subscribe throws", async () => {
    vi.mocked(fal.subscribe).mockRejectedValue(new Error("VLM failed"));

    const res = await POST(makeRequest({ imageUrl: "https://fal.media/test.png" }));
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toBe("VLM failed");
  });
});
