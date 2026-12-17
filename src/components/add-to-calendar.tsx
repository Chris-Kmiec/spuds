import { CalendarPlus, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * "Add to calendar" with a two-item menu. A <details> menu, so it works
 * before JavaScript loads. The .ics link opens Apple Calendar on iPhone and
 * Mac and imports into Outlook and most Android calendars.
 */
export function AddToCalendar({
  eventId,
  googleUrl,
  className,
  full = false,
}: {
  eventId: string;
  googleUrl: string;
  className?: string;
  /** Full-width outline button (share screen) instead of a text link. */
  full?: boolean;
}) {
  return (
    <details className={cn("group relative", className)}>
      <summary
        className={cn(
          "flex cursor-pointer list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden",
          full
            ? "h-11 justify-center rounded-xl border-2 border-soil-800/15 bg-surface px-6 text-sm font-semibold hover:border-spud-400 hover:text-spud-500"
            : "text-sm font-semibold text-spud-500 hover:text-spud-600",
        )}
      >
        <CalendarPlus className="size-4" /> Add to calendar
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
      </summary>
      <div
        className={cn(
          "absolute z-20 mt-2 w-56 overflow-hidden rounded-xl border border-soil-800/10 bg-surface py-1 shadow-lg",
          full && "left-1/2 -translate-x-1/2",
        )}
      >
        <a
          href={`/events/${eventId}/calendar.ics`}
          className="block px-4 py-2.5 text-sm hover:bg-soil-800/5"
        >
          Apple, Outlook or other
        </a>
        <a
          href={googleUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block px-4 py-2.5 text-sm hover:bg-soil-800/5"
        >
          Google Calendar
        </a>
      </div>
    </details>
  );
}
