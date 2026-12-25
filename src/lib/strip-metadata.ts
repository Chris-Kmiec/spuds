/**
 * Phone photos carry EXIF: GPS coordinates, the time, the camera. A party
 * cover taken at home would put the host's address in a public file. Before
 * any upload the picture is redrawn on a canvas and saved again, which keeps
 * only the pixels. Browser only.
 */

/** Longest side we keep. Also keeps phones under their canvas size limits. */
export const MAX_SIDE = 2560;

/**
 * Longest side per kind of picture. An avatar fills a 96 px circle at most
 * (192 px on a sharp screen); a cover or clan banner fills a phone's width.
 * Saving them bigger only costs the next person's data plan.
 */
export const MAX_SIDE_FOR = {
  avatars: 512,
  "event-images": 1600,
  "community-images": 1600,
} as const;

/** Scales width × height down (never up) so the longest side fits `max`. */
export function fitWithin(width: number, height: number, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * What to save as. Photos stay JPEG. PNG and WebP may be transparent, so
 * they become WebP, which keeps transparency and stays small.
 */
export function outputType(inputType: string): "image/jpeg" | "image/webp" {
  return inputType === "image/jpeg" ? "image/jpeg" : "image/webp";
}

export const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * The same picture with nothing but its pixels, turned the right way up
 * (the EXIF rotation is applied before it is dropped). Throws if the
 * browser can't read the file as an image.
 */
export async function stripMetadata(file: Blob, maxSide: number = MAX_SIDE): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, maxSide);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No canvas");
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outputType(file.type), 0.9),
    );
    if (!blob) throw new Error("Couldn't encode the image");
    // Older Safari can't write WebP and hands back a PNG: still clean.
    return blob;
  } finally {
    bitmap.close();
  }
}
