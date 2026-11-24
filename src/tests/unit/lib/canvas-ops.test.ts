import { describe, it, expect, vi, afterEach } from "vitest";
import {
  cropRatioForFraming,
  fitToLongEdge,
  getDimensions,
  flipImage,
  rotateQuarterTurn,
  cropTop,
  flattenOnWhite,
  hasTransparency,
  resizeToLongEdge,
  makeThumbnail,
  THUMBNAIL_LONG_EDGE,
} from "@/lib/canvas-ops";

/**
 * jsdom ships no canvas implementation, so these tests assert the *geometry*
 * handed to the 2D context — the same thing the sharp-path tests asserted when
 * they checked `.extract({ left: 0, top: 0, ... })` against a mock. Pixel
 * correctness is verified by comparing a real forge, per the Phase 2 gate.
 */
function installFakeCanvas({
  width,
  height,
  /** Per-pixel alpha, for the transparency probe. Omitted means fully opaque. */
  alphas,
}: {
  width: number;
  height: number;
  alphas?: number[];
}) {
  const ops: { op: string; args: number[] }[] = [];
  const sizes: { width: number; height: number }[] = [];
  const ctx = {
    fillStyle: "",
    translate: (...args: number[]) => ops.push({ op: "translate", args }),
    scale: (...args: number[]) => ops.push({ op: "scale", args }),
    rotate: (...args: number[]) => ops.push({ op: "rotate", args }),
    fillRect: (...args: number[]) => ops.push({ op: "fillRect", args }),
    drawImage: (_img: unknown, ...args: number[]) =>
      ops.push({ op: "drawImage", args }),
    getImageData: (_x: number, _y: number, w: number, h: number) => {
      ops.push({ op: "getImageData", args: [_x, _y, w, h] });
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        data[i * 4 + 3] = alphas?.[i] ?? 255;
      }
      return { data };
    },
  };

  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  const originalToBlob = HTMLCanvasElement.prototype.toBlob;

  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    // Record the canvas size at the moment a context is taken — that is the
    // output dimension the op decided on.
    sizes.push({ width: this.width, height: this.height });
    return ctx as unknown as CanvasRenderingContext2D;
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;

  const encodings: { type?: string; quality?: number }[] = [];
  HTMLCanvasElement.prototype.toBlob = function (
    callback: BlobCallback,
    type?: string,
    quality?: number
  ) {
    encodings.push({ type, quality });
    callback(new Blob(["fake-image"], { type: type ?? "image/png" }));
  } as typeof HTMLCanvasElement.prototype.toBlob;

  const close = vi.fn();
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ width, height, close }))
  );

  return {
    ops,
    sizes,
    ctx,
    close,
    encodings,
    restore() {
      HTMLCanvasElement.prototype.getContext = originalGetContext;
      HTMLCanvasElement.prototype.toBlob = originalToBlob;
    },
  };
}

const sourceBlob = () => new Blob(["source"], { type: "image/png" });

let fake: ReturnType<typeof installFakeCanvas> | null = null;

afterEach(() => {
  fake?.restore();
  fake = null;
  vi.unstubAllGlobals();
});

// ── Pure: crop ratio by framing (was an if-chain in the generate route) ──

describe("cropRatioForFraming", () => {
  it.each([
    ["full-body", 1.0],
    ["upper-body", 0.55],
    ["portrait", 0.35],
    ["close-up", 0.2],
  ])("maps %s to %s", (framing, expected) => {
    expect(cropRatioForFraming(framing)).toBe(expected);
  });

  it("falls back to the full image for an unknown framing", () => {
    expect(cropRatioForFraming("whatever")).toBe(1.0);
  });
});

// ── Pure: long-edge fit ──

describe("fitToLongEdge", () => {
  it("scales a landscape image by its width", () => {
    expect(fitToLongEdge(1024, 768, 512)).toEqual({ width: 512, height: 384 });
  });

  it("scales a portrait image by its height", () => {
    expect(fitToLongEdge(768, 1024, 512)).toEqual({ width: 384, height: 512 });
  });

  it("never upscales a smaller image", () => {
    expect(fitToLongEdge(200, 100, 512)).toEqual({ width: 200, height: 100 });
  });

  it("leaves an exactly-sized image alone", () => {
    expect(fitToLongEdge(512, 512, 512)).toEqual({ width: 512, height: 512 });
  });

  it("never rounds an edge down to zero", () => {
    expect(fitToLongEdge(1000, 1, 10)).toEqual({ width: 10, height: 1 });
  });
});

// ── dimensions (was sharp metadata) ──

describe("getDimensions", () => {
  it("reports the bitmap size and releases the bitmap", async () => {
    fake = installFakeCanvas({ width: 1024, height: 768 });
    await expect(getDimensions(sourceBlob())).resolves.toEqual({
      width: 1024,
      height: 768,
    });
    expect(fake.close).toHaveBeenCalledOnce();
  });
});

// ── flip (was sharp flop/flip) ──

describe("rotateQuarterTurn", () => {
  /**
   * The output canvas must have width and height swapped. Getting that wrong
   * does not throw — it crops the rotated image to the original box and loses
   * the ends of a long weapon, which is exactly the thing being rescued.
   */
  it("swaps the canvas dimensions", async () => {
    fake = installFakeCanvas({ width: 800, height: 600 });
    await rotateQuarterTurn(sourceBlob(), "cw");
    expect(fake.sizes[0]).toEqual({ width: 600, height: 800 });
  });

  it("translates by the new width before turning clockwise", async () => {
    fake = installFakeCanvas({ width: 800, height: 600 });
    await rotateQuarterTurn(sourceBlob(), "cw");
    expect(fake.ops).toEqual([
      { op: "translate", args: [600, 0] },
      { op: "rotate", args: [Math.PI / 2] },
      { op: "drawImage", args: [0, 0] },
    ]);
  });

  it("translates by the new height before turning anticlockwise", async () => {
    fake = installFakeCanvas({ width: 800, height: 600 });
    await rotateQuarterTurn(sourceBlob(), "ccw");
    expect(fake.ops).toEqual([
      { op: "translate", args: [0, 800] },
      { op: "rotate", args: [-Math.PI / 2] },
      { op: "drawImage", args: [0, 0] },
    ]);
  });

  it("emits a PNG", async () => {
    fake = installFakeCanvas({ width: 10, height: 10 });
    const out = await rotateQuarterTurn(sourceBlob(), "cw");
    expect(out.type).toBe("image/png");
  });
});

describe("flipImage", () => {
  it("returns the original blob untouched when no flip is needed", async () => {
    fake = installFakeCanvas({ width: 100, height: 100 });
    const input = sourceBlob();
    const output = await flipImage(input, { flipH: false, flipV: false });
    expect(output).toBe(input);
    expect(fake.ops).toHaveLength(0);
  });

  it("mirrors horizontally for flipH (sharp flop)", async () => {
    fake = installFakeCanvas({ width: 800, height: 600 });
    await flipImage(sourceBlob(), { flipH: true, flipV: false });
    expect(fake.ops).toEqual([
      { op: "translate", args: [800, 0] },
      { op: "scale", args: [-1, 1] },
      { op: "drawImage", args: [0, 0] },
    ]);
  });

  it("mirrors vertically for flipV (sharp flip)", async () => {
    fake = installFakeCanvas({ width: 800, height: 600 });
    await flipImage(sourceBlob(), { flipH: false, flipV: true });
    expect(fake.ops).toEqual([
      { op: "translate", args: [0, 600] },
      { op: "scale", args: [1, -1] },
      { op: "drawImage", args: [0, 0] },
    ]);
  });

  it("mirrors both axes when both flips are requested", async () => {
    fake = installFakeCanvas({ width: 800, height: 600 });
    await flipImage(sourceBlob(), { flipH: true, flipV: true });
    expect(fake.ops).toEqual([
      { op: "translate", args: [800, 600] },
      { op: "scale", args: [-1, -1] },
      { op: "drawImage", args: [0, 0] },
    ]);
  });

  it("keeps the original dimensions", async () => {
    fake = installFakeCanvas({ width: 800, height: 600 });
    await flipImage(sourceBlob(), { flipH: true, flipV: false });
    expect(fake.sizes[0]).toEqual({ width: 800, height: 600 });
  });

  it("emits a PNG", async () => {
    fake = installFakeCanvas({ width: 800, height: 600 });
    const output = await flipImage(sourceBlob(), { flipH: true, flipV: false });
    expect(output.type).toBe("image/png");
  });
});

// ── crop (was sharp extract) ──

describe("cropTop", () => {
  it("returns the original blob when the ratio keeps everything", async () => {
    fake = installFakeCanvas({ width: 1024, height: 1024 });
    const input = sourceBlob();
    expect(await cropTop(input, 1.0)).toBe(input);
    expect(fake.ops).toHaveLength(0);
  });

  it("keeps the top 55% at full width for upper-body framing", async () => {
    fake = installFakeCanvas({ width: 1024, height: 1024 });
    await cropTop(sourceBlob(), 0.55);
    expect(fake.sizes[0]).toEqual({ width: 1024, height: 563 });
    // Source rect anchored top-left, destination rect identical — a pure crop.
    expect(fake.ops).toEqual([
      { op: "drawImage", args: [0, 0, 1024, 563, 0, 0, 1024, 563] },
    ]);
  });

  it("rounds the crop height the same way sharp did", async () => {
    fake = installFakeCanvas({ width: 1024, height: 768 });
    await cropTop(sourceBlob(), 0.35);
    // Math.round(768 * 0.35) === 269
    expect(fake.sizes[0]).toEqual({ width: 1024, height: 269 });
  });

  it("never produces a zero-height crop", async () => {
    fake = installFakeCanvas({ width: 100, height: 2 });
    await cropTop(sourceBlob(), 0.2);
    expect(fake.sizes[0]).toEqual({ width: 100, height: 1 });
  });
});

// ── flatten (was sharp flatten on white) ──

describe("flattenOnWhite", () => {
  it("paints white under the full frame before drawing", async () => {
    fake = installFakeCanvas({ width: 640, height: 480 });
    await flattenOnWhite(sourceBlob());
    expect(fake.ctx.fillStyle).toBe("#ffffff");
    expect(fake.ops).toEqual([
      { op: "fillRect", args: [0, 0, 640, 480] },
      { op: "drawImage", args: [0, 0] },
    ]);
  });

  it("preserves the original dimensions", async () => {
    fake = installFakeCanvas({ width: 640, height: 480 });
    await flattenOnWhite(sourceBlob());
    expect(fake.sizes[0]).toEqual({ width: 640, height: 480 });
  });
});

// ── hasTransparency (replaces sharp's metadata().hasAlpha) ──
// Gates the flatten. Without it every opaque PNG was re-encoded and
// re-uploaded for no visual change, at 2.6-6x the original file size.

describe("hasTransparency", () => {
  it("reports an opaque image as opaque", async () => {
    fake = installFakeCanvas({ width: 4, height: 4 });
    await expect(hasTransparency(sourceBlob())).resolves.toBe(false);
  });

  it("finds a single transparent pixel anywhere in the frame", async () => {
    const alphas = new Array(16).fill(255);
    alphas[15] = 0; // last pixel, so the scan cannot pass by stopping early
    fake = installFakeCanvas({ width: 4, height: 4, alphas });
    await expect(hasTransparency(sourceBlob())).resolves.toBe(true);
  });

  it("counts partial transparency, not just fully clear pixels", async () => {
    const alphas = new Array(16).fill(255);
    alphas[7] = 128;
    fake = installFakeCanvas({ width: 4, height: 4, alphas });
    await expect(hasTransparency(sourceBlob())).resolves.toBe(true);
  });

  it("reads the whole frame", async () => {
    fake = installFakeCanvas({ width: 8, height: 5 });
    await hasTransparency(sourceBlob());
    expect(fake.ops).toContainEqual({
      op: "getImageData",
      args: [0, 0, 8, 5],
    });
  });

  it("releases the bitmap", async () => {
    fake = installFakeCanvas({ width: 4, height: 4 });
    await hasTransparency(sourceBlob());
    expect(fake.close).toHaveBeenCalled();
  });
});

// ── resize (shared by analysis downscaling and thumbnails) ──

describe("resizeToLongEdge", () => {
  it("downscales to the target long edge", async () => {
    fake = installFakeCanvas({ width: 1024, height: 768 });
    await resizeToLongEdge(sourceBlob(), 512);
    expect(fake.sizes[0]).toEqual({ width: 512, height: 384 });
    expect(fake.ops).toEqual([
      { op: "drawImage", args: [0, 0, 512, 384] },
    ]);
  });

  it("returns the original blob when already small enough", async () => {
    fake = installFakeCanvas({ width: 256, height: 256 });
    const input = sourceBlob();
    expect(await resizeToLongEdge(input, 512)).toBe(input);
    expect(fake.ops).toHaveLength(0);
  });
});

// ── thumbnails (gallery storage) ──

describe("makeThumbnail", () => {
  it("downscales to the stored thumbnail size", async () => {
    fake = installFakeCanvas({ width: 1024, height: 1024 });
    await makeThumbnail(sourceBlob());

    expect(THUMBNAIL_LONG_EDGE).toBe(256);
    expect(fake.sizes[0]).toEqual({ width: 256, height: 256 });
  });

  it("preserves aspect ratio", async () => {
    fake = installFakeCanvas({ width: 1024, height: 768 });
    await makeThumbnail(sourceBlob());
    expect(fake.sizes[0]).toEqual({ width: 256, height: 192 });
  });

  it("encodes WebP, which is what keeps the storage budget small", async () => {
    fake = installFakeCanvas({ width: 1024, height: 1024 });
    const thumb = await makeThumbnail(sourceBlob());

    expect(fake.encodings[0]).toEqual({ type: "image/webp", quality: 0.8 });
    expect(thumb.type).toBe("image/webp");
  });

  it("re-encodes even an already-small image", async () => {
    // Unlike the resize, this must never pass the original through: a
    // full-size PNG masquerading as a thumbnail would blow the storage budget
    // this exists to protect.
    fake = installFakeCanvas({ width: 64, height: 64 });
    const input = sourceBlob();
    const thumb = await makeThumbnail(input);

    expect(thumb).not.toBe(input);
    expect(thumb.type).toBe("image/webp");
  });

  it("accepts a custom edge for callers that want a different size", async () => {
    fake = installFakeCanvas({ width: 1024, height: 1024 });
    await makeThumbnail(sourceBlob(), 128);
    expect(fake.sizes[0]).toEqual({ width: 128, height: 128 });
  });

  it("releases the decoded bitmap", async () => {
    fake = installFakeCanvas({ width: 512, height: 512 });
    await makeThumbnail(sourceBlob());
    expect(fake.close).toHaveBeenCalled();
  });
});
