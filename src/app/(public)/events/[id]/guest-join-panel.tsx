import { Button } from "@/components/ui/button";
import Link from "next/link";

/**
 * What a logged-out visitor sees instead of the RSVP panel. Joining sends
 * them through sign-up and onboarding, then straight back here with the
 * RSVP sheet already open.
 */
export function GuestJoinPanel({
  eventId,
  from,
  spotsLeft,
  isPast,
  approval = false,
}: {
  eventId: string;
  /** Who shared the link, kept through sign-up so the banner stays. */
  from: string | null;
  spotsLeft: number;
  isPast: boolean;
  /** The host approves guests: the button asks rather than joins. */
  approval?: boolean;
}) {
  const next = encodeURIComponent(
    isPast
      ? "/discover"
      : `/events/${eventId}?join=1${from ? `&from=${encodeURIComponent(from)}` : ""}`
  );

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-soil-800/5 bg-surface/95 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
      <div className="mx-auto max-w-xl space-y-2 text-center">
        <Link href={`/signup?next=${next}`} className="block">
          <Button className="w-full" size="lg">
            {isPast
              ? "Find parties near you"
              : approval
                ? "Request to join"
                : spotsLeft > 0
                ? `Join this party · ${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left`
                : "Join the waitlist"}
          </Button>
        </Link>
        <p className="text-xs text-soil-800/70">
          Free, and quick with Discord. Already on Spuds?{" "}
          <Link
            href={`/login?next=${next}`}
            className="whitespace-nowrap font-semibold text-spud-500"
          >
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
