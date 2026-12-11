import sharp from "sharp";

import { DEBATE_LIMITS } from "./debates";

const FORMATS = new Set(["jpeg", "png", "webp", "gif", "avif"]);

/** Largest side of a stored image, in pixels. */
const MAX_SIDE = 1600;

export type ProcessedImage = {
  bytes: Buffer;
  width: number;
  height: number;
};

/**
 * Turns an upload into a clean WebP image: it must really be a JPEG, PNG,
 * WebP, GIF or AVIF image. Decoding and re-encoding it drops anything hidden
 * in the file, and its metadata, such as the place where a photo was taken.
 */
export async function processImage(
  input: Uint8Array,
): Promise<
  | { ok: true; image: ProcessedImage }
  | { ok: false; error: "tooBig" | "notImage" }
> {
  if (input.length > DEBATE_LIMITS.imageBytes) {
    return { ok: false, error: "tooBig" };
  }
  try {
    const decoder = sharp(input, {
      failOn: "error",
      limitInputPixels: 40_000_000,
    });
    const { format } = await decoder.metadata();
    if (!format || !FORMATS.has(format))
      return { ok: false, error: "notImage" };
    const { data, info } = await decoder
      .rotate()
      .resize({
        width: MAX_SIDE,
        height: MAX_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    return {
      ok: true,
      image: { bytes: data, width: info.width, height: info.height },
    };
  } catch {
    return { ok: false, error: "notImage" };
  }
}
