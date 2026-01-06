import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/fal", () => ({
  fal: {
    subscribe: vi.fn(),
    storage: { upload: vi.fn() },
    config: vi.fn(),
  },
}));

import { POST } from "@/app/api/upload/route";
import { fal } from "@/lib/fal";

function makeFormRequest(file?: File) {
  const formData = new FormData();
  if (file) formData.append("file", file);
  // Use a mock request to avoid NextRequest constructor issues with FormData in jsdom
  return {
    formData: () => Promise.resolve(formData),
  } as unknown as NextRequest;
}

describe("POST /api/upload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with url when file is provided and upload succeeds", async () => {
    vi.mocked(fal.storage.upload).mockResolvedValue(
      "https://fal.media/files/uploaded-image.png"
    );

    const file = new File(["image-data"], "test.png", { type: "image/png" });
    const request = makeFormRequest(file);
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ url: "https://fal.media/files/uploaded-image.png" });
    expect(fal.storage.upload).toHaveBeenCalledOnce();
    expect(fal.storage.upload).toHaveBeenCalledWith(expect.any(File));
  });

  it("returns 400 with error when no file is provided", async () => {
    const request = makeFormRequest(); // no file
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({ error: "No file provided" });
    expect(fal.storage.upload).not.toHaveBeenCalled();
  });

  it("returns 500 when fal.storage.upload throws", async () => {
    vi.mocked(fal.storage.upload).mockRejectedValue(
      new Error("Storage service unavailable")
    );

    const file = new File(["image-data"], "test.png", { type: "image/png" });
    const request = makeFormRequest(file);
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({ error: "Storage service unavailable" });
  });
});
