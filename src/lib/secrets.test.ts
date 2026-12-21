import { describe, expect, it } from "vitest";
import { sameSecret, spudsLink } from "./secrets";

describe("sameSecret", () => {
  it("accepts only the exact secret", () => {
    expect(sameSecret("abc123", "abc123")).toBe(true);
    expect(sameSecret("abc124", "abc123")).toBe(false);
    expect(sameSecret("abc", "abc123")).toBe(false);
    expect(sameSecret("", "abc123")).toBe(false);
    expect(sameSecret(null, "abc123")).toBe(false);
  });
});

describe("spudsLink", () => {
  it("keeps links to Spuds", () => {
    expect(spudsLink("https://getspuds.com/events/1")).toBe("https://getspuds.com/events/1");
    expect(spudsLink("/events/1?from=dana")).toBe("https://getspuds.com/events/1?from=dana");
  });
  it("replaces anything else with the home page", () => {
    for (const bad of [
      "https://evil.example/login",
      "//evil.example",
      "https://getspuds.com.evil.example/",
      "https://getspuds.com@evil.example/",
      "javascript:alert(1)",
      "http://getspuds.com/",
      null,
      undefined,
      "",
    ]) {
      expect(spudsLink(bad), String(bad)).toBe("https://getspuds.com");
    }
  });
});
