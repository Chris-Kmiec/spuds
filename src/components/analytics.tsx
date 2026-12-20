"use client";

import { Analytics as VercelAnalytics } from "@vercel/analytics/next";

/**
 * Vercel Web Analytics: page views and where visitors come from, no cookies.
 * Query strings are dropped before anything is sent, so one-time secrets in
 * URLs (unsubscribe tokens, sign-in codes) never leave the browser.
 */
export function Analytics() {
  return (
    <VercelAnalytics
      beforeSend={(event) => {
        const url = new URL(event.url);
        url.search = "";
        return { ...event, url: url.toString() };
      }}
    />
  );
}
