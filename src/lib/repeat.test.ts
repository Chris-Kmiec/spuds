import { describe, expect, it } from "vitest";
import { describeRepeat } from "./repeat";

const CHI = "America/Chicago";

describe("describeRepeat", () => {
  it("names the weekday in the party's own timezone", () => {
    // 01:00 UTC Friday is still Thursday evening in Chicago.
    expect(describeRepeat("weekly", "2026-12-18T01:00:00Z", CHI)).toBe(
      "Every Thursday"
    );
  });

  it("says 'every other' for every 2 weeks", () => {
    expect(describeRepeat("biweekly", "2026-12-18T01:00:00Z", CHI)).toBe(
      "Every other Thursday"
    );
  });

  it("gives the week of the month for monthly parties", () => {
    // Sat Dec 19 2026 is the 3rd Saturday.
    expect(describeRepeat("monthly", "2026-12-20T00:00:00Z", CHI)).toBe(
      "Monthly, 3rd Saturday"
    );
  });

  it("treats a 5th week as the 4th, like the database does", () => {
    // Thu Jan 29 2026 is the 5th Thursday.
    expect(describeRepeat("monthly", "2026-01-30T01:00:00Z", CHI)).toBe(
      "Monthly, 4th Thursday"
    );
  });
});
