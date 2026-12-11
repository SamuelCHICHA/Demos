import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { processImage } from "./images";

describe("processImage", () => {
  it("re-encodes as WebP, smaller, without metadata", async () => {
    const photo = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: "#c33" },
    })
      .jpeg()
      .withExif({ IFD0: { Copyright: "Quelqu’un", Artist: "Quelqu’un" } })
      .toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();

    const result = await processImage(photo);
    if (!result.ok) throw new Error(result.error);
    expect(result.image).toMatchObject({ width: 1600, height: 1067 });
    const metadata = await sharp(result.image.bytes).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.exif).toBeUndefined();
  });

  it("refuses files that aren't images, or are too big", async () => {
    expect(
      await processImage(new TextEncoder().encode("<svg onload=alert(1)>")),
    ).toEqual({ ok: false, error: "notImage" });
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>',
    );
    expect(await processImage(svg)).toEqual({ ok: false, error: "notImage" });
    expect(await processImage(new Uint8Array(6 * 1024 * 1024))).toEqual({
      ok: false,
      error: "tooBig",
    });
  });
});
