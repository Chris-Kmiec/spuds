"use client";

import { createClient } from "@/lib/supabase/client";
import { recordPartyView } from "@/lib/party-view";
import { useEffect } from "react";

/**
 * Records one unique view per party per visitor, for host analytics.
 * The rules (and the reason the call must be `.then()`-ed, not dropped
 * with `void`) live in `lib/party-view.ts`.
 */
export function ViewTracker({ eventId }: { eventId: string }) {
  useEffect(() => {
    recordPartyView(eventId, createClient());
  }, [eventId]);
  return null;
}
