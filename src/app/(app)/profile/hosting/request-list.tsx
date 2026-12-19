"use client";

import { respondToRequest } from "../../create/actions";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { Attendee, Profile } from "@/lib/types";
import Link from "next/link";
import { useState, useTransition } from "react";

type Request = Attendee & { profile: Profile };

/**
 * Host-only: people asking to join. Each row shows enough to decide (who
 * they are, what they said, whether they've shown up before) and two
 * buttons. Rows leave the list once answered. Spec: docs/design/host-approval.md
 */
export function RequestList({
  requests,
  showedUp,
}: {
  requests: Request[];
  /** user id → parties they've been checked in at, anywhere on Spuds. */
  showedUp: Record<string, number>;
}) {
  const [answered, setAnswered] = useState<Map<string, string>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const open = requests.filter((r) => !answered.has(r.id));
  const lastAnswer = [...answered.values()].at(-1);

  function respond(r: Request, approve: boolean) {
    const name = r.profile.display_name ?? r.profile.username;
    setError(null);
    setBusy(r.id);
    startTransition(async () => {
      const res = await respondToRequest(r.id, approve);
      if ("error" in res && res.error) {
        setError(res.error);
      } else if ("status" in res) {
        const msg =
          res.status === "going"
            ? `${name} is in. They can see the address now.`
            : res.status === "waitlist"
              ? `${name} is approved and on the waitlist, since the party is full.`
              : `You declined ${name}.`;
        setAnswered((m) => new Map(m).set(r.id, msg));
      }
      setBusy(null);
    });
  }

  return (
    <div className="space-y-3">
      <p role="status" aria-live="polite" className="text-sm text-soil-800/70">
        {lastAnswer ?? ""}
      </p>
      {error && <p className="text-sm font-medium text-red-500">{error}</p>}
      {open.length === 0 ? (
        <p className="text-sm text-soil-800/60">You&apos;re all caught up.</p>
      ) : (
        <ul className="divide-y divide-soil-800/10 rounded-card bg-surface">
          {open.map((r) => {
            const name = r.profile.display_name ?? r.profile.username;
            const came = showedUp[r.user_id] ?? 0;
            return (
              <li key={r.id} className="space-y-3 p-4 text-sm">
                <div className="flex items-center gap-3">
                  <Avatar src={r.profile.avatar_url} name={name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/profile/${r.profile.username}`}
                      className="font-semibold hover:underline"
                    >
                      {name}
                    </Link>
                    {r.guests > 0 && (
                      <span className="text-soil-800/60"> +{r.guests}</span>
                    )}
                    <p className="text-xs text-soil-800/60">
                      {came > 0
                        ? `Showed up to ${came} ${came === 1 ? "party" : "parties"}`
                        : "New to Spuds parties"}
                      {r.profile.location ? ` · ${r.profile.location}` : ""}
                    </p>
                  </div>
                </div>
                {r.message && (
                  <p className="whitespace-pre-line rounded-xl bg-cream-100 px-3 py-2 text-soil-800/80">
                    “{r.message}”
                  </p>
                )}
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    className="flex-1"
                    disabled={busy === r.id}
                    onClick={() => respond(r, false)}
                    aria-label={`Decline ${name}`}
                  >
                    Decline
                  </Button>
                  <Button
                    className="flex-1"
                    disabled={busy === r.id}
                    onClick={() => respond(r, true)}
                    aria-label={`Approve ${name}`}
                  >
                    Approve
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
