import type { Viewport } from "next";
import { Logo, Mascot } from "@/components/brand";
import { EventCard, type EventCardData } from "@/components/event-card";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Gamepad2, KeyRound, MapPin, MessageCircle, ShieldCheck, Trophy } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

type Row = Omit<EventCardData, "going"> & { attendees: { status: string }[] };

// Gaming first: these lead the "Coming up" grid; watch parties follow.
const GAME_TYPES = new Set(["gaming_party", "board_game"]);

/**
 * The front door. Hero copy comes from the product brief
 * (spuds_product_description, "Branding & Copy Blocks"), tilted toward
 * gaming. Then real parties, games first: what's coming up is the best
 * explanation of what Spuds is.
 */
// The landing page is always in the dark theme (see .theme-dark in globals.css),
// so the browser bar matches it whatever the device setting.
export const viewport: Viewport = { themeColor: "#141012" };

export default async function LandingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) redirect("/discover");

  const { data } = await supabase
    .from("events")
    .select(
      "*, host:profiles!events_host_id_fkey(id, username, display_name, avatar_url), attendees:event_attendees(status), clan:communities(name, slug, image_url), series:party_series(frequency, active)"
    )
    .eq("status", "published")
    .gte("start_time", new Date().toISOString())
    .order("start_time", { ascending: true })
    .limit(24);

  const upcoming: EventCardData[] = ((data ?? []) as unknown as Row[]).map(
    ({ attendees, ...e }) => ({
      ...e,
      going: attendees.filter((a) => a.status === "going").length,
    })
  );
  // Stable sort: game nights first, each group still soonest-first.
  const parties = [
    ...upcoming.filter((p) => GAME_TYPES.has(p.event_type)),
    ...upcoming.filter((p) => !GAME_TYPES.has(p.event_type)),
  ].slice(0, 6);
  const games = topGames(
    upcoming.filter((p) => GAME_TYPES.has(p.event_type)).flatMap((p) => p.games),
    8
  );
  const city = mostCommon(parties.map((p) => p.area).filter(Boolean) as string[]);

  return (
    <main className="theme-dark min-h-dvh bg-cream-50 text-soil-800">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 lg:px-8">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/login">
            <Button variant="ghost" size="sm">
              Log in
            </Button>
          </Link>
          <Link href="/signup" className="hidden sm:block">
            <Button size="sm">Sign up</Button>
          </Link>
        </nav>
      </header>

      {/* hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-8 px-5 pb-12 pt-6 sm:pt-12 lg:grid-cols-[1fr_auto] lg:px-8 lg:pb-20">
        <div>
          <Mascot className="mb-5 size-20 lg:hidden" />
          <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-soil-800/50">
            Game nights near you
          </p>
          <h1 className="font-display text-[44px] font-extrabold leading-[1.02] tracking-tight sm:text-6xl">
            Find people to <span className="text-spud-400">play with</span>.
          </h1>
          <p className="mt-5 max-w-lg text-lg text-soil-800/70">
            Mario Kart on someone&apos;s couch, Catan at the café down the
            street. Chat with the group first, and get the address once
            you&apos;re in.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {/* Party cards open public party pages, which handle sign-up and
                RSVP, so send people there before asking for an account. */}
            <Link href={parties.length > 0 ? "#parties" : "/signup?next=/discover"}>
              <Button size="lg" className="w-full sm:w-auto">
                See what&apos;s on
              </Button>
            </Link>
            <Link href="/signup?next=/create">
              <Button variant="outline" size="lg" className="w-full sm:w-auto">
                Host a party
              </Button>
            </Link>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-soil-800/60">
            {[
              { icon: ShieldCheck, text: "Hosts with profiles and reviews" },
              { icon: KeyRound, text: "Address shared only after RSVP" },
              { icon: MessageCircle, text: "Party chat before you go" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-1.5">
                <Icon className="size-4" /> {text}
              </li>
            ))}
          </ul>
        </div>
        <Mascot className="hidden size-72 lg:block" title="Spud, the Spuds mascot" />
      </section>

      {/* real parties */}
      {parties.length > 0 && (
        <section
          id="parties"
          className="mx-auto max-w-6xl scroll-mt-4 px-5 pb-16 lg:px-8"
        >
          <div className="mb-5 flex items-end justify-between gap-4">
            <h2 className="font-display text-2xl font-extrabold tracking-tight">
              Coming up{city ? ` in ${city.split(",")[0]}` : ""}
            </h2>
            <Link
              href="/signup?next=/discover"
              className="shrink-0 text-sm font-semibold text-spud-500"
            >
              See them all
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {parties.map((p) => (
              <EventCard key={p.id} event={p} />
            ))}
          </div>
          {games.length > 0 && (
            <div className="mt-8">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-soil-800/60">
                <Gamepad2 className="size-4" /> On the schedule
              </h3>
              <div className="flex flex-wrap gap-2">
                {games.map((g) => (
                  <Badge key={g}>{g}</Badge>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* how it works, briefly */}
      <section className="border-t border-soil-800/10 bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-14 sm:grid-cols-3 lg:px-8">
          <h2 className="font-display text-2xl font-extrabold tracking-tight sm:col-span-3">
            How it works
          </h2>
          {[
            {
              icon: MapPin,
              title: "Find a game night",
              body: "Discover local parties by game, platform and vibe, from casual couch co-op to competitive brackets.",
            },
            {
              icon: KeyRound,
              title: "RSVP and you're in",
              body: "Get the address once you're going, and say hi in the party chat so you know someone when you walk in.",
            },
            {
              icon: Trophy,
              title: "Play together IRL",
              body: "Then rate the night, follow the people you played with, and make it a weekly thing.",
            },
          ].map(({ icon: Icon, title, body }, i) => (
            <div key={title}>
              <Icon className="size-6 text-spud-400" />
              <h3 className="mt-3 font-display text-lg font-bold">
                {i + 1}. {title}
              </h3>
              <p className="mt-1 text-soil-800/70">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* host pitch */}
      <section className="mx-auto max-w-6xl px-5 py-16 lg:px-8">
        <div className="flex flex-col items-start gap-6 rounded-card bg-spud-50 p-8 sm:flex-row sm:items-center sm:p-10">
          <div className="flex-1">
            <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              Got a couch and a console?
            </h2>
            <p className="mt-2 max-w-xl text-soil-800/70">
              Hosting takes two minutes. Your street address stays private
              until people are confirmed, and repeating parties set themselves
              up every week.
            </p>
          </div>
          <Link href="/signup?next=/create">
            <Button size="lg">Host a party</Button>
          </Link>
        </div>
      </section>

      <footer className="border-t border-soil-800/10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6 text-sm text-soil-800/60 lg:px-8">
          <Logo markClassName="size-6" className="text-soil-800/70" />
          <span>getspuds.com</span>
        </div>
      </footer>
    </main>
  );
}

/** The most-scheduled games across upcoming game nights. */
function topGames(all: string[], n: number) {
  const counts = new Map<string, number>();
  for (const g of all) counts.set(g, (counts.get(g) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([g]) => g);
}

function mostCommon(values: string[]) {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: string | null = null;
  for (const [v, n] of counts) if (!best || n > (counts.get(best) ?? 0)) best = v;
  return best;
}
