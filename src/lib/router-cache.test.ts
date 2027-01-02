import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { ROUTER_CACHE_SECONDS } from "./router-cache";

/**
 * The browser may reuse a screen it already has for a short while when you
 * tap back to it (next.config.ts, staleTimes). The window is a product
 * decision: long enough that bouncing between tabs feels instant, short
 * enough that what arrived from elsewhere (a new message in the list) is
 * never more than half a minute behind. Changes that the person makes
 * themselves bypass it (server actions and router.refresh()).
 */
describe("router cache window", () => {
  const staleTimes = nextConfig.experimental?.staleTimes;

  it("keeps a visited screen for 30 seconds", () => {
    expect(staleTimes?.dynamic).toBe(30);
  });

  it("is the same number the chat list uses to decide it is current", () => {
    expect(ROUTER_CACHE_SECONDS).toBe(staleTimes?.dynamic);
  });

  it("keeps prerendered screens and loading skeletons for a few minutes", () => {
    expect(staleTimes?.static).toBeGreaterThanOrEqual(60);
    expect(staleTimes?.static).toBeLessThanOrEqual(300);
  });
});
