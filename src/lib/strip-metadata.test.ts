import { describe, expect, it } from "vitest";
import { EXTENSIONS, fitWithin, MAX_SIDE, MAX_SIDE_FOR, outputType } from "./strip-metadata";

describe("fitWithin", () => {
  it("leaves small pictures alone", () => {
    expect(fitWithin(1200, 800)).toEqual({ width: 1200, height: 800 });
  });
  it("scales the longest side down to the limit, keeping the shape", () => {
    expect(fitWithin(8064, 6048)).toEqual({ width: MAX_SIDE, height: 1920 });
    expect(fitWithin(3000, 6000, 1000)).toEqual({ width: 500, height: 1000 });
  });
  it("never goes below one pixel", () => {
    expect(fitWithin(10000, 1, 100)).toEqual({ width: 100, height: 1 });
  });
});

describe("outputType", () => {
  it("keeps photos as JPEG and turns possibly-transparent pictures into WebP", () => {
    expect(outputType("image/jpeg")).toBe("image/jpeg");
    expect(outputType("image/png")).toBe("image/webp");
    expect(outputType("image/webp")).toBe("image/webp");
  });
  it("every type we might get back has an extension", () => {
    for (const t of ["image/jpeg", "image/png", "image/webp"]) expect(EXTENSIONS[t]).toBeTruthy();
  });
});

describe("MAX_SIDE_FOR", () => {
  it("keeps every kind of upload within the overall limit", () => {
    for (const max of Object.values(MAX_SIDE_FOR)) expect(max).toBeLessThanOrEqual(MAX_SIDE);
  });
  it("an avatar is saved no bigger than a 96 px circle needs on a sharp screen", () => {
    // AVATAR_PX.xl (96) × 3 for the densest phone screens, with room to spare.
    expect(MAX_SIDE_FOR.avatars).toBeGreaterThanOrEqual(96 * 3);
    expect(MAX_SIDE_FOR.avatars).toBeLessThanOrEqual(512);
    expect(fitWithin(4032, 3024, MAX_SIDE_FOR.avatars)).toEqual({ width: 512, height: 384 });
  });
  it("covers and clan banners fit a phone's width at 2x without upscaling later", () => {
    expect(MAX_SIDE_FOR["event-images"]).toBeGreaterThanOrEqual(1280);
    expect(fitWithin(4032, 3024, MAX_SIDE_FOR["event-images"])).toEqual({ width: 1600, height: 1200 });
  });
});
