import { Logo } from "@/components/brand";
import { GuestJoinPanel } from "./guest-join-panel";
import { PartyCover } from "@/components/party-cover";
import { describeParty, loadInviter, loadParty } from "./load-party";
import { CancelRsvp } from "./cancel-rsvp";
import { RsvpPanel } from "./rsvp-panel";
import { ReviewForm } from "./review-form";
import { ViewTracker } from "./view-tracker";
import { ShareButton } from "@/components/share-button";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  Radio,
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
import Link from "next/link";
import { isCheckInOpen } from "@/lib/attendance";
import { AddToCalendar } from "@/components/add-to-calendar";
import { googleCalendarUrl } from "@/lib/calendar";
import { isLiveNow, isPartyModeOpen, livePhase } from "@/lib/live";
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
  const partyModeOpen =
    canChat &&
    event.status !== "cancelled" &&
    isPartyModeOpen(event.start_time, event.end_time);
  const liveNow =
    event.status === "published" && isLiveNow(event.start_time, event.end_time);
  const nowPlaying = liveNow ? (event.now_playing ?? null) : null;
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

  const typeIcon =
    event.event_type === "watch_party"
      ? Tv
      : event.event_type === "sports_party"
        ? Trophy
        : event.event_type === "board_game"
          ? Dices
          : Gamepad2;
  const TypeIcon = typeIcon;
  const isFree = Number(event.price) === 0;
  const spotsLine =
    spotsLeft > 0
      ? `${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left`
      : "Full, waitlist open";

  const calendarUrl = googleCalendarUrl({
    id: event.id,
    title: event.title,
    description: event.description,
    start_time: event.start_time,
    end_time: event.end_time,
    location_name: event.location_name,
    place: location?.address ?? area,
  });
  const facts = (
    <div className="space-y-4">
      <Fact icon={CalendarDays}>
        <p className="font-semibold">
          {formatEventDate(event.start_time, event.timezone)}
        </p>
        <p className="text-sm text-soil-800/60">
          {formatEventTime(event.start_time, event.timezone)}
          {event.end_time &&
            ` – ${formatEventTime(event.end_time, event.timezone)}`}{" "}
          {timeZoneLabel(event.start_time, event.timezone)}
        </p>
        {event.series?.active && (
          <p className="mt-0.5 flex items-center gap-1 text-sm font-medium text-soil-800/70">
            <Repeat className="size-3.5" />
            {describeRepeat(event.series.frequency, event.start_time, event.timezone)}
          </p>
        )}
        {!isPast && event.status !== "cancelled" && (
          <AddToCalendar eventId={event.id} googleUrl={calendarUrl} className="mt-1.5" />
        )}
      </Fact>
      <Fact icon={MapPin}>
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
              <p className="text-sm text-soil-800/60">
                Exact address shared once you&apos;re going
              </p>
            )}
          </>
        )}
      </Fact>
      <Fact icon={Ticket}>
        <p className="font-semibold">
          {going.length} going · {spotsLine}
        </p>
        <p className="text-sm text-soil-800/60">
          {formatPrice(event.price)} · {event.capacity} spots in total
        </p>
      </Fact>
    </div>
  );

  const goingFaces =
    going.length === 0 ? null : (
      <div className="flex items-center">
        <div className="flex -space-x-2">
          {going.slice(0, 5).map((a) => (
            <Avatar
              key={a.id}
              src={a.profile.avatar_url}
              name={a.profile.display_name ?? a.profile.username}
              size="sm"
            />
          ))}
        </div>
        <span className="ml-3 text-sm text-soil-800/60">
          {going.length} going
        </span>
      </div>
    );

  return (
    <div className="-mx-4 -mt-4 pb-28 lg:mx-0 lg:mt-0 lg:pb-16">
      {!isHost && <ViewTracker eventId={event.id} />}

      {/* photo */}
      <div className="relative h-64 w-full overflow-hidden bg-cream-200 sm:h-80 lg:mt-2 lg:h-[420px] lg:rounded-card">
        <PartyCover
          party={event}
          sizes="(max-width: 1024px) 100vw, 1152px"
          priority
        />
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/30 to-transparent" />
        {isGuest ? (
          <Link
            href="/"
            className="absolute left-4 top-4 rounded-xl bg-surface/90 py-1 pl-1.5 pr-3 shadow backdrop-blur"
            aria-label="Spuds home"
          >
            <Logo markClassName="size-7" />
          </Link>
        ) : (
          <Link
            href="/discover"
            className="absolute left-4 top-4 rounded-full bg-surface/90 p-2 shadow backdrop-blur"
            aria-label="Back to discover"
          >
            <ArrowLeft className="size-5" />
          </Link>
        )}
        <div className="absolute right-4 top-4 flex gap-2">
          {isHost && !isPast && (
            <Link
              href={`/events/${event.id}/edit`}
              className="flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-2 text-sm font-semibold shadow backdrop-blur"
            >
              <Pencil className="size-4" /> Edit
            </Link>
          )}
          {isHost &&
            !partyModeOpen &&
            event.status !== "cancelled" &&
            isCheckInOpen(event.start_time, event.end_time) && (
              <Link
                href={`/profile/hosting/${event.id}`}
                className="flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-2 text-sm font-semibold shadow backdrop-blur"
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
      </div>

      <div className="px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-14 lg:px-0">
        {/* details */}
        <div>
          <header className="pt-5 lg:pt-8">
            <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-soil-800/60">
              <TypeIcon className="size-4" />
              {EVENT_TYPE_LABELS[event.event_type]}
              <span aria-hidden>·</span>
              <span className={isFree ? "font-semibold text-sprout-600" : undefined}>
                {formatPrice(event.price)}
              </span>
              {isPast && (
                <>
                  <span aria-hidden>·</span> Past party
                </>
              )}
            </p>
            <h1 className="mt-1 font-display text-[28px] font-extrabold leading-tight tracking-tight lg:text-4xl">
              {event.title}
            </h1>
            {liveNow && (
              <div className="mt-2 text-sm">
                <p className="flex items-center gap-2 font-semibold text-spud-500">
                  <span className="relative flex size-2.5 shrink-0" aria-hidden>
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-spud-400 opacity-75" />
                    <span className="relative inline-flex size-2.5 rounded-full bg-spud-400" />
                  </span>
                  Happening now
                </p>
                {nowPlaying && (
                  <p className="mt-0.5 pl-[18px] text-soil-800/70">
                    Now playing <span className="font-semibold text-soil-800">{nowPlaying}</span>
                  </p>
                )}
              </div>
            )}
          </header>

          {partyModeOpen && (
            <Link
              href={`/events/${event.id}/live`}
              className="mt-5 flex items-center gap-3 rounded-2xl bg-spud-400 p-4 text-white shadow-sm shadow-spud-400/20 transition-colors hover:bg-spud-500"
            >
              <Radio className="size-6 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-display font-extrabold">Party mode</span>
                <span className="block text-sm text-white/85">
                  {livePhase(event.start_time, event.end_time).label}.{" "}
                  {isHost
                    ? "Check people in, set what's playing, post the door note."
                    : "Directions, the door note, who's here and the chat."}
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0" />
            </Link>
          )}

          {showInviter && inviter && (
            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-spud-50 p-4">
              <Avatar src={inviter.avatar_url} name={inviterName} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{inviterName} invited you</p>
                <p className="text-sm text-soil-800/70">
                  {inviterIsHost
                    ? `${inviterName} is hosting. Come play!`
                    : inviterGoing
                      ? `${inviterName} is going. Come along!`
                      : "Thought you'd be into this one."}
                </p>
              </div>
            </div>
          )}

          {/* phones: the key facts right under the title */}
          <div className="mt-6 lg:hidden">{facts}</div>

          {/* host */}
          <Section>
            <div className="flex items-center gap-3">
              {isGuest ? (
                hostAvatar
              ) : (
                <Link href={`/profile/${event.host.username}`}>{hostAvatar}</Link>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  Hosted by{" "}
                  {isGuest ? (
                    hostName
                  ) : (
                    <Link href={`/profile/${event.host.username}`} className="hover:underline">
                      {hostName}
                    </Link>
                  )}
                </p>
                <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-soil-800/60">
                  {reviewCount > 0 ? (
                    <span className="flex items-center gap-1">
                      <Star className="size-3.5 fill-amber-400 text-amber-400" />
                      {avgRating.toFixed(1)} · {reviewCount}{" "}
                      {reviewCount === 1 ? "review" : "reviews"}
                    </span>
                  ) : (
                    <span>New host</span>
                  )}
                  {hostedCount > 1 && <span>· {hostedCount} parties hosted</span>}
                </p>
              </div>
            </div>
            {event.clan && (
              <Link
                href={`/clans/${event.clan.slug}`}
                className="mt-4 flex items-center gap-3 rounded-xl border border-soil-800/10 p-3 transition-colors hover:bg-soil-800/[0.03]"
              >
                {event.clan.image_url ? (
                  <img
                    src={event.clan.image_url}
                    alt=""
                    className="size-10 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-soil-800/5">
                    <Shield className="size-5 text-soil-800/50" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-soil-800/60">Clan party</p>
                  <p className="truncate font-semibold">{event.clan.name}</p>
                </div>
                <ChevronRight className="size-5 shrink-0 text-soil-800/40" />
              </Link>
            )}
          </Section>

          {event.description && (
            <Section title="About this party">
              <p className="whitespace-pre-line leading-relaxed text-soil-800/80">
                {event.description}
              </p>
            </Section>
          )}

          <Section title={eventContentCopy(event.event_type).sectionTitle}>
            <div className="flex flex-wrap gap-2">
              {event.games.map((g) => (
                <Badge key={g}>{g}</Badge>
              ))}
              {event.platforms.map((p) => (
                <Badge key={p}>{p}</Badge>
              ))}
            </div>
            {event.equipment && (
              <div className="mt-5">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Wrench className="size-4 text-soil-800/50" />
                  {event.event_type !== "gaming_party" ? "Setup" : "Equipment"}
                </h3>
                <p className="mt-1 text-soil-800/70">{event.equipment}</p>
              </div>
            )}
            {event.rules && (
              <div className="mt-5">
                <h3 className="text-sm font-semibold">House rules</h3>
                <p className="mt-1 text-soil-800/70">{event.rules}</p>
              </div>
            )}
          </Section>

          <Section title={`Who's going (${going.length})`}>
            {friendsGoing.length > 0 && (
              <p className="mb-4 text-sm font-semibold text-sprout-600">
                {friendsGoing
                  .map((a) => a.profile.display_name ?? a.profile.username)
                  .slice(0, 2)
                  .join(" and ")}
                {friendsGoing.length > 2 && ` +${friendsGoing.length - 2} more`}{" "}
                you follow {friendsGoing.length === 1 ? "is" : "are"} going
              </p>
            )}
            {going.length === 0 ? (
              <p className="text-soil-800/60">
                Be the first to join. Someone has to start the party.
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
                    <span className="w-full truncate text-xs font-medium text-soil-800/70">
                      {(a.profile.display_name ?? a.profile.username).split(" ")[0]}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Section>

          {hostReviews && hostReviews.length > 0 && (
            <Section title={`What guests say about ${hostName.split(" ")[0]}`}>
              <div className="space-y-4">
                {(hostReviews as unknown as (Review & { reviewer: Profile })[]).map(
                  (r) => (
                    <div key={r.id}>
                      <div className="flex items-center gap-2 text-sm">
                        <Avatar
                          src={r.reviewer?.avatar_url}
                          name={r.reviewer?.display_name ?? "Player"}
                          size="sm"
                        />
                        <span className="font-semibold">
                          {r.reviewer?.display_name ?? r.reviewer?.username}
                        </span>
                        <span className="flex items-center gap-0.5 text-soil-800/60">
                          <Star className="size-3.5 fill-amber-400 text-amber-400" />
                          {r.rating}
                        </span>
                      </div>
                      {r.comment && (
                        <p className="mt-1.5 text-soil-800/70">{r.comment}</p>
                      )}
                    </div>
                  )
                )}
              </div>
            </Section>
          )}

          {/* the pitch, for people who arrived from a shared link */}
          {isGuest && (
            <Section title="New to Spuds?">
              <p className="text-soil-800/70">
                Spuds is how gamers make real-life friends: local parties for
                video games, tabletop, sports, and watch nights, hosted by players
                you can check out first.
              </p>
              <div className="mt-5 space-y-4">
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
                  <Fact key={title} icon={Icon}>
                    <p className="font-semibold">{title}</p>
                    <p className="text-sm text-soil-800/60">{body}</p>
                  </Fact>
                ))}
              </div>
            </Section>
          )}

          {/* after-party: follow the people you played with */}
          {showCrew && (
            <Section>
              <Link
                href={`/events/${event.id}/crew`}
                className="flex items-center gap-3 rounded-xl border border-soil-800/10 p-4 transition-colors hover:bg-soil-800/[0.03]"
              >
                <Users className="size-5 text-soil-800/60" />
                <div className="flex-1">
                  <p className="font-semibold">Who did you play with?</p>
                  <p className="text-sm text-soil-800/60">
                    Follow the crew so you can find them next time
                  </p>
                </div>
                <ChevronRight className="size-5 text-soil-800/40" />
              </Link>
            </Section>
          )}

          {/* review after the event */}
          {canReview && (
            <Section>
              <div id="review" className="scroll-mt-4">
                <ReviewForm
                  eventId={event.id}
                  hostId={event.host_id}
                  hostName={hostName}
                />
              </div>
            </Section>
          )}

          {(canChat && conversation) ||
          (!isHost && !isPast && (myRsvp === "going" || myRsvp === "waitlist")) ? (
            <Section>
              <div className="space-y-2">
                {canChat && conversation && (
                  <Link href={`/messages/${conversation.id}`} className="block">
                    <Button variant="outline" className="w-full">
                      <MessageCircle className="size-4" /> Open party chat
                    </Button>
                  </Link>
                )}
                {!isHost &&
                  !isPast &&
                  (myRsvp === "going" || myRsvp === "waitlist") && (
                    <CancelRsvp eventId={event.id} waitlisted={myRsvp === "waitlist"} />
                  )}
              </div>
            </Section>
          ) : null}
        </div>

        {/* wide screens: a booking box that stays in view */}
        <aside className="lg:pt-8">
          <div className="lg:sticky lg:top-[calc(var(--top-nav-h)+1.5rem)] lg:space-y-5 lg:rounded-card lg:border lg:border-soil-800/10 lg:bg-surface lg:p-6 lg:shadow-lg lg:shadow-soil-800/5">
            <div className="hidden lg:block">
              <p className="font-display text-2xl font-extrabold">
                {formatPrice(event.price)}
              </p>
              <p className="text-sm text-soil-800/60">{spotsLine}</p>
            </div>
            <div className="hidden lg:block">{facts}</div>
            {goingFaces && <div className="hidden lg:block">{goingFaces}</div>}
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
                partyMode={partyModeOpen}
                autoOpen={
                  join === "1" && myRsvp !== "going" && myRsvp !== "waitlist"
                }
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

/** A page section: a rule above, a title, then content. No card. */
function Section({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8 border-t border-soil-800/10 pt-8">
      {title && (
        <h2 className="mb-4 font-display text-xl font-bold tracking-tight">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

/** An icon beside a couple of lines of text. */
function Fact({
  icon: Icon,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-5 shrink-0 text-soil-800/60" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
