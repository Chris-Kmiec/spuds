import { Avatar } from "@/components/ui/avatar";
import { isLiveNow } from "@/lib/live";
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
import Link from "next/link";

export type EventCardData = EventRow & {
  host: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
  going: number;
  hostRating?: number | null;
  /** The clan hosting it, if any. Left out where the clan is obvious. */
  clan?: ClanSummary | null;
  series?: PartySeries | null;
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

  return (
    <Link
      href={`/events/${event.id}`}
      className={cn("block", layout === "rail" && "w-72 shrink-0")}
    >
      <Card className="overflow-hidden transition-transform hover:-translate-y-0.5">
        <div className="relative h-36 w-full bg-cream-200">
          <PartyCover party={event} sizes="(max-width: 640px) 100vw, 320px" />
          <div className="absolute left-3 top-3 flex gap-2">
            {event.status === "published" && isLiveNow(event.start_time, event.end_time) && (
              <Badge className="flex items-center gap-1.5 bg-spud-400 text-white">
                <span className="size-1.5 rounded-full bg-white" aria-hidden />
                Live
              </Badge>
            )}
            <Badge className="bg-surface/90 text-soil-800/70 backdrop-blur">
              {EVENT_TYPE_LABELS[event.event_type]}
            </Badge>
            {event.series?.active && (
              <Badge className="bg-surface/90 text-soil-800/70 backdrop-blur">
                {REPEAT_BADGE[event.series.frequency]}
              </Badge>
            )}
          </div>
        </div>

        <div className="space-y-2.5 p-4">
          <h3 className="line-clamp-2 font-display text-base font-extrabold leading-snug">
            {event.title}
          </h3>

          {event.clan && (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-soil-800/70">
              {event.clan.image_url ? (
                <img
                  src={event.clan.image_url}
                  alt=""
                  className="size-5 shrink-0 rounded-md object-cover"
                />
              ) : (
                <Shield className="size-4 shrink-0 text-soil-800/40" />
              )}
              <span className="truncate">{event.clan.name}</span>
              <span className="shrink-0 font-normal text-soil-800/50">
                · clan party
              </span>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {event.games.slice(0, 2).map((g) => (
              <Badge key={g}>{g}</Badge>
            ))}
            {event.games.length > 2 && (
              <Badge>+{event.games.length - 2}</Badge>
            )}
          </div>

          <div className="space-y-1 text-sm text-soil-800/70">
            <div className="flex items-center gap-1.5">
              <CalendarDays className="size-4 shrink-0 text-soil-800/40" />
              {formatEventDate(event.start_time, event.timezone)} ·{" "}
              {formatEventTime(event.start_time, event.timezone)}
            </div>
            <div className="flex items-center gap-1.5">
              <MapPin className="size-4 shrink-0 text-soil-800/40" />
              <span className="truncate">
                {event.location_name ?? "Location TBA"}
              </span>
              {distance != null && (
                <span className="shrink-0 text-soil-800/50">
                  · {distance.toFixed(1)} mi
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-soil-800/5 pt-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-soil-800/70">
              <Avatar
                src={event.host.avatar_url}
                name={event.host.display_name ?? event.host.username}
                size="sm"
              />
              <span className="truncate">
                {event.host.display_name ?? event.host.username}
              </span>
              {event.hostRating != null && event.hostRating > 0 && (
                <span className="flex items-center gap-0.5 text-amber-500">
                  <Star className="size-3.5 fill-amber-400 text-amber-400" />
                  {Number(event.hostRating).toFixed(1)}
                </span>
              )}
            </div>
            <div
              className={cn(
                "flex items-center gap-1 text-xs font-bold",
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
