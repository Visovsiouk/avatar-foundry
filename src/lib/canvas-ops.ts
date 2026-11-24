/**
 * Browser-side replacements for the four sharp operations the server used to
 * perform: flatten-on-white, flop/flip, extract, and dimension probing.
 *
 * These exist because the pipeline moved into the browser (BYOK) — there is no
 * server to run sharp on. Geometry is kept byte-identical to the sharp code
 * these replaced: same rounding, same top-left crop origin, same PNG output.
 */

/** Crop fractions by character framing — the pose reference is cropped to the
 * character's visible extent so the model doesn't zoom out to match the ref. */
const CROP_RATIO_BY_FRAMING: Record<string, number> = {
  "full-body": 1.0,
  "upper-body": 0.55, // head to waist
  portrait: 0.35, // head to chest
  "close-up": 0.2, // face only
};

/**
 * Pure: how much of the pose reference to keep for a given character framing.
 * Unknown framings fall through to the full image, matching the server's
 * if-chain where only the three named cases narrowed the crop.
 */
export function cropRatioForFraming(framing: string): number {
  return CROP_RATIO_BY_FRAMING[framing] ?? 1.0;
}

/**
 * Pure: target dimensions for a long-edge resize, preserving aspect ratio.
 * Never upscales — an image already within the limit is returned unchanged.
 */
export function fitToLongEdge(
  width: number,
  height: number,
  maxEdge: number
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  return ctx;
}

function toBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Canvas toBlob produced no data"));
      },
      type,
      quality
    );
  });
}

function toPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return toBlob(canvas, "image/png");
}

/** Replaces `sharp(buf).metadata()` for width/height. */
export async function getDimensions(
  blob: Blob
): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(blob);
  try {
    return { width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close?.();
  }
}

/**
 * Replaces `sharp().flop()` (horizontal) and `.flip()` (vertical).
 * No-op blobs are returned untouched so a no-flip path costs nothing.
 */
export async function flipImage(
  blob: Blob,
  { flipH, flipV }: { flipH: boolean; flipV: boolean }
): Promise<Blob> {
  if (!flipH && !flipV) return blob;

  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = canvasOf(bitmap.width, bitmap.height);
    const ctx = contextOf(canvas);
    ctx.translate(flipH ? bitmap.width : 0, flipV ? bitmap.height : 0);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(bitmap, 0, 0);
    return await toPngBlob(canvas);
  } finally {
    bitmap.close?.();
  }
}

/**
 * Rotates by a quarter turn, swapping width and height.
 *
 * Exists for weapons uploaded lying on their side. The orientation pipeline
 * only ever mirrored — `calculateFlips` can put a grip on the correct side
 * but cannot stand an item upright — so a bow photographed horizontally was
 * handed to the model horizontally, against a pose reference showing a
 * vertical one. Quarter turns only: anything finer would need resampling and
 * would soften the artwork for no benefit, since the cases that matter are
 * all 90°.
 */
export async function rotateQuarterTurn(
  blob: Blob,
  direction: "cw" | "ccw"
): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = canvasOf(bitmap.height, bitmap.width);
    const ctx = contextOf(canvas);
    if (direction === "cw") {
      ctx.translate(bitmap.height, 0);
      ctx.rotate(Math.PI / 2);
    } else {
      ctx.translate(0, bitmap.width);
      ctx.rotate(-Math.PI / 2);
    }
    ctx.drawImage(bitmap, 0, 0);
    return await toPngBlob(canvas);
  } finally {
    bitmap.close?.();
  }
}

/**
 * Replaces `sharp().extract({ left: 0, top: 0, width, height })` — keeps the
 * top `cropRatio` of the image at full width.
 */
export async function cropTop(blob: Blob, cropRatio: number): Promise<Blob> {
  if (cropRatio >= 1.0) return blob;

  const bitmap = await createImageBitmap(blob);
  try {
    const cropHeight = Math.max(1, Math.round(bitmap.height * cropRatio));
    const canvas = canvasOf(bitmap.width, cropHeight);
    contextOf(canvas).drawImage(
      bitmap,
      0,
      0,
      bitmap.width,
      cropHeight,
      0,
      0,
      bitmap.width,
      cropHeight
    );
    return await toPngBlob(canvas);
  } finally {
    bitmap.close?.();
  }
}

/**
 * Replaces `sharp(buf).metadata().hasAlpha`.
 *
 * Worth the pixel scan: without it every opaque PNG and WebP got re-encoded
 * and re-uploaded for no visual change, and a Canvas PNG is far fatter than
 * the file it came from — measured at 2.6× on one pose asset and 6.1× on
 * another. A local scan with an early exit is cheaper than that upload.
 */
export async function hasTransparency(blob: Blob): Promise<boolean> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = canvasOf(bitmap.width, bitmap.height);
    const ctx = contextOf(canvas);
    ctx.drawImage(bitmap, 0, 0);
    const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 255) return true;
    }
    return false;
  } finally {
    bitmap.close?.();
  }
}

/**
 * Replaces `sharp().flatten({ background: white })`.
 *
 * Transparent regions read as black to the vision model, which made it describe
 * dark backgrounds that weren't there. Callers should gate this on
 * {@link hasTransparency} — flattening an opaque image changes nothing a model
 * can see and costs an upload.
 */
export async function flattenOnWhite(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = canvasOf(bitmap.width, bitmap.height);
    const ctx = contextOf(canvas);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, 0, 0);
    return await toPngBlob(canvas);
  } finally {
    bitmap.close?.();
  }
}

/** Long edge of a stored gallery thumbnail. */
export const THUMBNAIL_LONG_EDGE = 256;

/**
 * A small WebP copy for the gallery, stored locally so the grid renders
 * instantly, offline, and never shows a broken image.
 *
 * WebP rather than PNG because it is roughly 3–4× smaller on this kind of art,
 * which is what keeps a thousand generations near 30 MB instead of 1.5 GB.
 * Unlike the resize this always re-encodes: a thumbnail that silently stayed a
 * full-size PNG would blow the storage budget it exists to protect.
 */
export async function makeThumbnail(
  blob: Blob,
  maxEdge: number = THUMBNAIL_LONG_EDGE
): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const target = fitToLongEdge(bitmap.width, bitmap.height, maxEdge);
    const canvas = canvasOf(target.width, target.height);
    contextOf(canvas).drawImage(bitmap, 0, 0, target.width, target.height);
    return await toBlob(canvas, "image/webp", 0.8);
  } finally {
    bitmap.close?.();
  }
}

/**
 * Downscale so the longest edge is at most `maxEdge`, preserving aspect ratio.
 * Used to cut analysis cost (512 px long edge).
 */
export async function resizeToLongEdge(
  blob: Blob,
  maxEdge: number
): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const target = fitToLongEdge(bitmap.width, bitmap.height, maxEdge);
    if (target.width === bitmap.width && target.height === bitmap.height) {
      return blob;
    }
    const canvas = canvasOf(target.width, target.height);
    contextOf(canvas).drawImage(bitmap, 0, 0, target.width, target.height);
    return await toPngBlob(canvas);
  } finally {
    bitmap.close?.();
  }
}
