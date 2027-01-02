"use client";

import { checkInMyself, rsvp } from "./actions";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Textarea } from "@/components/ui/input";
import { actionSettled } from "@/lib/after-action";
import type { Attendee, EventRow } from "@/lib/types";
import { MessageCircle, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function RsvpPanel({
  eventId,
  myStatus,
  spotsLeft,
  waitlistPosition,
  isHost,
  isPast,
  joinMode = "open",
  canInvite = true,
  autoOpen = false,
  live = null,
}: {
  eventId: string;
  myStatus: Attendee["status"] | null;
  /** "approval": joining sends the host a request. */
  joinMode?: EventRow["join_mode"];
  spotsLeft: number;
  waitlistPosition: number | null;
  isHost: boolean;
  isPast: boolean;
  /** false for guests of an invite-only party: only the host invites. */
  canInvite?: boolean;
  /**
   * Set while the party is on, for the host and going guests: the bar turns
   * into "I'm here", then a count of who has arrived.
   */
  live?: { checkedIn: boolean; here: number; total: number; chatHref: string | null } | null;
  /** Open straight to the RSVP sheet (arriving back from sign-up). */
  autoOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(autoOpen);
  const [guests, setGuests] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [arrived, setArrived] = useState(false);

  if (isPast) return null;
  const approval = joinMode === "approval";
  const bar =
    "above-nav fixed inset-x-0 z-30 border-t border-soil-800/5 bg-surface/95 p-4 backdrop-blur lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none";
  const hereCount = live ? `${live.here} of ${live.total} here` : "";
  const chat = live?.chatHref ? (
    <Button variant="outline" className="shrink-0" onClick={() => router.push(live.chatHref!)}>
      <MessageCircle className="size-4" /> Party chat
    </Button>
  ) : null;

  function imHere() {
    setError(null);
    startTransition(async () => {
      const result = await checkInMyself(eventId, true);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      setArrived(true);
      // Land on the list they just joined (and tell a screen reader about it).
      window.setTimeout(() => document.getElementById("whos-here")?.focus(), 150);
    });
  }

  if (live && isHost) {
    return (
      <div className={bar}>
        <div className="mx-auto flex max-w-xl items-center gap-2">
          <p className="min-w-0 flex-1 font-display font-extrabold">{hereCount}</p>
          <Button variant="outline" className="shrink-0" onClick={() => router.push(`/profile/hosting/${eventId}`)}>
            Manage
          </Button>
          {chat}
        </div>
      </div>
    );
  }

  if (live && myStatus === "going") {
    return (
      <div className={bar}>
        <div className="mx-auto max-w-xl">
          {live.checkedIn ? (
            <div className="flex items-center gap-3 motion-safe:animate-[spuds-sheet_.16s_ease-out]">
              <div className="min-w-0 flex-1">
                <p className="font-display font-extrabold text-sprout-600">You&apos;re here</p>
                <p className="text-xs text-soil-800/70">{hereCount}</p>
              </div>
              {chat}
            </div>
          ) : (
            <>
              <Button className="w-full" size="lg" onClick={imHere} disabled={pending}>
                {pending ? "Checking in…" : "I'm here"}
              </Button>
              {error && (
                <p role="alert" className="mt-2 text-sm font-semibold text-red-600">
                  {error}
                </p>
              )}
            </>
          )}
          <p role="status" className="sr-only">
            {arrived && live.checkedIn ? `You're checked in. ${hereCount}.` : ""}
          </p>
        </div>
      </div>
    );
  }

  if (isHost) {
    return (
      <div className="above-nav fixed inset-x-0 z-30 border-t border-soil-800/5 bg-surface/95 p-4 backdrop-blur lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <div className="mx-auto flex max-w-xl gap-2">
          <Button
            className="flex-1"
            variant="outline"
            onClick={() => router.push(`/profile/hosting/${eventId}`)}
          >
            Manage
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
      // Straight to inviting friends: the moment they're most excited. For the
      // waitlist or a request, the action's response has already redrawn the bar.
      // Let the action settle first (see actionSettled): pushing in the same
      // tick made Next fetch the share page twice.
      if (result.status === "going") {
        await actionSettled();
        router.push(`/events/${eventId}/share?rsvp=1`);
      }
    });
  }

  return (
    <div className="above-nav fixed inset-x-0 z-30 border-t border-soil-800/5 bg-surface/95 p-4 backdrop-blur lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
      <div className="mx-auto max-w-xl space-y-3">
        {myStatus === "going" || myStatus === "waitlist" ? (
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <p className="font-display font-extrabold text-sprout-600">
                {myStatus === "going"
                  ? "You're going!"
                  : waitlistPosition
                    ? `You're #${waitlistPosition} on the waitlist`
                    : "You're on the waitlist"}
              </p>
              {myStatus === "waitlist" && (
                <p className="text-xs text-soil-800/70">
                  You move up automatically when a spot opens.
                </p>
              )}
            </div>
            {myStatus === "going" && canInvite && (
              <Button
                className="shrink-0"
                onClick={() => router.push(`/events/${eventId}/share`)}
              >
                <UserPlus className="size-4" /> Invite friends
              </Button>
            )}
          </div>
        ) : myStatus === "requested" ? (
          <div>
            <p className="font-display font-extrabold text-soil-800">
              Request sent
            </p>
            <p className="text-xs text-soil-800/70">
              We&apos;ll let you know when the host answers.
            </p>
          </div>
        ) : myStatus === "declined" ? (
          <div>
            <p className="font-display font-extrabold text-soil-800">
              The host couldn&apos;t fit you in this time
            </p>
            <p className="text-xs text-soil-800/70">
              <Link href="/discover" className="font-semibold text-spud-500">
                Find another party
              </Link>
            </p>
          </div>
        ) : !open ? (
          <Button className="w-full" size="lg" onClick={() => setOpen(true)}>
            {approval
              ? "Request to join"
              : spotsLeft > 0
              ? `Join this party · ${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left`
              : "Join waitlist"}
          </Button>
        ) : (
          <div className="space-y-3">
            <div>
              <p className="mb-2 text-sm font-semibold">
                Bringing anyone?
              </p>
              <div className="flex gap-2">
                {[0, 1, 2, 3].map((n) => (
                  <Chip
                    key={n}
                    selected={guests === n}
                    onClick={() => setGuests(n)}
                    className="flex-1 px-2"
                  >
                    {n === 0 ? "Just me" : `+${n}`}
                  </Chip>
                ))}
              </div>
            </div>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                approval
                  ? "Tell the host a bit about you — e.g. “Played Catan for years, happy to teach”"
                  : "Say hi to the host (optional) — e.g. “First timer, I main Kirby”"
              }
              className="min-h-16"
              maxLength={280}
            />
            {approval && (
              <p className="text-xs text-soil-800/70">
                The host approves each guest. You&apos;ll get the address once you&apos;re in.
              </p>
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
                {pending
                  ? approval
                    ? "Sending…"
                    : "Confirming…"
                  : approval
                    ? "Send request"
                    : "Confirm RSVP"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
