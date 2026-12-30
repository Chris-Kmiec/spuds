import { Logo } from "@/components/brand";
import { GuestJoinPanel } from "./guest-join-panel";
import { PartyCover } from "@/components/party-cover";
import { describeParty, loadInviter, loadPartyWithInvite } from "./load-party";
import { CancelRsvp } from "./cancel-rsvp";
import { RsvpPanel } from "./rsvp-panel";
import { ReviewForm } from "./review-form";
import { ViewTracker } from "./view-tracker";
import { ShareButton } from "@/components/share-button";
import { labelsDemoParties } from "@/lib/demo";
import { getDemoMode } from "@/lib/demo-mode";
import { InviteGate } from "./invite-gate";
import { LiveSection } from "./live-section";
import { headcount, isLiveNow, liveRoster } from "@/lib/live";
import { loadPresence, presenceSignature, withPresence } from "@/lib/presence";
import { AddToCalendar } from "@/components/add-to-calendar";
import { calendarLocation } from "@/lib/calendar";
import { siteOrigin } from "@/lib/site";
import { Avatar } from "@/components/ui/avatar";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ReportPartyLink } from "@/components/safety";
import { getBlockedIds, getCurrentProfile, getPartyLocation } from "@/lib/data";
import { eventContentCopy, EVENT_TYPE_LABELS } from "@/lib/constants";
import { partyEnd } from "@/lib/map-pins";
import { describeRepeat } from "@/lib/repeat";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Review } from "@/lib/types";
import {
  formatEventDate,
  formatEventTime,
  formatPrice,
  initials,
  inviterUsername,
  inviteCodeParam,
  partyInvitePath,
  timeZoneLabel,
} from "@/lib/utils";
import {
  CalendarDays,
  ChevronRight,
  Dices,
  Gamepad2,
  Lock,
  MapPin,
  MessageCircle,
  Pencil,
  Repeat,
  Shield,
  ShieldCheck,
  Star,
  Ticket,
  Trophy,
  Tv,
  UserCheck,
  Users,
  Wrench,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { isCheckInOpen } from "@/lib/attendance";
import { partyCrew } from "@/lib/crew";
import { notFound, redirect } from "next/navigation";

type Params = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ join?: string; from?: string; invite?: string }>;
};

/** What Discord, iMessage and friends show when a party link is pasted. */
export async function generateMetadata({
  params,
  searchParams,
}: Params): Promise<Metadata> {
  const query = await searchParams;
  const inviteCode = inviteCodeParam(query.invite);
  const event = await loadPartyWithInvite((await params).id, inviteCode);
  // An invite-only party gives nothing away in a link preview.
  const privateParty = {
    title: "Private party on Spuds",
    description: "You're invited. Sign in to see the details.",
    robots: { index: false, follow: false },
  };
  if (!event) return inviteCode ? privateParty : { title: "Party not found" };
  if (event.visibility === "invite") return { ...privateParty, title: event.title, openGraph: { title: privateParty.title, description: privateParty.description } };

  const inviter = await loadInviter(inviterUsername(query.from));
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
  const { join, from, invite } = await searchParams;
  const inviteCode = inviteCodeParam(invite);
  const supabase = await createClient();
  // Everything that doesn't depend on something else starts at once. Row
  // security answers each query for this viewer, so the party, their
  // profile, the demo switch, the block list and who shared the link can
  // all load side by side instead of one after the other.
  const [{ profile: viewer }, event, demoMode, blocked, inviter] = await Promise.all([
    getCurrentProfile(),
    loadPartyWithInvite(id, inviteCode),
    getDemoMode(),
    getBlockedIds(),
    loadInviter(inviterUsername(from)),
  ]);

  // Signed in from a shared link but never finished setup: do that first,
  // then come straight back.
  if (viewer && !viewer.onboarded) {
    const back = new URLSearchParams();
    if (join) back.set("join", join);
    if (inviterUsername(from)) back.set("from", inviterUsername(from)!);
    if (inviteCode) back.set("invite", inviteCode);
    const query = back.toString();
    redirect(
      `/onboarding?next=${encodeURIComponent(`/events/${id}${query ? `?${query}` : ""}`)}`
    );
  }

  // Signed out with an invite link: they need an account before the
  // database will show them anything. Say so, without confirming the party.
  if (!event && inviteCode && !viewer) {
    return <InviteGate next={partyInvitePath(id, inviterUsername(from), inviteCode)} />;
  }
  if (!event) notFound();

  const isGuest = !viewer;
  const myRsvp = viewer
    ? (event.attendees.find((a) => a.user_id === viewer.id)?.status ?? null)
    : null;
  const isHost = viewer?.id === event.host_id;
  const canSeePresence = !!viewer && (isHost || myRsvp === "going");
  const liveWindow =
    !!viewer &&
    event.status === "published" &&
    (isHost || myRsvp === "going") &&
    isLiveNow(event.start_time, event.end_time);
  const goingIds = event.attendees.filter((a) => a.status === "going").map((a) => a.user_id);

  // Second round: everything that needs the party row, all at once.
  const [
    presence,
    { data: gameRows },
    { data: hostStats },
    { data: hostReviews },
    { data: conversation },
    followsRes,
    myReviewRes,
    location,
    { data: inviteRow },
  ] = await Promise.all([
    // Check-ins are private (migration 00048): only the host and going
    // guests get them, from party_presence().
    canSeePresence ? loadPresence(supabase, [event.id]) : Promise.resolve([]),
    liveWindow && viewer
      ? supabase
          .from("gaming_profiles")
          .select("user_id, favorite_games")
          .in("user_id", [...new Set([event.host_id, viewer.id, ...goingIds])])
      : Promise.resolve({ data: null }),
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
    // Only the host can share an invite-only party; the database hands the
    // code to nobody else.
    isHost && event.visibility === "invite"
      ? supabase.from("event_invites").select("code").eq("event_id", event.id).maybeSingle()
      : Promise.resolve({ data: null }),
    // New members: remember the first party they opened and who invited them
    // (migration 00043). The database ignores it after the first time.
    viewer && Date.now() - new Date(viewer.created_at).getTime() < 7 * 86_400_000
      ? supabase.rpc("record_signup_source", {
          p_event: event.id,
          p_from: inviterUsername(from),
        })
      : Promise.resolve(null),
  ]);
  const going = withPresence(
    event.id,
    event.attendees.filter((a) => a.status === "going"),
    presence,
  );
  const spotsLeft = Math.max(0, event.capacity - going.length);

  // Where the viewer sits in the waitlist queue (oldest RSVP = #1).
  const waitlist = event.attendees
    .filter((a) => a.status === "waitlist")
    .sort((a, b) => a.joined_at.localeCompare(b.joined_at));
  const waitlistPosition =
    myRsvp === "waitlist"
      ? waitlist.findIndex((a) => a.user_id === viewer?.id) + 1
      : null;
  // A demo party says so whenever the founder has demos labelled or hidden.
  const isExample = event.demo && labelsDemoParties(demoMode);

  // Live mode: while the party is on, the host and going guests see who has
  // arrived instead of "Who's going" (docs/design/live-mode.md).
  const liveMode = liveWindow && !!viewer;
  let roster: ReturnType<typeof liveRoster> | null = null;
  if (liveMode) {
    roster = liveRoster({
      host: event.host,
      going,
      viewerId: viewer.id,
      games: new Map(
        (gameRows ?? []).map((g) => [g.user_id as string, (g.favorite_games ?? []) as string[]]),
      ),
      blocked,
    });
  }
  const iAmHere = !!going.find((a) => a.user_id === viewer?.id)?.checked_in_at;

  const approval = event.join_mode === "approval";
  // Host and viewer blocked each other (either way): no RSVP (the database
  // refuses it too), just a quiet note.
  const blockedHost = !isHost && blocked.has(event.host_id);
  // Who shared the link. Shown to anyone it might still persuade: not the
  // sharer themselves, and not people already going.
  const showInviter =
    inviter &&
    inviter.id !== viewer?.id &&
    !blocked.has(inviter.id) &&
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
    partyEnd(event) < Date.now();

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
  // Guests who went can review once the party is over. The section stays
  // in place after they have (it then shows nothing), so the thank-you
  // survives the refresh that follows submitting.
  const wentToPastParty = isPast && !isHost && myRsvp === "going";
  const hostName = event.host.display_name ?? event.host.username;
  const hostInviteCode: string | null = inviteRow?.code ?? null;
  // Going guests and the host can put it in their calendar, address included.
  const calendarParty =
    canChat && !isPast && event.status !== "cancelled"
      ? {
          id: event.id,
          title: event.title,
          start_time: event.start_time,
          end_time: event.end_time,
          location: calendarLocation(event.location_name, location?.address, event.area),
          hostName,
          url: `${await siteOrigin()}/events/${event.id}`,
        }
      : null;
  const crew = partyCrew({ host_id: event.host_id, attendees: going }, viewer?.id ?? null);
  const showCrew =
    crew.isMember &&
    crew.others.some((pid) => !blocked.has(pid)) &&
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

  const facts = (
    <div className="space-y-4">
      <Fact icon={CalendarDays}>
        <p className="font-semibold">
          {formatEventDate(event.start_time, event.timezone)}
        </p>
        <p className="text-sm text-soil-800/70">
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
      </Fact>
      <Fact icon={MapPin}>
        <p className="font-semibold">
          {event.location_name ?? area ?? "Location TBA"}
        </p>
        {location?.address ? (
          <p className="text-sm text-soil-800/70">{location.address}</p>
        ) : (
          <>
            {area && event.location_name && (
              <p className="text-sm text-soil-800/70">{area}</p>
            )}
            {!isHost && myRsvp !== "going" && (
              <p className="text-sm text-soil-800/70">
                {approval
                  ? "Exact address shared once the host approves you"
                  : "Exact address shared once you're going"}
              </p>
            )}
          </>
        )}
      </Fact>
      <Fact icon={Ticket}>
        <p className="font-semibold">
          {going.length} going · {spotsLine}
        </p>
        <p className="text-sm text-soil-800/70">{event.capacity} spots in total</p>
        {approval && (
          <p className="mt-0.5 flex items-center gap-1 text-sm font-medium text-soil-800/70">
            <UserCheck className="size-3.5" />
            Request to join · the host approves each guest
          </p>
        )}
      </Fact>
    </div>
  );

  // Faces and names leave out anyone the viewer has blocked or been blocked
  // by; the counts still say how full the party is.
  const faces = going.filter((a) => a.user_id === viewer?.id || !blocked.has(a.user_id));
  // Signed-out visitors see faces, never names. The name would still travel in
  // the page's code, so they get the initials an empty avatar shows instead.
  const faceName = (p: Profile) => {
    const name = p.display_name ?? p.username;
    return isGuest ? [...initials(name)].join(" ") : name;
  };

  const goingFaces =
    going.length === 0 ? null : (
      <div className="flex items-center">
        <div className="flex -space-x-2" aria-hidden={isGuest || undefined}>
          {faces.slice(0, 5).map((a) => (
            <Avatar
              key={a.id}
              src={a.profile.avatar_url}
              name={faceName(a.profile)}
              size="sm"
            />
          ))}
        </div>
        <span className="sr-only">{going.length} going</span>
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
          <BackLink href="/discover" label="Back to Discover" overlay className="absolute left-4 top-4" />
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
            event.status !== "cancelled" &&
            isCheckInOpen(event.start_time, event.end_time) && (
              <Link
                href={`/profile/hosting/${event.id}`}
                className="flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-2 text-sm font-semibold shadow backdrop-blur"
              >
                <UserCheck className="size-4" /> Who&apos;s here
              </Link>
            )}
          {!isPast && (event.visibility !== "invite" || isHost) && (
            <ShareButton
              path={partyInvitePath(event.id, viewer?.username, hostInviteCode)}
              title={event.title}
            />
          )}
        </div>
      </div>

      <div className="px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-14 lg:px-0">
        {/* details */}
        <div>
          <header className="pt-5 lg:pt-8">
            <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-soil-800/70">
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
              {event.visibility === "invite" && (
                <>
                  <span aria-hidden>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Lock className="size-3.5" aria-hidden /> Invite-only
                  </span>
                </>
              )}
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold leading-tight tracking-tight lg:text-4xl">
              {event.title}
            </h1>
          </header>

          {roster && (
            <LiveSection
              eventId={event.id}
              here={roster.here}
              onTheirWay={roster.onTheirWay}
              isHost={isHost}
              checkedIn={iAmHere}
              presenceSignature={presenceSignature(event.id, presence)}
            />
          )}

          {isExample && (
            <p role="note" className="mt-5 rounded-2xl bg-cream-100 px-4 py-3 text-sm text-soil-800/70">
              <span className="font-semibold text-soil-800">Example party.</span>{" "}
              It&apos;s here to show how Spuds works. Nobody will be at this one.
            </p>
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
                <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-soil-800/70">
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
                    <Shield className="size-5 text-soil-800/70" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-soil-800/70">Clan party</p>
                  <p className="truncate font-semibold">{event.clan.name}</p>
                </div>
                <ChevronRight className="size-5 shrink-0 text-soil-800/40" />
              </Link>
            )}
          </Section>

          {event.description && (
            <Section title="About this party">
              <p className="whitespace-pre-line leading-relaxed">{event.description}</p>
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
                  <Wrench className="size-4 text-soil-800/70" />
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

{!roster && (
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
              <p className="text-soil-800/70">Nobody&apos;s going yet. Be the first.</p>
            ) : isGuest ? (
              <div className="flex items-center">
                <div className="flex -space-x-2" aria-hidden>
                  {faces.slice(0, GUEST_AVATAR_LIMIT).map((a) => (
                    <Avatar
                      key={a.id}
                      src={a.profile.avatar_url}
                      name={faceName(a.profile)}
                    />
                  ))}
                </div>
                {going.length > GUEST_AVATAR_LIMIT && (
                  <span className="ml-3 text-sm font-semibold text-soil-800/70">
                    +{going.length - GUEST_AVATAR_LIMIT} more
                  </span>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap gap-3">
                {faces.map((a) => (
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
          )}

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
                        <span className="flex items-center gap-0.5 text-soil-800/70">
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
                    <p className="text-sm text-soil-800/70">{body}</p>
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
                <Users className="size-5 text-soil-800/70" />
                <div className="flex-1">
                  <p className="font-semibold">Who did you play with?</p>
                  <p className="text-sm text-soil-800/70">
                    Follow the crew so you can find them next time
                  </p>
                </div>
                <ChevronRight className="size-5 text-soil-800/40" />
              </Link>
            </Section>
          )}

          {/* review after the event */}
          {wentToPastParty && (
            <ReviewForm
              eventId={event.id}
              hostId={event.host_id}
              hostName={hostName}
              reviewed={!!myReviewRes.data}
            />
          )}

          {(canChat && conversation) ||
          calendarParty ||
          (!isHost && !isPast && (myRsvp === "going" || myRsvp === "waitlist" || myRsvp === "requested")) ? (
            <Section>
              <div className="space-y-2">
                {calendarParty && (
                  <div className="pb-2">
                    <AddToCalendar party={calendarParty} />
                  </div>
                )}
                {canChat && conversation && (
                  <Link href={`/messages/${conversation.id}`} className="block">
                    <Button variant="outline" className="w-full">
                      <MessageCircle className="size-4" /> Open party chat
                    </Button>
                  </Link>
                )}
                {!isHost &&
                  !isPast &&
                  (myRsvp === "going" || myRsvp === "waitlist" || myRsvp === "requested") && (
                    <CancelRsvp
                      eventId={event.id}
                      waitlisted={myRsvp === "waitlist"}
                      requested={myRsvp === "requested"}
                    />
                  )}
              </div>
            </Section>
          ) : null}

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 pt-2 lg:justify-start">
            <Link
              href="/safety"
              className="inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-soil-800/70 hover:text-soil-800 hover:underline"
            >
              <ShieldCheck className="size-4" aria-hidden /> Safety tips
            </Link>
            {!isHost && (
              <ReportPartyLink
                eventId={event.id}
                hostId={event.host_id}
                signedIn={!isGuest}
              />
            )}
          </div>
        </div>

        {/* wide screens: a booking box that stays in view */}
        <aside className="lg:pt-8">
          <div className="lg:sticky lg:top-[calc(var(--top-nav-h)+1.5rem)] lg:space-y-5 lg:rounded-card lg:border lg:border-soil-800/10 lg:bg-surface lg:p-6 lg:shadow-lg lg:shadow-soil-800/5">
            <div className="hidden lg:block">
              <p className="font-display text-2xl font-extrabold">
                {formatPrice(event.price)}
              </p>
              <p className="text-sm text-soil-800/70">{spotsLine}</p>
            </div>
            <div className="hidden lg:block">{facts}</div>
            {goingFaces && !roster && <div className="hidden lg:block">{goingFaces}</div>}
            {isGuest ? (
              <GuestJoinPanel
                eventId={event.id}
                from={inviter?.username ?? null}
                spotsLeft={spotsLeft}
                isPast={isPast}
                approval={approval}
              />
            ) : blockedHost ? (
              <p className="rounded-2xl bg-cream-100 p-4 text-center text-sm text-soil-800/70">
                You can&apos;t join this party.
              </p>
            ) : (
              <RsvpPanel
                eventId={event.id}
                myStatus={myRsvp}
                spotsLeft={spotsLeft}
                waitlistPosition={waitlistPosition}
                isHost={isHost}
                isPast={isPast}
                joinMode={event.join_mode}
                canInvite={event.visibility !== "invite" || isHost}
                live={
                  roster
                    ? {
                        checkedIn: iAmHere,
                        here: headcount(roster.here),
                        total: headcount(roster.here) + headcount(roster.onTheirWay),
                        chatHref: conversation ? `/messages/${conversation.id}` : null,
                      }
                    : null
                }
                autoOpen={
                  join === "1" && (myRsvp === null || myRsvp === "cancelled")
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
        <h2 className="mb-4 font-display text-lg font-extrabold">{title}</h2>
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
      <Icon className="mt-0.5 size-5 shrink-0 text-soil-800/70" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
