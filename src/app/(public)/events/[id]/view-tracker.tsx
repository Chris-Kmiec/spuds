"use client";

import { createClient } from "@/lib/supabase/client";
import { useEffect } from "react";

const VISITOR_KEY = "spuds_visitor_id";

/**
 * Records one unique view per party per visitor, for host analytics.
 * Link-preview crawlers don't run JS, and automated browsers (including our
 * read-only e2e suite) are skipped, so they never inflate the numbers.
 */
export function ViewTracker({ eventId }: { eventId: string }) {
  useEffect(() => {
    if (navigator.webdriver) return;
    let visitorId: string;
    try {
      visitorId = localStorage.getItem(VISITOR_KEY) ?? crypto.randomUUID();
      localStorage.setItem(VISITOR_KEY, visitorId);
    } catch {
      return; // storage blocked: skip rather than over-count
    }
    void createClient().rpc("record_party_view", {
      p_event_id: eventId,
      p_visitor_id: visitorId,
    });
  }, [eventId]);
  return null;
}
