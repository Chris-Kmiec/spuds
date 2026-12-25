import { describe, expect, it } from "vitest";
import { countFinished, hasEnded, profileLine } from "./profile-line";

const now = Date.parse("2026-06-10T20:00:00Z");
const h = 3600_000;
const at = (offsetHours: number) => new Date(now + offsetHours * h).toISOString();

describe("profileLine", () => {
  it("says both halves when both are non-zero", () => {
    expect(profileLine({ hosted: 4, attended: 12 })).toBe(
      "Hosted 4 parties · Been to 12"
    );
  });

  it("uses the singular", () => {
    expect(profileLine({ hosted: 1, attended: 1 })).toBe(
      "Hosted 1 party · Been to 1"
    );
    expect(profileLine({ hosted: 0, attended: 1 })).toBe("Been to 1 party");
    expect(profileLine({ hosted: 1, attended: 0 })).toBe("Hosted 1 party");
  });

  it("drops a zero half rather than saying 0", () => {
    expect(profileLine({ hosted: 0, attended: 5 })).toBe("Been to 5 parties");
    expect(profileLine({ hosted: 3, attended: 0 })).toBe("Hosted 3 parties");
  });

  it("has words for someone with nothing yet", () => {
    expect(profileLine({ hosted: 0, attended: 0 })).toBe("New to Spuds");
  });
});

describe("counting only parties that have happened", () => {
  it("ends at end_time, or four hours after the start without one", () => {
    expect(hasEnded({ start_time: at(-6), end_time: at(-1) }, now)).toBe(true);
    expect(hasEnded({ start_time: at(-2), end_time: at(1) }, now)).toBe(false);
    expect(hasEnded({ start_time: at(-5), end_time: null }, now)).toBe(true);
    expect(hasEnded({ start_time: at(-3), end_time: null }, now)).toBe(false);
    expect(hasEnded({ start_time: at(24), end_time: null }, now)).toBe(false);
  });

  it("leaves out upcoming and live parties", () => {
    expect(
      countFinished(
        [
          { start_time: at(-48), end_time: at(-44) }, // last week
          { start_time: at(-1), end_time: null }, // on now
          { start_time: at(72), end_time: null }, // planned
        ],
        now
      )
    ).toBe(1);
  });
});
