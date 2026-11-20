import { describe, it, expect, vi, afterEach } from "vitest";
import {
  loadSampleFile,
  loadSamplePair,
  hasExamples,
  FORGE_EXAMPLES,
  SAMPLE_PAIR,
  type SamplePair,
} from "@/lib/examples";

const PAIR: SamplePair = {
  label: "knight + sword",
  character: { path: "/samples/knight.png", filename: "knight.png" },
  equipment: { path: "/samples/sword.png", filename: "sword.png" },
};

function mockFetchOk(type = "image/png") {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    blob: async () => new Blob([new Uint8Array([1, 2, 3])], { type }),
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

/**
 * Both features ship switched off. These assertions exist so that turning them
 * on is a deliberate act with a failing test to update, rather than something
 * that drifts in half-finished.
 */
describe("shipped state", () => {
  it("has no examples until someone adds artwork", () => {
    expect(FORGE_EXAMPLES).toEqual([]);
    expect(hasExamples()).toBe(false);
  });

  it("has no sample pair until someone adds one", () => {
    expect(SAMPLE_PAIR).toBeNull();
  });
});

describe("loadSampleFile", () => {
  it("fetches a bundled image as a File, so it can take the normal upload path", async () => {
    const fetchMock = mockFetchOk();

    const file = await loadSampleFile("/samples/knight.png", "knight.png");

    expect(fetchMock).toHaveBeenCalledWith("/samples/knight.png");
    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe("knight.png");
    expect(file.type).toBe("image/png");
  });

  it("defaults the type when the server sends none", async () => {
    mockFetchOk("");
    const file = await loadSampleFile("/samples/knight.png", "knight.png");
    expect(file.type).toBe("image/png");
  });

  it("says plainly when the sample is missing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 404 }))
    );

    await expect(
      loadSampleFile("/samples/absent.png", "absent.png")
    ).rejects.toThrow(/missing \(HTTP 404\)/);
  });
});

describe("loadSamplePair", () => {
  it("loads both halves", async () => {
    const fetchMock = mockFetchOk();

    const { character, equipment } = await loadSamplePair(PAIR);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(character.name).toBe("knight.png");
    expect(equipment.name).toBe("sword.png");
  });

  it("fails as a pair rather than loading half a forge", async () => {
    let call = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        call++;
        if (call === 2) return { ok: false, status: 404 };
        return {
          ok: true,
          status: 200,
          blob: async () => new Blob([new Uint8Array([1])], { type: "image/png" }),
        };
      })
    );

    await expect(loadSamplePair(PAIR)).rejects.toThrow(/missing/);
  });
});
