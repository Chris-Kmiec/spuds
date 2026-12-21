"use client";

import { resetInviteLink } from "@/app/(app)/create/actions";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/**
 * For when an invite link has travelled further than the host meant it to.
 * Asks once before acting, because the old link stops working.
 */
export function ResetInviteLink({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function reset() {
    startTransition(async () => {
      const result = await resetInviteLink(eventId);
      setConfirming(false);
      if ("error" in result && result.error) return setMessage(result.error);
      setMessage("New link ready above. The old one no longer works.");
      router.refresh();
    });
  }

  return (
    <div className="text-center text-sm">
      {confirming ? (
        <p className="text-soil-800/70">
          The old link will stop working. People already invited keep their
          place.{" "}
          <button
            type="button"
            onClick={reset}
            disabled={pending}
            className="font-semibold text-spud-500 hover:underline disabled:opacity-50"
          >
            {pending ? "Resetting…" : "Reset link"}
          </button>{" "}
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="font-semibold text-soil-800/70 hover:underline"
          >
            Keep it
          </button>
        </p>
      ) : (
        <button
          type="button"
          onClick={() => {
            setMessage(null);
            setConfirming(true);
          }}
          className="font-semibold text-soil-800/70 hover:underline"
        >
          Link gone too far? Get a new one
        </button>
      )}
      {message && (
        <p role="status" className="mt-2 text-soil-800/70">
          {message}
        </p>
      )}
    </div>
  );
}
