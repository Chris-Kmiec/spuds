import { Avatar } from "@/components/ui/avatar";
import { PartyCover } from "@/components/party-cover";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EVENT_TYPE_LABELS } from "@/lib/constants";
import { REPEAT_BADGE } from "@/lib/repeat";
import type { ClanSummary, EventRow, PartySeries, Profile } from "@/lib/types";
import {
  cn,
  distanceMiles,
  formatEventDate,
  formatEventTime,
} from "@/lib/utils";
import { CalendarDays, MapPin, Shield, Star, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export type EventCardData = Omit<EventRow, "description" | "rules" | "equipment"> & {
  host: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
  going: number;
  hostRating?: number | null;
  /** The clan hosting it, if any. Left out where the clan is obvious. */
  clan?: ClanSummary | null;
  series?: PartySeries | null;
  /** a demo party, while the founder has demos labelled or hidden */
  example?: boolean;
};

export function EventCard({
  event,
  viewer,
  layout = "list",
}: {
  event: EventCardData;
  viewer?: { latitude: number | null; longitude: number | null } | null;
  layout?: "list" | "rail";
}) {
  const distance =
    viewer?.latitude != null &&
    viewer?.longitude != null &&
    event.latitude != null &&
    event.longitude != null
      ? distanceMiles(
          viewer.latitude,
          viewer.longitude,
          event.latitude,
          event.longitude
        )
      : null;

  const spotsLeft = event.capacity - event.going;

  // Fixed slots (DESIGN.md > Cards): every slot takes the same space on every
  // card, so cards side by side line up without measuring anything.
  return (
    <Link
      href={`/events/${event.id}`}
      className={cn("block h-full", layout === "rail" && "w-72 shrink-0")}
    >
      <Card className="flex h-full flex-col overflow-hidden transition-transform hover:-translate-y-0.5">
        <div className="relative h-36 w-full shrink-0 bg-cream-200">
          <PartyCover
            party={event}
            // Widest a card gets: a single column in a max-w-xl page (544 px);
            // a rail card is a fixed 288 px. Grids on wide screens are narrower
            // and get a slightly larger copy than they strictly need.
            sizes={layout === "rail" ? "288px" : "(max-width: 640px) 100vw, 544px"}
          />
          <div className="absolute inset-x-3 top-3 flex gap-2">
            <Badge className="shrink-0 bg-surface/90 text-soil-800/70 backdrop-blur">
              {EVENT_TYPE_LABELS[event.event_type]}
            </Badge>
            {event.example && (
              <Badge className="shrink-0 bg-surface/90 text-soil-800/70 backdrop-blur">
                Example
              </Badge>
            )}
            {event.series?.active && (
              <Badge className="min-w-0 bg-surface/90 text-soil-800/70 backdrop-blur">
                <span className="truncate">
                  {REPEAT_BADGE[event.series.frequency]}
                </span>
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-2.5 p-4">
          {/* Title: always two lines tall, clamped at two. */}
          <h3 className="line-clamp-2 min-h-11 font-display text-base font-extrabold leading-snug">
            {event.title}
          </h3>

          {/* Games: one row, two chips at most, the rest as "+N". */}
          <div className="flex h-6 min-w-0 gap-1.5 overflow-hidden">
            {/* The main game keeps its full name (up to 60%); the second gives way. */}
            {event.games.slice(0, 2).map((g, i) => (
              <Badge
                key={g}
                className={i === 0 ? "max-w-[60%] shrink-0" : "min-w-0"}
                title={g}
              >
                <span className="truncate">{g}</span>
              </Badge>
            ))}
            {event.games.length > 2 && (
              <Badge className="shrink-0">
                +{event.games.length - 2}
                <span className="sr-only"> more games</span>
              </Badge>
            )}
          </div>

          <div className="space-y-1 text-sm text-soil-800/70">
            <div className="flex h-5 min-w-0 items-center gap-1.5">
              <CalendarDays className="size-4 shrink-0 text-soil-800/40" />
              <span className="truncate">
                {formatEventDate(event.start_time, event.timezone)} ·{" "}
                {formatEventTime(event.start_time, event.timezone)}
              </span>
            </div>
            <div className="flex h-5 min-w-0 items-center gap-1.5">
              <MapPin className="size-4 shrink-0 text-soil-800/40" />
              <span className="truncate">
                {event.location_name ?? "Location TBA"}
              </span>
              {distance != null && (
                <span className="shrink-0 text-soil-800/70">
                  · {distance.toFixed(1)} mi
                </span>
              )}
            </div>
            {/* Clan: its line is reserved on every card, empty when there's no clan. */}
            <div
              className="flex h-5 min-w-0 items-center gap-1.5"
              aria-hidden={event.clan ? undefined : true}
            >
              {event.clan && (
                <>
                  {event.clan.image_url ? (
                    // A 16 px badge: fetch a 16-32 px copy, never the clan's full picture.
                    <Image
                      src={event.clan.image_url}
                      alt=""
                      width={16}
                      height={16}
                      className="size-4 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <Shield className="size-4 shrink-0 text-soil-800/40" />
                  )}
                  <span className="truncate font-semibold">
                    {event.clan.name}
                  </span>
                  <span className="shrink-0 text-soil-800/70">
                    · clan party
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Footer: pinned to the bottom so stretched cards keep it aligned. */}
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-soil-800/5 pt-2.5">
            <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-soil-800/70">
              <Avatar
                src={event.host.avatar_url}
                name={event.host.display_name ?? event.host.username}
                size="sm"
              />
              <span className="truncate">
                {event.host.display_name ?? event.host.username}
              </span>
              {event.hostRating != null && event.hostRating > 0 && (
                <span className="flex shrink-0 items-center gap-0.5">
                  <Star className="size-3.5 fill-amber-400 text-amber-400" />
                  {Number(event.hostRating).toFixed(1)}
                </span>
              )}
            </div>
            <div
              className={cn(
                "flex shrink-0 items-center gap-1 text-xs font-bold",
                spotsLeft <= 2 ? "text-soil-800" : "text-sprout-600"
              )}
            >
              <Users className="size-3.5" />
              {event.going}/{event.capacity}
            </div>
          </div>
        </div>
      </Card>
    </Link>
  );
}
