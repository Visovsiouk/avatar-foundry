import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Mock fal before importing route
vi.mock("@/lib/fal", () => ({
  fal: {
    subscribe: vi.fn(),
    storage: { upload: vi.fn() },
    config: vi.fn(),
  },
}));

// Mock sharp before importing route
vi.mock("sharp", () => {
  const instance = {
    metadata: vi.fn().mockResolvedValue({ hasAlpha: false }),
    flatten: vi.fn().mockReturnThis(),
    png: vi.fn().mockReturnThis(),
    toBuffer: vi.fn().mockResolvedValue(Buffer.from("img")),
  };
  return { default: vi.fn().mockReturnValue(instance) };
});

// Mock global fetch for flattenTransparency
vi.stubGlobal(
  "fetch",
  vi.fn().mockResolvedValue({
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
  })
);

import { POST } from "@/app/api/describe/route";
import { fal } from "@/lib/fal";

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/describe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function mockVLMOutput(output: string) {
  vi.mocked(fal.subscribe).mockResolvedValue({
    data: { output },
    requestId: "req-describe-123",
  });
}

describe("POST /api/describe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Re-stub fetch after restoreAllMocks in setup.ts
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
      })
    );
  });

  it("returns 400 when no imageUrl is provided", async () => {
    const request = makeRequest({});
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({ error: "Image URL is required" });
  });

  it("returns correct fields when VLM returns valid JSON", async () => {
    mockVLMOutput(
      JSON.stringify({
        itemType: "longsword",
        category: "held-weapon",
        description: "A gleaming steel longsword with a gold crossguard",
        gripQuadrant: "bottom-right",
      })
    );

    const request = makeRequest({ imageUrl: "https://example.com/sword.png" });
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      itemType: "longsword",
      category: "held-weapon",
      description: "A gleaming steel longsword with a gold crossguard",
      gripQuadrant: "bottom-right",
    });
  });

  it("parses VLM response wrapped in markdown code fences", async () => {
    mockVLMOutput(
      '```json\n{"itemType":"battle axe","category":"held-weapon","description":"A heavy double-headed battle axe","gripQuadrant":"bottom-left"}\n```'
    );

    const request = makeRequest({ imageUrl: "https://example.com/axe.png" });
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      itemType: "battle axe",
      category: "held-weapon",
      description: "A heavy double-headed battle axe",
      gripQuadrant: "bottom-left",
    });
  });

  it("falls back to keyword matching when VLM returns prose with 'sword'", async () => {
    mockVLMOutput(
      "This appears to be a long sword with ornate decorations and a jeweled hilt."
    );

    const request = makeRequest({ imageUrl: "https://example.com/item.png" });
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.itemType).toBe("sword");
    expect(body.category).toBe("held-weapon");
  });

  it("falls back to 'shield' category when VLM returns prose with 'shield'", async () => {
    mockVLMOutput(
      "A round wooden shield with iron bands and a central boss."
    );

    const request = makeRequest({ imageUrl: "https://example.com/item.png" });
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.itemType).toBe("shield");
    expect(body.category).toBe("shield");
  });

  it("falls back to 'worn-head' category when VLM returns prose with 'helmet'", async () => {
    mockVLMOutput(
      "A full plate helmet with a visor and feathered crest."
    );

    const request = makeRequest({ imageUrl: "https://example.com/item.png" });
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.itemType).toBe("helmet");
    expect(body.category).toBe("worn-head");
  });

  it("defaults gripQuadrant to 'bottom-left' in fallback mode", async () => {
    mockVLMOutput("A glowing magical staff with runes etched along the shaft.");

    const request = makeRequest({ imageUrl: "https://example.com/item.png" });
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.gripQuadrant).toBe("bottom-left");
  });

  it("returns 500 when fal.subscribe throws", async () => {
    vi.mocked(fal.subscribe).mockRejectedValue(
      new Error("VLM service unavailable")
    );

    const request = makeRequest({ imageUrl: "https://example.com/item.png" });
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({ error: "VLM service unavailable" });
  });
});
