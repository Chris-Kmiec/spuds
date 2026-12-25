import { LiveRefresh, UndoMyCheckIn } from "./live-controls";
import { Mascot } from "@/components/brand";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { headcount, type LivePerson } from "@/lib/live";
import Link from "next/link";

function HereRow({ person }: { person: LivePerson }) {
  return (
    <li className="flex min-h-16 items-center gap-3 motion-safe:animate-[spuds-sheet_.24s_ease-out]">
      <Link
        href={`/profile/${person.username}`}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-2"
      >
        <Avatar src={person.avatarUrl} name={person.name} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-base font-semibold">
              {person.name}
              {person.guests > 0 && (
                <span className="font-normal text-soil-800/70"> +{person.guests}</span>
              )}
            </span>
            {person.isHost && <Badge className="shrink-0">Host</Badge>}
            {person.isYou && <Badge className="shrink-0">You</Badge>}
          </span>
          {person.bio && (
            <span className="line-clamp-2 text-sm text-soil-800/70">{person.bio}</span>
          )}
          {person.caption && (
            <span className="block truncate text-xs text-soil-800/70">{person.caption}</span>
          )}
        </span>
      </Link>
    </li>
  );
}

/**
 * Live mode on the party page: who's here, and who's on their way. Shown to
 * the host and going guests from 30 minutes before the start until the party
 * ends, in place of "Who's going". A short bio and a game in common sit under
 * each name, so two people who have just met have something to start with.
 *
 * Checking in is the guests' job, not the host's: the host sees the same
 * list and only a link to fix it.
 *
 * Everyone going sees the list whether or not they have checked in: hiding
 * it would only push people to tap "I'm here" from the sofa.
 */
export function LiveSection({
  eventId,
  here,
  onTheirWay,
  isHost,
  checkedIn,
  presenceSignature,
}: {
  eventId: string;
  here: LivePerson[];
  onTheirWay: LivePerson[];
  isHost: boolean;
  /** the viewer has tapped "I'm here" (always false for the host) */
  checkedIn: boolean;
  /** the check-ins this render shows, for the poll to compare against */
  presenceSignature: string;
}) {
  const guestsHere = here.filter((p) => !p.isHost);
  const onlyYou = checkedIn && guestsHere.length === 1;
  const others = headcount(here.filter((p) => !p.isYou));

  return (
    <section
      aria-labelledby="whos-here"
      className="mt-6 rounded-card bg-surface p-4 shadow-sm shadow-soil-800/5"
    >
      <LiveRefresh eventId={eventId} signature={presenceSignature} />
      {/* The heading takes focus after "I'm here", so a screen reader lands on the list. */}
      <h2 id="whos-here" tabIndex={-1} className="font-display text-xl font-extrabold outline-none">
        Who&apos;s here ({headcount(here)})
      </h2>
      <p className="mt-1 text-sm text-soil-800/70">
        {isHost
          ? "Guests check themselves in as they arrive. Nothing for you to do."
          : checkedIn
            ? onlyYou
              ? "You're the first guest here. Everyone else shows up here as they arrive."
              : "Say hi. A tap on anyone opens their profile."
            : guestsHere.length === 0
              ? "Nobody's checked in yet. Tap I'm here when you arrive."
              : `${others} ${others === 1 ? "person is" : "people are"} here. Tap I'm here when you arrive.`}
      </p>

      {onlyYou && (
        <div className="flex justify-center py-2">
          <Mascot className="size-16" />
        </div>
      )}

      <ul className="mt-2 divide-y divide-soil-800/5">
        {here.map((person) => (
          <HereRow key={person.userId} person={person} />
        ))}
      </ul>

      {onTheirWay.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold text-soil-800/70">
            On their way ({headcount(onTheirWay)})
          </h3>
          <ul className="mt-1">
            {onTheirWay.map((person) => (
              <li key={person.userId} className="flex min-h-11 items-center gap-3">
                <Link
                  href={`/profile/${person.username}`}
                  className="flex min-w-0 flex-1 items-center gap-3 py-1.5"
                >
                  <Avatar src={person.avatarUrl} name={person.name} size="sm" />
                  <span className="truncate text-sm text-soil-800/70">
                    {person.name}
                    {person.guests > 0 && ` +${person.guests}`}
                    {person.isYou && " (you)"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {checkedIn && <UndoMyCheckIn eventId={eventId} />}
      {isHost && (
        <p className="pt-2 text-sm text-soil-800/70">
          Someone listed who isn&apos;t here, or here but not listed?{" "}
          <Link href={`/profile/hosting/${eventId}`} className="font-semibold text-spud-500 underline">
            Fix the list
          </Link>
        </p>
      )}
    </section>
  );
}
