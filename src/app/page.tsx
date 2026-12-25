import type { Viewport } from "next";
import { Logo, Mascot } from "@/components/brand";
import { ChatVisual, MapVisual, SafetyVisual, WeeklyVisual } from "@/components/landing-visuals";
import { LegalLinks } from "@/components/legal-page";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { KeyRound, MessageCircle, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

/**
 * The front door, for anyone anywhere. Like Discord's: a hero, then each
 * value prop gets a big section of its own with a product visual,
 * alternating sides, then one last call to action. Hero copy comes from the
 * product brief (spuds_product_description), tilted toward gaming.
 */
// The landing page is always in the dark theme (see .theme-dark in globals.css),
// so the browser bar matches it whatever the device setting.
export const viewport: Viewport = { themeColor: "#141012" };

const VALUE_PROPS = [
  {
    title: "Find a game night near you",
    body: "Couch co-op, Smash brackets, board game cafés and watch parites for the big match. The map shows what's on around you tonight, and what's live right now.",
    Visual: MapVisual,
  },
  {
    title: "Know someone before you walk in",
    body: "Every party has a group chat. Say hi, sort out who's bringing the controllers, and show up to faces you already know.",
    Visual: ChatVisual,
  },
  {
    title: "Safe by design",
    body: "Hosts have profiles and reviews. The exact address only goes to people who are confirmed, and anyone can be reported or blocked in a tap.",
    Visual: SafetyVisual,
  },
  {
    title: "Make it a weekly thing",
    body: "Had a good night? Follow the people you played with, and hosts can set a party to repeat every week. Your regular crew is one game night away.",
    Visual: WeeklyVisual,
  },
];

export default async function LandingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) redirect("/discover");

  return (
    <main className="theme-dark min-h-dvh overflow-x-hidden bg-cream-50 text-soil-800">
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
      <section className="mx-auto grid max-w-6xl items-center gap-8 px-5 pb-16 pt-6 sm:pt-12 lg:grid-cols-[1fr_auto] lg:px-8 lg:pb-24">
        <div>
          <Mascot className="mb-5 size-20 lg:hidden" />
          <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-soil-800/70">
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
            <Link href="/signup?next=/discover">
              <Button size="lg" className="w-full sm:w-auto">
                Find a game night
              </Button>
            </Link>
            <Link href="/signup?next=/create">
              <Button variant="outline" size="lg" className="w-full sm:w-auto">
                Host a party
              </Button>
            </Link>
          </div>
          <p className="mt-4 text-sm">
            <Link href="/parties" className="font-semibold text-soil-800/70 underline hover:text-soil-800">
              Or see what&apos;s on near Detroit first
            </Link>
          </p>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-soil-800/70">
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

      {/* value props: one big section each, visual alternating sides */}
      {VALUE_PROPS.map(({ title, body, Visual }, i) => (
        <section
          key={title}
          className={i % 2 === 0 ? "bg-surface" : "bg-cream-50"}
        >
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 sm:py-24 lg:grid-cols-2 lg:gap-16 lg:px-8">
            <div className={i % 2 === 0 ? "lg:order-last" : undefined}>
              <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
                {title}
              </h2>
              <p className="mt-4 max-w-md text-lg text-soil-800/70">{body}</p>
            </div>
            <Visual />
          </div>
        </section>
      ))}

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

      {/* last call */}
      <section className="mx-auto max-w-6xl px-5 pb-20 pt-4 text-center lg:px-8">
        <Mascot mood="cheer" className="mx-auto size-24" />
        <h2 className="mt-6 font-display text-3xl font-extrabold tracking-tight sm:text-5xl">
          Your player two is closer than you think.
        </h2>
        <Link href="/signup?next=/discover" className="mt-8 inline-block">
          <Button size="lg">Find a game night</Button>
        </Link>
      </section>

      <footer className="border-t border-soil-800/10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6 text-sm text-soil-800/70 lg:px-8">
          <Logo markClassName="size-6" className="text-soil-800/70" />
          <span>getspuds.com</span>
        </div>
        <LegalLinks className="px-5 pb-6" />
      </footer>
    </main>
  );
}
