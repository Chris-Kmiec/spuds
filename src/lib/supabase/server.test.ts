import { describe, expect, it } from "vitest";
import { subjectOf } from "./server";

describe("subjectOf", () => {
  it("returns the member id from authenticated claims", () => {
    expect(
      subjectOf({ sub: "a0000000-0000-0000-0000-000000000001", role: "authenticated" }),
    ).toBe("a0000000-0000-0000-0000-000000000001");
  });
  it("is null for no claims, no subject or a non-member role", () => {
    expect(subjectOf(null)).toBeNull();
    expect(subjectOf(undefined)).toBeNull();
    expect(subjectOf({})).toBeNull();
    expect(subjectOf({ sub: "" })).toBeNull();
    expect(subjectOf({ sub: 42 })).toBeNull();
    expect(subjectOf({ sub: "x", role: "anon" })).toBeNull();
    expect(subjectOf({ sub: "x", role: "service_role" })).toBeNull();
  });
});
