import { afterEach, describe, expect, it, vi } from "vitest";
import { userMessage } from "./errors";

describe("userMessage", () => {
  afterEach(() => vi.restoreAllMocks());

  it("passes through messages our own database rules wrote for people", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(userMessage({ code: "P0001", message: "This party isn't open for RSVPs." })).toBe(
      "This party isn't open for RSVPs.",
    );
    expect(log).not.toHaveBeenCalled();
  });

  it("never shows raw database text, and logs it instead", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const raw = 'new row for relation "events" violates check constraint "events_text_limits"';
    const shown = userMessage({ code: "23514", message: raw });
    expect(shown).not.toContain("events");
    expect(shown).not.toContain("constraint");
    expect(log).toHaveBeenCalledOnce();
  });

  it("has a plain fallback for anything unexpected", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(userMessage({ message: "connection reset by peer" })).toMatch(/try again/i);
    expect(userMessage({ code: "XX000", message: "internal" }, "Couldn't save your party.")).toBe(
      "Couldn't save your party.",
    );
  });
});
