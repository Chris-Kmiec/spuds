"use client";

import { cancelRsvp } from "./actions";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/** Bottom of the party page: backing out, kept out of the way of inviting. */
const COPY = {
  going: { open: "Can't make it?", ask: "Cancel your RSVP?", yes: "Yes, cancel" },
  waitlist: { open: "Leave the waitlist", ask: "Leave the waitlist?", yes: "Yes, leave" },
  requested: { open: "Withdraw request", ask: "Withdraw your request?", yes: "Yes, withdraw" },
} as const;

export function CancelRsvp({
  eventId,
  kind,
}: {
  eventId: string;
  kind: keyof typeof COPY;
}) {
  const copy = COPY[kind];
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="w-full py-2 text-center text-sm font-semibold text-soil-800/50 hover:text-soil-800"
      >
        {copy.open}
      </button>
    );
  }

  return (
    <div className="flex items-center justify-center gap-2 py-1">
      <span className="text-sm text-soil-800/60">
        {copy.ask}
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
            await cancelRsvp(eventId);
            setConfirming(false);
            router.refresh();
          })
        }
      >
        {pending ? "…" : copy.yes}
      </Button>
    </div>
  );
}
