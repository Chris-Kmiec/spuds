"use client";

import { respondToRequest } from "@/app/(public)/events/[id]/actions";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { Attendee, Profile } from "@/lib/types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type Request = Attendee & { profile: Profile; partiesAttended: number };

/** Host-only: people asking to join an approval party. */
export function RequestList({
  eventId,
  requests,
}: {
  eventId: string;
  requests: Request[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function respond(id: string, approve: boolean) {
    setError(null);
    setBusy(id);
    startTransition(async () => {
      const res = await respondToRequest(eventId, id, approve);
      if (res.error) {
        setError(res.error);
        // Resync the list; on success the action's response already did.
        router.refresh();
      }
      setBusy(null);
    });
  }

  return (
    <div className="space-y-2">
      <ul className="divide-y divide-soil-800/10 rounded-card bg-surface">
        {requests.map((r) => {
          const name = r.profile.display_name ?? r.profile.username;
          return (
            <li key={r.id} className="space-y-3 p-3 text-sm">
              <Link
                href={`/profile/${r.profile.username}`}
                className="flex items-center gap-3"
              >
                <Avatar src={r.profile.avatar_url} name={name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {name}
                    {r.guests > 0 && (
                      <span className="font-normal text-soil-800/70"> +{r.guests}</span>
                    )}
                  </p>
                  <p className="text-xs text-soil-800/70">
                    {r.partiesAttended > 0
                      ? `Came to ${r.partiesAttended} ${r.partiesAttended === 1 ? "party" : "parties"}`
                      : "New to Spuds parties"}
                  </p>
                </div>
              </Link>
              {r.message && (
                <p className="rounded-xl bg-cream-100 px-3 py-2">
                  “{r.message}”
                </p>
              )}
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  disabled={busy !== null}
                  onClick={() => respond(r.id, false)}
                >
                  Decline
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  disabled={busy !== null}
                  onClick={() => respond(r.id, true)}
                >
                  {busy === r.id ? "…" : "Approve"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {error && <p className="text-sm font-medium text-red-500">{error}</p>}
    </div>
  );
}
