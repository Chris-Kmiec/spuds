"use client";

import { rsvp } from "./actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { joinLabel } from "@/lib/join-policy";
import type { JoinPolicy, RsvpStatus } from "@/lib/types";
import { Search, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function RsvpPanel({
  eventId,
  myStatus,
  joinPolicy,
  hostName,
  pendingRequests = 0,
  spotsLeft,
  waitlistPosition,
  isHost,
  isPast,
  autoOpen = false,
}: {
  eventId: string;
  myStatus: RsvpStatus | null;
  joinPolicy: JoinPolicy;
  hostName: string;
  /** For the host: requests still waiting on an answer. */
  pendingRequests?: number;
  spotsLeft: number;
  waitlistPosition: number | null;
  isHost: boolean;
  isPast: boolean;
  /** Open straight to the RSVP sheet (arriving back from sign-up). */
  autoOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(autoOpen);
  const [guests, setGuests] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (isPast) return null;
  const asking = joinPolicy === "approve";

  if (isHost) {
    return (
      <div className="above-nav fixed inset-x-0 z-30 border-t border-soil-800/5 bg-surface/95 p-4 backdrop-blur lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <div className="mx-auto flex max-w-xl gap-2">
          <Button
            className="flex-1"
            variant="outline"
            onClick={() => router.push(`/profile/hosting/${eventId}`)}
          >
            {pendingRequests > 0
              ? `Manage · ${pendingRequests} to review`
              : "Manage"}
          </Button>
          <Button
            className="flex-1"
            onClick={() => router.push(`/events/${eventId}/share`)}
          >
            Invite people
          </Button>
        </div>
      </div>
    );
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await rsvp(eventId, { guests, message });
      if (result.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
      // Straight to inviting friends: the moment they're most excited.
      // (A request has nothing to celebrate yet, so it stays here.)
      if (result.status === "going") router.push(`/events/${eventId}/share?rsvp=1`);
      else router.refresh();
    });
  }

  return (
    <div className="above-nav fixed inset-x-0 z-30 border-t border-soil-800/5 bg-surface/95 p-4 backdrop-blur lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
      <div className="mx-auto max-w-xl space-y-3">
        {myStatus === "requested" ? (
          <div role="status" aria-live="polite">
            <p className="font-display font-extrabold">Request sent</p>
            <p className="text-xs text-soil-800/60">
              {hostName} will review it. You&apos;ll get the address and the
              party chat once you&apos;re in.
            </p>
          </div>
        ) : myStatus === "declined" ? (
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <p className="font-display font-extrabold">
                This one didn&apos;t work out
              </p>
              <p className="text-xs text-soil-800/60">
                The host couldn&apos;t fit you in this time.
              </p>
            </div>
            <Button
              className="shrink-0"
              variant="outline"
              onClick={() => router.push("/discover")}
            >
              <Search className="size-4" /> Find another party
            </Button>
          </div>
        ) : myStatus === "going" || myStatus === "waitlist" ? (
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <p className="font-display font-extrabold text-sprout-600">
                {myStatus === "going"
                  ? "You're going!"
                  : waitlistPosition
                    ? `You're #${waitlistPosition} on the waitlist`
                    : "You're on the waitlist"}
              </p>
              <p className="text-xs text-soil-800/60">
                {myStatus === "going"
                  ? "Your party chat is open for you."
                  : "We'll bump you in automatically if a spot opens up."}
              </p>
            </div>
            {myStatus === "going" && (
              <Button
                className="shrink-0"
                onClick={() => router.push(`/events/${eventId}/share`)}
              >
                <UserPlus className="size-4" /> Invite friends
              </Button>
            )}
          </div>
        ) : !open ? (
          <Button className="w-full" size="lg" onClick={() => setOpen(true)}>
            {joinLabel(joinPolicy, spotsLeft)}
          </Button>
        ) : (
          <div className="space-y-3">
            <div>
              <p className="mb-2 text-sm font-semibold">
                Bringing anyone?
              </p>
              <div className="flex gap-2">
                {[0, 1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setGuests(n)}
                    className={`h-10 flex-1 rounded-full border-2 text-sm font-bold transition-colors ${
                      guests === n
                        ? "border-spud-400 bg-spud-400 text-white"
                        : "border-soil-800/10 text-soil-800/70"
                    }`}
                  >
                    {n === 0 ? "Just me" : `+${n}`}
                  </button>
                ))}
              </div>
            </div>
            {asking ? (
              <Field
                label="Introduce yourself"
                hint="Hosts are more likely to say yes when they know a bit about you."
              >
                <Textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="First timer, I main Kirby and I'll bring snacks"
                  className="min-h-20"
                  maxLength={280}
                />
              </Field>
            ) : (
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Say hi to the host (optional) — e.g. “First timer, I main Kirby”"
                className="min-h-16"
                maxLength={280}
              />
            )}
            {error && (
              <p className="text-sm font-medium text-red-500">{error}</p>
            )}
            <div className="flex gap-2">
              <Button
                variant="ghost"
                onClick={() => setOpen(false)}
                disabled={pending}
              >
                Back
              </Button>
              <Button className="flex-1" onClick={confirm} disabled={pending}>
                {asking
                  ? pending
                    ? "Sending…"
                    : "Send request"
                  : pending
                    ? "Confirming…"
                    : "Confirm RSVP"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
