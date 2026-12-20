"use client";

/**
 * Hands the app each server update in one piece.
 *
 * Why: after the first page load, Next.js fetches page updates (a refresh
 * after an RSVP, a server action's result, a tap on a link) as a stream. On
 * bigger pages the stream arrives in several network pieces, and the React
 * build bundled with Next 15.5 can then lose track of a piece and never
 * finish the update. The screen keeps showing the old state (still "Join
 * waitlist" after joining, a request still listed after approving it) until
 * the page is reloaded. Measured 2026-12-20 on a party page: about half of
 * all in-place updates got stuck locally, and the same on getspuds.com.
 *
 * The fix: read those responses to the end before giving them to Next.js,
 * so every piece is there when React starts. With it, 0 stuck in 40.
 * Nothing else goes through here: only requests Next.js marks as its own
 * (the `RSC` and `Next-Action` headers). First page loads still stream.
 *
 * Cost: a soft navigation shows its loading skeleton until the whole page
 * has arrived, rather than filling in bit by bit. Pages here are small, so
 * that is a few milliseconds.
 *
 * To retire it: upgrade Next.js, delete this file and its line in
 * app/layout.tsx, and run `npm run test:e2e:local -- --repeat-each 5`. The
 * suite fails within a run or two if the bug is still there.
 */

const NULL_BODY_STATUS = new Set([101, 204, 205, 304]);

function isNextUpdate(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(
    init?.headers ?? (input instanceof Request ? input.headers : undefined),
  );
  return headers.has("rsc") || headers.has("next-action");
}

function install() {
  const w = window as typeof window & { __spudsWholeUpdates?: boolean };
  if (w.__spudsWholeUpdates) return;
  w.__spudsWholeUpdates = true;

  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await original(input, init);
    if (
      !isNextUpdate(input, init) ||
      response.body === null ||
      NULL_BODY_STATUS.has(response.status)
    ) {
      return response;
    }
    const body = await response.arrayBuffer();
    const whole = new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
    // A rebuilt Response has no URL of its own; Next.js reads both of these.
    Object.defineProperty(whole, "url", { value: response.url });
    Object.defineProperty(whole, "redirected", { value: response.redirected });
    return whole;
  };
}

// At module load, so it is in place before the router makes its first request.
if (typeof window !== "undefined") install();

export function WholeUpdates() {
  return null;
}
