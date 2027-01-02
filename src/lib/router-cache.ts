/**
 * How long the browser may reuse a screen it already has when you tap back
 * to it, in seconds. The same number is in `next.config.ts`
 * (`experimental.staleTimes.dynamic`); Next reads its config at build time,
 * so it can't import this file. `src/lib/router-cache.test.ts` keeps the two
 * equal. Screens refreshed by hand (the chat list) use it as their bound too.
 */
export const ROUTER_CACHE_SECONDS = 30;
