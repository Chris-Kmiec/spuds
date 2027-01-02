"use client";

import { cancelRsvp } from "./actions";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/** Bottom of the party page: backing out, kept out of the way of inviting. */
export function CancelRsvp({
  eventId,
  waitlisted,
  requested = false,
}: {
  eventId: string;
  waitlisted: boolean;
  /** A pending request to join, not yet approved. */
  requested?: boolean;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="w-full py-2 text-center text-sm font-semibold text-soil-800/70 hover:text-soil-800"
      >
        {requested ? "Withdraw request" : waitlisted ? "Leave the waitlist" : "Can't make it?"}
      </button>
    );
  }

  return (
    <div className="flex items-center justify-center gap-2 py-1">
      <span className="text-sm text-soil-800/70">
        {requested ? "Withdraw your request?" : waitlisted ? "Leave the waitlist?" : "Cancel your RSVP?"}
      </span>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setConfirming(false)}
        disabled={pending}
      >
        Keep it
      </Button>
      <Button
        variant="danger"
        size="sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await cancelRsvp(eventId);
            setConfirming(false);
            // On success the action's response redraws the page; after a
            // failure, resync so the RSVP isn't shown as cancelled.
            if (res.error) router.refresh();
          })
        }
      >
        {pending ? "…" : requested ? "Yes, withdraw" : waitlisted ? "Yes, leave" : "Yes, cancel"}
      </Button>
    </div>
  );
}
