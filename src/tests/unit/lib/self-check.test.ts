import { describe, it, expect, vi } from "vitest";
import {
  checkResult,
  issuesFrom,
  CLEAN,
  type ResultIssue,
} from "@/lib/self-check";
import { VISION_ENDPOINT, type AnalysisClient } from "@/lib/analysis";

const IMAGE_URL = "https://v3.fal.media/files/result.png";

function makeClient(output: string) {
  const subscribe = vi.fn(async () => ({ data: { output } }));
  const client = {
    subscribe,
    storage: { upload: vi.fn(async () => "https://fal.media/u.png") },
  } as unknown as AnalysisClient;
  return { client, subscribe };
}

const kinds = (issues: ResultIssue[]) => issues.map((i) => i.kind);

describe("issuesFrom", () => {
  it("finds nothing wrong with a clean report", () => {
    expect(
      issuesFrom(
        {
          itemCount: 1,
          faceVisible: true,
          handsLookRight: true,
          itemLooksComplete: true,
        },
        "longsword"
      )
    ).toEqual([]);
  });

  it("flags a duplicated weapon, and says how many", () => {
    // The failure that motivated this: a mirrored bow forge came back with
    // two bows, and nothing in the pipeline noticed.
    const issues = issuesFrom({ itemCount: 2 }, "longbow");
    expect(kinds(issues)).toEqual(["duplicate"]);
    expect(issues[0].message).toContain("2 longbows");
  });

  it("flags a weapon that never appeared", () => {
    expect(kinds(issuesFrom({ itemCount: 0 }, "axe"))).toEqual(["missing"]);
  });

  it("flags a hidden face and malformed hands separately", () => {
    const issues = issuesFrom(
      { itemCount: 1, faceVisible: false, handsLookRight: false },
      "mace"
    );
    expect(kinds(issues)).toEqual(["face-hidden", "hands"]);
  });

  it("flags an incomplete item", () => {
    // A crossbow came back as a rifle stock with its prod missing.
    expect(
      kinds(issuesFrom({ itemCount: 1, itemLooksComplete: false }, "crossbow"))
    ).toEqual(["wrong-item"]);
  });

  /**
   * The quiet half of the contract. A warning that fires on good pictures is
   * worse than no warning at all, because people stop reading it — so
   * anything the model did not clearly assert is treated as no complaint.
   */
  it("stays silent when a field is missing", () => {
    expect(issuesFrom({ itemCount: 1 }, "sword")).toEqual([]);
  });

  it("stays silent when a boolean comes back as something else", () => {
    expect(
      issuesFrom(
        { itemCount: 1, faceVisible: "yes", handsLookRight: null },
        "sword"
      )
    ).toEqual([]);
  });

  it("stays silent when the count is unparseable", () => {
    expect(issuesFrom({ itemCount: "a few" }, "sword")).toEqual([]);
  });

  it("accepts a numeric count sent as a string", () => {
    expect(kinds(issuesFrom({ itemCount: "2" }, "sword"))).toEqual([
      "duplicate",
    ]);
  });
});

describe("checkResult", () => {
  it("asks the vision router about the finished image", async () => {
    const { client, subscribe } = makeClient('{"itemCount":1}');
    await checkResult(client, IMAGE_URL, {
      itemType: "longsword",
      category: "held-weapon",
    });

    const [endpoint, options] = subscribe.mock.calls[0] as unknown as [
      string,
      { input: { prompt: string; image_url: string } },
    ];
    expect(endpoint).toBe(VISION_ENDPOINT);
    expect(options.input.image_url).toBe(IMAGE_URL);
    expect(options.input.prompt).toContain("longsword");
  });

  it("reports a clean image as checked with no issues", async () => {
    const { client } = makeClient(
      '{"itemCount":1,"faceVisible":true,"handsLookRight":true,"itemLooksComplete":true}'
    );
    await expect(
      checkResult(client, IMAGE_URL, {
        itemType: "axe",
        category: "held-weapon",
      })
    ).resolves.toEqual(CLEAN);
  });

  it("parses a response wrapped in markdown fences", async () => {
    const { client } = makeClient('```json\n{"itemCount":3}\n```');
    const result = await checkResult(client, IMAGE_URL, {
      itemType: "dagger",
      category: "held-weapon",
    });
    expect(kinds(result.issues)).toEqual(["duplicate"]);
  });

  /**
   * `checked: false` is distinct from "no issues". The forge shows the image
   * either way, but conflating the two would let a silently broken inspector
   * read as a clean bill of health forever.
   */
  it("reports not-checked when the router answers in prose", async () => {
    const { client } = makeClient("The image looks good to me!");
    await expect(
      checkResult(client, IMAGE_URL, {
        itemType: "axe",
        category: "held-weapon",
      })
    ).resolves.toEqual({ issues: [], checked: false });
  });

  it("reports not-checked rather than throwing when the call fails", async () => {
    // Never take the image away over a failed second opinion — the user has
    // already paid for it.
    const client = {
      subscribe: vi.fn(async () => {
        throw new Error("rate limited");
      }),
      storage: { upload: vi.fn() },
    } as unknown as AnalysisClient;

    await expect(
      checkResult(client, IMAGE_URL, {
        itemType: "axe",
        category: "held-weapon",
      })
    ).resolves.toEqual({ issues: [], checked: false });
  });

  /**
   * The inspection runs after the image exists and has been billed, so it is
   * never allowed to withhold it. Found the hard way: when fal's vision queue
   * backed up, finished generations sat unreturned behind a grading call that
   * never came back, and the forge simply hung.
   */
  it("gives up rather than holding a finished image hostage", async () => {
    const client = {
      subscribe: vi.fn(() => new Promise(() => {})), // never settles
      storage: { upload: vi.fn() },
    } as unknown as AnalysisClient;

    const result = await checkResult(
      client,
      IMAGE_URL,
      { itemType: "axe", category: "held-weapon" },
      20
    );
    expect(result).toEqual({ issues: [], checked: false });
  });

  it("still grades normally when the call answers in time", async () => {
    const { client } = makeClient('{"itemCount":2}');
    const result = await checkResult(
      client,
      IMAGE_URL,
      { itemType: "axe", category: "held-weapon" },
      5_000
    );
    expect(kinds(result.issues)).toEqual(["duplicate"]);
  });

  it("only mentions holding for items that are held", async () => {
    const { client, subscribe } = makeClient('{"itemCount":1}');
    await checkResult(client, IMAGE_URL, {
      itemType: "plate helmet",
      category: "worn-head",
    });
    const [, options] = subscribe.mock.calls[0] as unknown as [
      string,
      { input: { prompt: string } },
    ];
    expect(options.input.prompt).not.toContain("meant to be held");
  });
});
