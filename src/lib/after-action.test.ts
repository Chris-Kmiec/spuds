import { describe, expect, it } from "vitest";
import { actionSettled } from "./after-action";

describe("actionSettled", () => {
  it("resolves after queued microtasks, so a pending router action can land first", async () => {
    const order: string[] = [];
    // A microtask queued after the call still runs before it resolves:
    // that is what lets the router apply an action's result first.
    const settled = actionSettled().then(() => order.push("settled"));
    await Promise.resolve().then(() => order.push("microtask"));
    await settled;
    expect(order).toEqual(["microtask", "settled"]);
  });
});
