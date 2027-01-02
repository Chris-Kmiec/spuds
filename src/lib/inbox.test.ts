import { describe, expect, it } from "vitest";
import { chunk, latestMessage, sortInbox, visibleInbox } from "./inbox";

const conv = (id: string, lastAt: string | null, partyStart: string | null = null) => ({
  id,
  event: partyStart ? { start_time: partyStart } : null,
  messages: lastAt ? [{ created_at: lastAt }] : [],
});

describe("latestMessage", () => {
  it("picks the newest whatever the row order", () => {
    expect(
      latestMessage([{ created_at: "2026-01-01" }, { created_at: "2026-03-01" }, { created_at: "2026-02-01" }])!
        .created_at,
    ).toBe("2026-03-01");
    expect(latestMessage([])).toBeNull();
  });
});

describe("sortInbox", () => {
  it("puts the most recent activity first and quiet chats last, newest party first", () => {
    const sorted = sortInbox([
      conv("quiet-old", null, "2026-01-05T00:00:00Z"),
      conv("older-chat", "2026-02-01T10:00:00Z"),
      conv("quiet-new", null, "2026-03-05T00:00:00Z"),
      conv("newest-chat", "2026-02-02T10:00:00Z"),
      conv("quiet-dm", null),
    ]);
    expect(sorted.map((c) => c.id)).toEqual([
      "newest-chat",
      "older-chat",
      "quiet-new",
      "quiet-old",
      "quiet-dm",
    ]);
  });

  it("is stable for identical keys", () => {
    const sorted = sortInbox([conv("b", null), conv("a", null)]);
    expect(sorted.map((c) => c.id)).toEqual(["a", "b"]);
  });
});

describe("visibleInbox", () => {
  const many = Array.from({ length: 130 }, (_, i) => conv(`c${i}`, null));
  it("shows the first `limit` unless asked for all", () => {
    expect(visibleInbox(many, { limit: 100 })).toHaveLength(100);
    expect(visibleInbox(many, { limit: 100 })[0].id).toBe("c0");
    expect(visibleInbox(many, { showAll: true, limit: 100 })).toHaveLength(130);
    expect(visibleInbox(many.slice(0, 5), { limit: 100 })).toHaveLength(5);
  });
});

describe("chunk", () => {
  it("splits into groups of at most `size`", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 2)).toEqual([]);
  });
});
