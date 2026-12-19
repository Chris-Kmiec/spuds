import { describe, expect, it } from "vitest";
import {
  isApproved,
  joinLabel,
  joinPolicyFor,
  pendingRequests,
} from "./join-policy";

describe("joinPolicyFor", () => {
  it("always needs approval at someone's home", () => {
    expect(joinPolicyFor("home", "auto")).toBe("approve");
    expect(joinPolicyFor("home", "approve")).toBe("approve");
  });

  it("lets venue hosts choose", () => {
    expect(joinPolicyFor("venue", "auto")).toBe("auto");
    expect(joinPolicyFor("venue", "approve")).toBe("approve");
  });
});

describe("isApproved", () => {
  it("counts going and waitlist as in", () => {
    expect(isApproved("going")).toBe(true);
    expect(isApproved("waitlist")).toBe(true);
  });

  it("does not count pending, declined or cancelled", () => {
    expect(isApproved("requested")).toBe(false);
    expect(isApproved("declined")).toBe(false);
    expect(isApproved("cancelled")).toBe(false);
    expect(isApproved(null)).toBe(false);
  });
});

describe("pendingRequests", () => {
  it("counts only unanswered requests", () => {
    expect(
      pendingRequests([
        { status: "requested" },
        { status: "going" },
        { status: "requested" },
        { status: "declined" },
      ]),
    ).toBe(2);
  });
});

describe("joinLabel", () => {
  it("asks to request on approval parties", () => {
    expect(joinLabel("approve", 3)).toBe("Request to join · 3 spots left");
    expect(joinLabel("approve", 1)).toBe("Request to join · 1 spot left");
    expect(joinLabel("approve", 0)).toBe("Request to join");
  });

  it("keeps instant join wording on open parties", () => {
    expect(joinLabel("auto", 2)).toBe("Join this party · 2 spots left");
    expect(joinLabel("auto", 0)).toBe("Join waitlist");
  });
});
