import { describe, expect, it } from "vitest";
import { hidesDemoParties, isDemoAccount, labelsDemoParties, parseDemoMode } from "./demo";

const DEMO = "a0000000-0000-0000-0000-000000000001";
const REAL = "3f1c2b9e-1111-4222-8333-444455556666";

describe("demo parties switch", () => {
  it("reads the setting, falling back to show", () => {
    expect(parseDemoMode("hide")).toBe("hide");
    expect(parseDemoMode("label")).toBe("label");
    expect(parseDemoMode("show")).toBe("show");
    expect(parseDemoMode("nonsense")).toBe("show");
    expect(parseDemoMode(null)).toBe("show");
  });
  it("knows a demo account by its id", () => {
    expect(isDemoAccount(DEMO)).toBe(true);
    expect(isDemoAccount(REAL)).toBe(false);
    expect(isDemoAccount(null)).toBe(false);
  });
  it("hides demos from real members and visitors only in hide mode", () => {
    expect(hidesDemoParties("hide", REAL)).toBe(true);
    expect(hidesDemoParties("hide", null)).toBe(true);
    expect(hidesDemoParties("hide", DEMO)).toBe(false);
    expect(hidesDemoParties("label", REAL)).toBe(false);
    expect(hidesDemoParties("show", REAL)).toBe(false);
  });
  it("labels demos in label and hide modes", () => {
    expect(labelsDemoParties("show")).toBe(false);
    expect(labelsDemoParties("label")).toBe(true);
    expect(labelsDemoParties("hide")).toBe(true);
  });
});
