"use client";

import { checkInMyself } from "./actions";
import { setAttendance } from "@/app/(app)/create/actions";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

/**
 * Keeps "Who's here" current without anyone pulling to refresh: reloads the
 * page's data every 30 seconds while the tab is showing, and when someone
 * comes back to it.
 */
export function LiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return null;
}

/** The host's button on a guest's row: check them in, or undo it. */
export function HostCheckIn({
  attendeeId,
  name,
  here,
}: {
  attendeeId: string;
  name: string;
  here: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={here ? "ghost" : "outline"}
      size="sm"
      // 44px tall on phones, like every tap target.
      className="h-11 shrink-0 px-3"
      disabled={pending}
      aria-label={here ? `Undo check-in for ${name}` : `Check in ${name}`}
      onClick={() => {
        setError(false);
        startTransition(async () => {
          const result = await setAttendance(attendeeId, !here);
          if ("error" in result && result.error) setError(true);
          else router.refresh();
        });
      }}
    >
      {error ? "Try again" : here ? "Undo" : "Check in"}
    </Button>
  );
}

/** Under the list, for a guest who tapped "I'm here" by mistake. */
export function UndoMyCheckIn({ eventId }: { eventId: string }) {
  const router = useRouter();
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
            if ("error" in result && result.error) setError(result.error);
            else router.refresh();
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
