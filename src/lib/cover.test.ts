import { describe, expect, it } from "vitest";
import { coverHeadline, coverPalette, usesGeneratedCover } from "./cover";

describe("party covers", () => {
  it("generates a cover when there's no photo or only a stock photo", () => {
    expect(usesGeneratedCover(null)).toBe(true);
    expect(usesGeneratedCover("")).toBe(true);
    expect(
      usesGeneratedCover("https://images.unsplash.com/photo-1?w=1200&q=80")
    ).toBe(true);
    expect(
      usesGeneratedCover("https://x.supabase.co/storage/v1/object/public/event-images/a.jpg")
    ).toBe(false);
  });

  it("picks the same colours for the same party every time", () => {
    expect(coverPalette("board_game", "Catan night").from).toBe("#3d2a14");
    expect(coverPalette("unknown", "abc")).toEqual(coverPalette("gaming_party", "abc"));
  });

  it("leads with the first real game, else the title", () => {
    expect(coverHeadline(["Catan", "Root"], "Board night")).toBe("Catan");
    expect(coverHeadline(["Bring your own"], "Board night")).toBe("Board night");
    expect(coverHeadline([], "Board night")).toBe("Board night");
  });
});
