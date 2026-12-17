import { GuestJoinPanel } from "./guest-join-panel";
import { describeParty, loadInviter, loadParty } from "./load-party";
import { CancelRsvp } from "./cancel-rsvp";
import { RsvpPanel } from "./rsvp-panel";
import { ReviewForm } from "./review-form";
import { ViewTracker } from "./view-tracker";
import { ShareButton } from "@/components/share-button";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getCurrentProfile, getPartyLocation } from "@/lib/data";
import { eventContentCopy, EVENT_TYPE_LABELS } from "@/lib/constants";
import { describeRepeat } from "@/lib/repeat";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Review } from "@/lib/types";
import {
  formatEventDate,
  formatEventTime,
  formatPrice,
  inviterUsername,
  partyInvitePath,
  timeZoneLabel,
} from "@/lib/utils";
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  Dices,
  Gamepad2,
  Pencil,
  Repeat,
  Trophy,
  Tv,
  MapPin,
  MessageCircle,
  Shield,
  ShieldCheck,
  Star,
  Ticket,
  UserCheck,
  Users,
  Wrench,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { isCheckInOpen } from "@/lib/attendance";
import { partyCrew } from "@/lib/crew";
import { notFound, redirect } from "next/navigation";

type Params = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ join?: string; from?: string }>;
};

/** What Discord, iMessage and friends show when a party link is pasted. */
export async function generateMetadata({
  params,
  searchParams,
}: Params): Promise<Metadata> {
  const event = await loadParty((await params).id);
  if (!event) return { title: "Party not found" };

  const inviter = await loadInviter(inviterUsername((await searchParams).from));
  const description = describeParty(event);
  // "Dana invited you to Smash Night" reads warmer in a group chat.
  const shareTitle = inviter
    ? `${inviter.display_name ?? inviter.username} invited you to ${event.title}`
    : event.title;
  return {
    title: event.title,
    description,
    openGraph: {
      title: shareTitle,
      description,
      type: "website",
      siteName: "Spuds",
      url: `/events/${event.id}`,
    },
    twitter: { card: "summary_large_image", title: shareTitle, description },
  };
}

// Guests see at most this many faces, never names — the page is public.
const GUEST_AVATAR_LIMIT = 8;

export default async function EventDetailPage({
  params,
  searchParams,
}: Params) {
  const { id } = await params;
  const { join, from } = await searchParams;
  const supabase = await createClient();
  const { profile: viewer } = await getCurrentProfile();

  // Signed in from a shared link but never finished setup: do that first,
  // then come straight back.
  if (viewer && !viewer.onboarded) {
    const back = new URLSearchParams();
    if (join) back.set("join", join);
    if (inviterUsername(from)) back.set("from", inviterUsername(from)!);
    const query = back.toString();
    redirect(
      `/onboarding?next=${encodeURIComponent(`/events/${id}${query ? `?${query}` : ""}`)}`
    );
  }

  const event = await loadParty(id);
  if (!event) notFound();

  const isGuest = !viewer;
  const going = event.attendees.filter((a) => a.status === "going");
  const spotsLeft = Math.max(0, event.capacity - going.length);
  const myRsvp = viewer
    ? (event.attendees.find((a) => a.user_id === viewer.id)?.status ?? null)
    : null;

  // Where the viewer sits in the waitlist queue (oldest RSVP = #1).
  const waitlist = event.attendees
    .filter((a) => a.status === "waitlist")
    .sort((a, b) => a.joined_at.localeCompare(b.joined_at));
  const waitlistPosition =
    myRsvp === "waitlist"
      ? waitlist.findIndex((a) => a.user_id === viewer?.id) + 1
      : null;
  const isHost = viewer?.id === event.host_id;
  // Who shared the link. Shown to anyone it might still persuade: not the
  // sharer themselves, and not people already going.
  const inviter = await loadInviter(inviterUsername(from));
  const showInviter =
    inviter &&
    inviter.id !== viewer?.id &&
    !isHost &&
    myRsvp !== "going" &&
    myRsvp !== "waitlist";
  const inviterName = inviter
    ? (inviter.display_name ?? inviter.username)
    : "";
  const inviterIsHost = inviter?.id === event.host_id;
  const inviterGoing =
    !!inviter &&
    event.attendees.some(
      (a) => a.user_id === inviter.id && a.status === "going"
    );
  const isPast =
    event.status === "completed" ||
    new Date(event.end_time ?? event.start_time) < new Date();

  const [{ data: hostStats }, { data: hostReviews }, { data: conversation }, followsRes, myReviewRes, location] =
    await Promise.all([
      supabase
        .from("host_stats")
        .select("*")
        .eq("host_id", event.host_id)
        .maybeSingle(),
      supabase
        .from("reviews")
        .select("*, reviewer:profiles!reviews_reviewer_id_fkey(*)")
        .eq("reviewed_user_id", event.host_id)
        .order("created_at", { ascending: false })
        .limit(3),
      viewer
        ? supabase
            .from("conversations")
            .select("id")
            .eq("event_id", event.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      viewer
        ? supabase
            .from("follows")
            .select("following_id")
            .eq("follower_id", viewer.id)
        : Promise.resolve({ data: [] }),
      viewer
        ? supabase
            .from("reviews")
            .select("id")
            .eq("event_id", event.id)
            .eq("reviewer_id", viewer.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      // Exact address: the database only returns it to the host and
      // confirmed guests.
      viewer ? getPartyLocation(event.id) : Promise.resolve(null),
    ]);

  const iFollow = new Set(
    (followsRes.data ?? []).map((f: { following_id: string }) => f.following_id)
  );
  const friendsGoing = going.filter(
    (a) => iFollow.has(a.user_id) && a.user_id !== viewer?.id
  );
  const avgRating = Number(hostStats?.avg_rating ?? 0);
  const reviewCount = Number(hostStats?.review_count ?? 0);
  const hostedCount = Number(hostStats?.events_hosted ?? 0);
  const canChat = isHost || myRsvp === "going";
  const canReview =
    isPast && !isHost && myRsvp === "going" && !myReviewRes.data;
  const hostName = event.host.display_name ?? event.host.username;
  const crew = partyCrew(event, viewer?.id ?? null);
  const showCrew =
    crew.isMember &&
    crew.others.length > 0 &&
    event.status !== "cancelled" &&
    new Date(event.start_time) <= new Date();
  const area = event.area;

  // Profiles are behind sign-in, so guests get the same avatar, unlinked.
  const hostAvatar = (
    <Avatar src={event.host.avatar_url} name={hostName} size="lg" />
  );

  return (
    <div className="-mx-4 -mt-4 pb-28">
      {!isHost && <ViewTracker eventId={event.id} />}
      {/* hero */}
      <div className="relative h-64 w-full bg-cream-200">
        {event.image_url && (
          <Image
            src={event.image_url}
            alt={event.title}
            fill
            sizes="(max-width: 640px) 100vw, 640px"
            className="object-cover"
            priority
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent" />
        {isGuest ? (
          <Link
            href="/"
            className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1.5 font-display text-lg font-black text-spud-400 shadow backdrop-blur"
          >
            Spuds
          </Link>
        ) : (
          <Link
            href="/discover"
            className="absolute left-4 top-4 rounded-full bg-white/90 p-2 shadow backdrop-blur"
            aria-label="Back to discover"
          >
            <ArrowLeft className="size-5" />
          </Link>
        )}
        <div className="absolute right-4 top-4 flex gap-2">
          {isHost && !isPast && (
            <Link
              href={`/events/${event.id}/edit`}
              className="flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-2 text-sm font-semibold shadow backdrop-blur"
            >
              <Pencil className="size-4" /> Edit
            </Link>
          )}
          {isHost &&
            event.status !== "cancelled" &&
            isCheckInOpen(event.start_time, event.end_time) && (
              <Link
                href={`/profile/hosting#party-${event.id}`}
                className="flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-2 text-sm font-semibold shadow backdrop-blur"
              >
                <UserCheck className="size-4" /> Check in
              </Link>
            )}
          {!isPast && (
            <ShareButton
              path={partyInvitePath(event.id, viewer?.username)}
              title={event.title}
            />
          )}
        </div>
        <div className="absolute bottom-4 left-4 right-4">
          <div className="mb-2 flex gap-2">
            <Badge
              tone={Number(event.price) === 0 ? "positive" : "neutral"}
              className={Number(event.price) !== 0 ? "bg-white/90 text-soil-800/70" : undefined}
            >
              {formatPrice(event.price)}
            </Badge>
            <Badge className="bg-white/90 text-soil-800/70">
              {EVENT_TYPE_LABELS[event.event_type]}
            </Badge>
            {isPast && (
              <Badge className="bg-white/90 text-soil-800/70">Past party</Badge>
            )}
          </div>
          <h1 className="font-display text-2xl font-black text-white drop-shadow">
            {event.title}
          </h1>
        </div>
      </div>

      <div className="space-y-4 px-4 pt-4">
        {showInviter && inviter && (
          <Card className="flex items-center gap-3 p-4">
            <Avatar src={inviter.avatar_url} name={inviterName} />
            <div className="min-w-0 flex-1">
              <p className="font-display font-extrabold">
                {inviterName} invited you
              </p>
              <p className="text-sm text-soil-800/60">
                {inviterIsHost
                  ? `${inviterName} is hosting. Come play!`
                  : inviterGoing
                    ? `${inviterName} is going. Come along!`
                    : "Thought you'd be into this one."}
              </p>
            </div>
          </Card>
        )}

        {/* when & where */}
        <Card className="space-y-3 p-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-soil-800/5 p-2.5">
              <CalendarDays className="size-5 text-soil-800/60" />
            </div>
            <div>
              <p className="font-semibold">
                {formatEventDate(event.start_time, event.timezone)}
              </p>
              <p className="text-sm text-soil-800/60">
                {formatEventTime(event.start_time, event.timezone)}
                {event.end_time &&
                  ` – ${formatEventTime(event.end_time, event.timezone)}`}{" "}
                <span className="text-soil-800/50">
                  {timeZoneLabel(event.start_time, event.timezone)}
                </span>
              </p>
              {event.series?.active && (
                <p className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-soil-800/70">
                  <Repeat className="size-3.5" />
                  {describeRepeat(
                    event.series.frequency,
                    event.start_time,
                    event.timezone
                  )}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-soil-800/5 p-2.5">
              <MapPin className="size-5 text-soil-800/60" />
            </div>
            <div>
              <p className="font-semibold">
                {event.location_name ?? area ?? "Location TBA"}
              </p>
              {location?.address ? (
                <p className="text-sm text-soil-800/60">{location.address}</p>
              ) : (
                <>
                  {area && event.location_name && (
                    <p className="text-sm text-soil-800/60">{area}</p>
                  )}
                  {!isHost && myRsvp !== "going" && (
                    <p className="text-xs text-soil-800/50">
                      Exact address shared once you&apos;re going
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-soil-800/5 p-2.5">
              <Ticket className="size-5 text-soil-800/60" />
            </div>
            <div>
              <p className="font-semibold">
                {going.length} going · {spotsLeft} spots left
              </p>
              <p className="text-sm text-soil-800/60">
                Capacity {event.capacity}
              </p>
            </div>
          </div>
        </Card>

        {/* description */}
        {event.description && (
          <Card className="p-5">
            <h2 className="mb-2 font-display text-lg font-extrabold">
              About this party
            </h2>
            <p className="whitespace-pre-line text-soil-800/80">
              {event.description}
            </p>
          </Card>
        )}

        {/* the experience */}
        <Card className="space-y-4 p-5">
          <div>
            <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-extrabold">
              {event.event_type === "watch_party" ? (
                <Tv className="size-5 text-soil-800/40" />
              ) : event.event_type === "sports_party" ? (
                <Trophy className="size-5 text-soil-800/40" />
              ) : event.event_type === "board_game" ? (
                <Dices className="size-5 text-soil-800/40" />
              ) : (
                <Gamepad2 className="size-5 text-soil-800/40" />
              )}{" "}
              {eventContentCopy(event.event_type).sectionTitle}
            </h2>
            <div className="flex flex-wrap gap-2">
              {event.games.map((g) => (
                <Badge key={g}>{g}</Badge>
              ))}
              {event.platforms.map((p) => (
                <Badge key={p}>{p}</Badge>
              ))}
            </div>
          </div>
          {event.equipment && (
            <div>
              <h3 className="mb-1 flex items-center gap-2 font-semibold">
                <Wrench className="size-4 text-soil-800/50" />{" "}
                {event.event_type !== "gaming_party"
                  ? "Setup"
                  : "Equipment"}
              </h3>
              <p className="text-sm text-soil-800/70">{event.equipment}</p>
            </div>
          )}
          {event.rules && (
            <div>
              <h3 className="mb-1 font-semibold">House rules</h3>
              <p className="text-sm text-soil-800/70">{event.rules}</p>
            </div>
          )}
        </Card>

        {/* host / trust */}
        <Card className="p-5">
          <div className="flex items-center gap-3">
            {isGuest ? (
              hostAvatar
            ) : (
              <Link href={`/profile/${event.host.username}`}>{hostAvatar}</Link>
            )}
            <div className="flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-soil-800/50">
                Hosted by
              </p>
              {isGuest ? (
                <p className="font-display font-extrabold">{hostName}</p>
              ) : (
                <Link
                  href={`/profile/${event.host.username}`}
                  className="font-display font-extrabold"
                >
                  {hostName}
                </Link>
              )}
              <div className="flex items-center gap-2 text-sm text-soil-800/60">
                {reviewCount > 0 ? (
                  <span className="flex items-center gap-1">
                    <Star className="size-4 fill-amber-400 text-amber-400" />
                    {avgRating.toFixed(1)} · {reviewCount}{" "}
                    {reviewCount === 1 ? "review" : "reviews"}
                  </span>
                ) : (
                  <span>New host</span>
                )}
                {hostedCount > 1 && (
                  <span>
                    · {hostedCount} parties hosted
                  </span>
                )}
              </div>
            </div>
          </div>

          {event.clan && (
            <Link
              href={`/clans/${event.clan.slug}`}
              className="mt-4 flex items-center gap-3 rounded-2xl bg-cream-100 p-3 transition-colors hover:bg-cream-200"
            >
              {event.clan.image_url ? (
                <img
                  src={event.clan.image_url}
                  alt=""
                  className="size-10 shrink-0 rounded-xl object-cover"
                />
              ) : (
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white">
                  <Shield className="size-5 text-soil-800/50" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-soil-800/50">
                  Clan party
                </p>
                <p className="truncate font-display font-extrabold">
                  {event.clan.name}
                </p>
              </div>
              <ChevronRight className="size-5 shrink-0 text-soil-800/40" />
            </Link>
          )}

          {hostReviews && hostReviews.length > 0 && (
            <div className="mt-4 space-y-3 border-t border-soil-800/5 pt-4">
              {(hostReviews as unknown as (Review & { reviewer: Profile })[]).map(
                (r) => (
                  <div key={r.id} className="text-sm">
                    <div className="flex items-center gap-2">
                      <Avatar
                        src={r.reviewer?.avatar_url}
                        name={r.reviewer?.display_name ?? "Player"}
                        size="sm"
                      />
                      <span className="font-semibold">
                        {r.reviewer?.display_name ?? r.reviewer?.username}
                      </span>
                      <span className="flex items-center gap-0.5 text-amber-500">
                        <Star className="size-3.5 fill-amber-400 text-amber-400" />
                        {r.rating}
                      </span>
                    </div>
                    {r.comment && (
                      <p className="mt-1 text-soil-800/70">{r.comment}</p>
                    )}
                  </div>
                )
              )}
            </div>
          )}
        </Card>

        {/* social proof */}
        <Card className="p-5">
          <h2 className="mb-3 font-display text-lg font-extrabold">
            Who&apos;s going ({going.length})
          </h2>
          {friendsGoing.length > 0 && (
            <p className="mb-3 rounded-xl bg-sprout-100 px-3 py-2 text-sm font-semibold text-sprout-600">
              {friendsGoing
                .map((a) => a.profile.display_name ?? a.profile.username)
                .slice(0, 2)
                .join(" and ")}
              {friendsGoing.length > 2 && ` +${friendsGoing.length - 2} more`}{" "}
              you follow {friendsGoing.length === 1 ? "is" : "are"} going
            </p>
          )}
          {going.length === 0 ? (
            <p className="text-sm text-soil-800/60">
              Be the first to join — someone has to start the party.
            </p>
          ) : isGuest ? (
            <div className="flex items-center">
              <div className="flex -space-x-2">
                {going.slice(0, GUEST_AVATAR_LIMIT).map((a) => (
                  <Avatar
                    key={a.id}
                    src={a.profile.avatar_url}
                    name={a.profile.display_name ?? a.profile.username}
                  />
                ))}
              </div>
              {going.length > GUEST_AVATAR_LIMIT && (
                <span className="ml-3 text-sm font-semibold text-soil-800/60">
                  +{going.length - GUEST_AVATAR_LIMIT} more
                </span>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              {going.map((a) => (
                <Link
                  key={a.id}
                  href={`/profile/${a.profile.username}`}
                  className="flex w-16 flex-col items-center gap-1 text-center"
                >
                  <Avatar
                    src={a.profile.avatar_url}
                    name={a.profile.display_name ?? a.profile.username}
                  />
                  <span className="w-full truncate text-[11px] font-semibold text-soil-800/70">
                    {(a.profile.display_name ?? a.profile.username).split(" ")[0]}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Card>

        {/* the pitch, for people who arrived from a shared link */}
        {isGuest && (
          <Card className="space-y-4 p-5">
            <div>
              <h2 className="font-display text-lg font-extrabold">
                New to Spuds?
              </h2>
              <p className="mt-1 text-sm text-soil-800/70">
                Spuds is how gamers make real-life friends: local parties for
                video games, tabletop, sports, and watch nights, hosted by players
                you can check out first.
              </p>
            </div>
            {[
              {
                icon: MapPin,
                title: "Parties near you",
                body: "Game nights, tabletop sessions, game-day hangs, and watch parties in your city, every week.",
              },
              {
                icon: ShieldCheck,
                title: "Hosts you can trust",
                body: "Every host has a profile and reviews from people who showed up.",
              },
              {
                icon: MessageCircle,
                title: "Meet the group before you go",
                body: "RSVP and you're in the party chat, so you know someone when you walk in.",
              },
            ].map(({ icon: Icon, title, body }) => (
              <div key={title} className="flex gap-3">
                <div className="h-fit rounded-xl bg-soil-800/5 p-2.5">
                  <Icon className="size-5 text-soil-800/60" />
                </div>
                <div>
                  <p className="font-semibold">{title}</p>
                  <p className="text-sm text-soil-800/60">{body}</p>
                </div>
              </div>
            ))}
          </Card>
        )}

        {/* event chat */}
        {canChat && conversation && (
          <Link href={`/messages/${conversation.id}`} className="block">
            <Button variant="outline" className="w-full">
              <MessageCircle className="size-4" /> Open party chat
            </Button>
          </Link>
        )}

        {!isHost && !isPast && (myRsvp === "going" || myRsvp === "waitlist") && (
          <CancelRsvp eventId={event.id} waitlisted={myRsvp === "waitlist"} />
        )}

        {/* after-party: follow the people you played with */}
        {showCrew && (
          <Link href={`/events/${event.id}/crew`} className="block">
            <Card className="flex items-center gap-3 p-4 hover:ring-2 hover:ring-spud-400">
              <div className="rounded-xl bg-soil-800/5 p-2.5">
                <Users className="size-5 text-soil-800/60" />
              </div>
              <div className="flex-1">
                <p className="font-semibold">Who did you play with?</p>
                <p className="text-xs text-soil-800/50">
                  Follow the crew so you can find them next time
                </p>
              </div>
              <ChevronRight className="size-5 text-soil-800/40" />
            </Card>
          </Link>
        )}

        {/* review after the event */}
        {canReview && (
          <div id="review" className="scroll-mt-4">
            <ReviewForm
              eventId={event.id}
              hostId={event.host_id}
              hostName={hostName}
            />
          </div>
        )}
      </div>

      {isGuest ? (
        <GuestJoinPanel
          eventId={event.id}
          from={inviter?.username ?? null}
          spotsLeft={spotsLeft}
          isPast={isPast}
        />
      ) : (
        <RsvpPanel
          eventId={event.id}
          myStatus={myRsvp}
          spotsLeft={spotsLeft}
          waitlistPosition={waitlistPosition}
          isHost={isHost}
          isPast={isPast}
          autoOpen={
            join === "1" && myRsvp !== "going" && myRsvp !== "waitlist"
          }
        />
      )}
    </div>
  );
}
