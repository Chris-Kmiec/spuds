"use client";

import { checkInMyself } from "./actions";
import { presenceSignature, type PresenceRow } from "@/lib/presence";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/**
 * Keeps "Who's here" current without anyone pulling to refresh.
 *
 * Every 30 seconds while the tab is showing, and when someone comes back to
 * it, the browser asks the database for the party's check-ins (one small
 * call, answered only for the host and going guests) and reloads the page
 * only if they changed. Reloading the page on every tick cost a full render
 * (a dozen queries) per viewer per half minute, for a list that rarely
 * moves. Every 5 minutes the page reloads anyway, so a new RSVP or a
 * changed profile shows up too.
 */
export function LiveRefresh({ eventId, signature }: { eventId: string; signature: string }) {
  const router = useRouter();
  // What the server last rendered; a poll that matches it changes nothing.
  const lastRef = useRef(signature);
  useEffect(() => {
    lastRef.current = signature;
  }, [signature]);
  useEffect(() => {
    const supabase = createClient();
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const { data, error } = await supabase.rpc("party_presence", { p_events: [eventId] });
      if (stopped || error || !Array.isArray(data)) return;
      const next = presenceSignature(eventId, data as PresenceRow[]);
      if (next !== lastRef.current) {
        lastRef.current = next;
        router.refresh();
      }
    };
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const poll = window.setInterval(() => void check(), 30_000);
    const slow = window.setInterval(refresh, 5 * 60_000);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(poll);
      window.clearInterval(slow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [eventId, router]);
  return null;
}

/** Under the list, for a guest who tapped "I'm here" by mistake. */
export function UndoMyCheckIn({ eventId }: { eventId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="pt-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await checkInMyself(eventId, false);
            // On success the action's response redraws "Who's here".
            if ("error" in result && result.error) setError(result.error);
          });
        }}
        className="py-2 text-sm font-semibold text-soil-800/70 hover:text-soil-800 hover:underline disabled:opacity-50"
      >
        {pending ? "Undoing…" : "Not here? Undo"}
      </button>
      {error && (
        <p role="alert" className="text-sm font-semibold text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
