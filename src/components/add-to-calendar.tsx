import { googleCalendarUrl, outlookCalendarUrl, type CalendarParty } from "@/lib/calendar";
import { CalendarPlus } from "lucide-react";

const link =
  "inline-flex h-11 items-center justify-center rounded-xl border-2 border-soil-800/15 bg-surface px-3 text-sm font-semibold transition-all hover:border-spud-400 hover:text-spud-500";

/**
 * Three ways to put a party in your calendar, shown once you're going.
 * Google and Outlook open their own "new event" page, filled in; Apple (and
 * anything else) downloads an .ics file from /events/:id/calendar.
 */
export function AddToCalendar({ party }: { party: CalendarParty }) {
  return (
    <div className="space-y-2">
      <p id="add-to-calendar" className="flex items-center gap-2 text-sm font-semibold">
        <CalendarPlus className="size-4" aria-hidden /> Add to your calendar
      </p>
      <div role="group" aria-labelledby="add-to-calendar" className="grid grid-cols-3 gap-2">
        <a href={googleCalendarUrl(party)} target="_blank" rel="noopener noreferrer" className={link}>
          Google
        </a>
        <a href={`/events/${party.id}/calendar`} className={link}>
          Apple
        </a>
        <a href={outlookCalendarUrl(party)} target="_blank" rel="noopener noreferrer" className={link}>
          Outlook
        </a>
      </div>
    </div>
  );
}
