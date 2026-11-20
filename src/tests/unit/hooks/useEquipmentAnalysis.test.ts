import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";

const { describeEquipment, makeThumbnail, getDimensions } = vi.hoisted(() => ({
  describeEquipment: vi.fn(),
  makeThumbnail: vi.fn(),
  getDimensions: vi.fn(),
}));

vi.mock("@/lib/analysis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/analysis")>()),
  describeEquipment,
}));
vi.mock("@/lib/canvas-ops", () => ({ makeThumbnail, getDimensions }));

import { useEquipmentAnalysis } from "@/hooks/useEquipmentAnalysis";

const LONGSWORD = {
  itemType: "longsword",
  category: "held-weapon" as const,
  description: "A gleaming steel longsword",
  gripQuadrant: "bottom-right",
};

function file() {
  return new File(["bytes"], "sword.png", { type: "image/png" });
}

/** Analysis runs on the user's fal key now, so the hook needs a client. */
const client = {
  subscribe: vi.fn(),
  storage: { upload: vi.fn() },
};

beforeEach(() => {
  vi.clearAllMocks();
  describeEquipment.mockResolvedValue(LONGSWORD);
  makeThumbnail.mockResolvedValue(new Blob(["thumb"], { type: "image/webp" }));
  getDimensions.mockResolvedValue({ width: 1024, height: 1024 });
});

describe("useEquipmentAnalysis", () => {
  it("starts with nothing identified", () => {
    const { result } = renderHook(() => useEquipmentAnalysis({ client }));

    expect(result.current.itemType).toBe("");
    expect(result.current.category).toBe("held-weapon");
    expect(result.current.gripQuadrant).toBe("bottom-left");
    expect(result.current.isAnalyzing).toBe(false);
  });

  it("records what the model identified", async () => {
    const { result } = renderHook(() => useEquipmentAnalysis({ client }));

    act(() => {
      result.current.accept("https://fal.media/a.png", "blob:a", file());
    });

    await waitFor(() => expect(result.current.itemType).toBe("longsword"));
    expect(result.current.category).toBe("held-weapon");
    expect(result.current.gripQuadrant).toBe("bottom-right");
    expect(result.current.description).toBe("A gleaming steel longsword");
    expect(result.current.url).toBe("https://fal.media/a.png");
  });

  it("passes the file and its URL to the analyser", async () => {
    // The file so transparency can be flattened locally, the URL so the common
    // case costs no extra upload.
    const { result } = renderHook(() => useEquipmentAnalysis({ client }));
    const sent = file();

    act(() => {
      result.current.accept("https://fal.media/a.png", "blob:a", sent);
    });

    await waitFor(() =>
      expect(describeEquipment).toHaveBeenCalledWith(
        client,
        sent,
        "https://fal.media/a.png"
      )
    );
  });

  it("does nothing without a key, since there is nothing to spend", async () => {
    const { result } = renderHook(() => useEquipmentAnalysis({ client: null }));

    act(() => {
      result.current.accept("https://fal.media/a.png", "blob:a", file());
    });

    await waitFor(() => expect(result.current.url).toBeTruthy());
    expect(describeEquipment).not.toHaveBeenCalled();
    expect(result.current.isAnalyzing).toBe(false);
  });

  it("flags that it is working", async () => {
    let release: (value: typeof LONGSWORD) => void = () => {};
    describeEquipment.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      })
    );

    const { result } = renderHook(() => useEquipmentAnalysis({ client }));
    act(() => {
      result.current.accept("https://fal.media/a.png", "blob:a", file());
    });

    await waitFor(() => expect(result.current.isAnalyzing).toBe(true));
    await act(async () => release(LONGSWORD));
    expect(result.current.isAnalyzing).toBe(false);
  });

  it("reports a failed analysis without blocking a manual correction", async () => {
    const onError = vi.fn();
    describeEquipment.mockRejectedValue(new Error("503"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const { result } = renderHook(() => useEquipmentAnalysis({ client, onError }));
    act(() => {
      result.current.accept("https://fal.media/a.png", "blob:a", file());
    });

    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith(
        expect.stringMatching(/pick the item type/i)
      )
    );
    expect(result.current.isAnalyzing).toBe(false);
  });

  it("makes a thumbnail for the gallery", async () => {
    const { result } = renderHook(() => useEquipmentAnalysis({ client }));

    act(() => {
      result.current.accept("https://fal.media/a.png", "blob:a", file());
    });

    await waitFor(() => expect(result.current.thumbnail).toBeInstanceOf(Blob));
  });

  it("survives a thumbnail failure", async () => {
    makeThumbnail.mockRejectedValue(new Error("decode failed"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const { result } = renderHook(() => useEquipmentAnalysis({ client }));
    act(() => {
      result.current.accept("https://fal.media/a.png", "blob:a", file());
    });

    await waitFor(() => expect(result.current.itemType).toBe("longsword"));
    expect(result.current.thumbnail).toBeNull();
  });

  // ── Manual corrections ──

  it("announces a corrected item type", async () => {
    const onItemChanged = vi.fn();
    const { result } = renderHook(() =>
      useEquipmentAnalysis({ client, onItemChanged })
    );

    act(() => result.current.changeItemType("dagger"));

    expect(result.current.itemType).toBe("dagger");
    expect(onItemChanged).toHaveBeenCalledWith("dagger", "held-weapon");
  });

  it("keeps the item type when the new category still offers it", async () => {
    const { result } = renderHook(() => useEquipmentAnalysis({ client }));

    act(() => result.current.changeItemType("kite shield"));
    act(() => result.current.changeCategory("shield"));

    expect(result.current.category).toBe("shield");
    expect(result.current.itemType).toBe("kite shield");
  });

  it("swaps in a valid item type when the category no longer offers it", async () => {
    const { result } = renderHook(() => useEquipmentAnalysis({ client }));

    act(() => result.current.changeItemType("longsword"));
    act(() => result.current.changeCategory("worn-head"));

    expect(result.current.itemType).not.toBe("longsword");
    expect(result.current.itemType).toBeTruthy();
  });

  it("announces the item that survived a category change", async () => {
    const onItemChanged = vi.fn();
    const { result } = renderHook(() =>
      useEquipmentAnalysis({ client, onItemChanged })
    );

    act(() => result.current.changeCategory("shield"));

    const [item, category] = onItemChanged.mock.lastCall!;
    expect(category).toBe("shield");
    expect(item).toBe(result.current.itemType);
  });

  // ── Clearing ──

  it("clear drops the image and the analysis together", async () => {
    const { result } = renderHook(() => useEquipmentAnalysis({ client }));

    act(() => {
      result.current.accept("https://fal.media/a.png", "blob:a", file());
    });
    await waitFor(() => expect(result.current.itemType).toBe("longsword"));

    act(() => result.current.clear());

    expect(result.current.url).toBe("");
    expect(result.current.preview).toBe("");
    expect(result.current.thumbnail).toBeNull();
    expect(result.current.itemType).toBe("");
    expect(result.current.description).toBe("");
  });

  it("a second upload does not inherit the first one's analysis", async () => {
    const { result } = renderHook(() => useEquipmentAnalysis({ client }));

    act(() => {
      result.current.accept("https://fal.media/a.png", "blob:a", file());
    });
    await waitFor(() => expect(result.current.itemType).toBe("longsword"));

    let pending: (value: typeof LONGSWORD) => void = () => {};
    describeEquipment.mockReturnValue(
      new Promise((resolve) => {
        pending = resolve;
      })
    );

    act(() => {
      result.current.accept("https://fal.media/b.png", "blob:b", file());
    });

    // Stale answer cleared while the new one is in flight.
    await waitFor(() => expect(result.current.itemType).toBe(""));
    await act(async () => pending(LONGSWORD));
  });
});
