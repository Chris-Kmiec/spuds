import { Mascot } from "@/components/brand";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { CalendarDays, Flag, Lock, MapPin, Repeat, Star, UserPlus } from "lucide-react";

/**
 * Illustrations for the landing page's value-prop sections. They're drawn
 * from the app's own pieces (pins, chat bubbles, party card, follow list)
 * with made-up names and no city, so they work for anyone, anywhere, and
 * never depend on the database. Decorative: hidden from screen readers,
 * the section copy carries the meaning.
 */

function Frame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative mx-auto w-full max-w-md select-none rounded-card bg-surface p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.55)] ring-1 ring-soil-800/10",
        className
      )}
    >
      {children}
    </div>
  );
}

/** A slice of the live map: pins with times, a pulsing live party, a group. */
export function MapVisual() {
  return (
    <Frame className="p-0">
      <div className="relative aspect-[4/3] overflow-hidden rounded-card bg-cream-100">
        {/* park, water and roads */}
        <div className="absolute -left-8 top-10 h-28 w-40 rotate-12 rounded-[40%] bg-sprout-100" />
        <div className="absolute -right-10 bottom-0 h-40 w-36 rounded-[45%] bg-sky-100" />
        <div className="absolute inset-x-0 top-[38%] h-2 -rotate-6 bg-cream-200" />
        <div className="absolute inset-y-0 left-[58%] w-2 rotate-6 bg-cream-200" />
        <div className="absolute inset-x-0 top-[72%] h-1.5 rotate-3 bg-cream-200" />

        <div className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-surface px-3 py-1.5 text-xs font-semibold shadow-md">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full rounded-full bg-spud-400 opacity-75 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2 rounded-full bg-spud-400" />
          </span>
          3 parties near you tonight · 1 live
        </div>

        <Pin className="left-[22%] top-[44%]" label="Live" live />
        <Pin className="left-[64%] top-[30%]" label="8 PM" count={6} />
        <Pin className="left-[44%] top-[66%]" label="9 PM" count={3} />
        <div className="absolute left-[76%] top-[60%] flex size-9 items-center justify-center rounded-full bg-soil-800 font-display text-sm font-extrabold text-cream-50 ring-4 ring-surface">
          4
        </div>
        {/* you */}
        <div className="absolute left-[50%] top-[48%] size-3 rounded-full bg-soil-800 ring-4 ring-soil-800/20" />
      </div>
    </Frame>
  );
}

function Pin({
  className,
  label,
  live,
  count,
}: {
  className: string;
  label: string;
  live?: boolean;
  count?: number;
}) {
  return (
    <div className={cn("absolute flex -translate-x-1/2 flex-col items-center", className)}>
      <div className="relative">
        {live && (
          <span className="absolute -inset-2 rounded-full bg-spud-400/40 motion-safe:animate-ping" />
        )}
        <div
          className={cn(
            "relative flex size-10 items-center justify-center rounded-full bg-spud-400 text-white ring-4 ring-surface",
            live && "ring-spud-200"
          )}
        >
          <Mascot className="size-6 text-white" />
        </div>
        {count != null && (
          <span className="absolute -right-2 -top-1 rounded-full bg-surface px-1.5 text-[11px] font-bold shadow">
            {count}
          </span>
        )}
      </div>
      <span
        className={cn(
          "mt-1 rounded-full px-2 py-0.5 text-[11px] font-bold shadow",
          live ? "bg-spud-400 text-white" : "bg-surface"
        )}
      >
        {label}
      </span>
    </div>
  );
}

/** A party chat before the night. */
export function ChatVisual() {
  const lines: { name: string; text: string; me?: boolean }[] = [
    { name: "Dana Ruiz", text: "Hey all! I'll bring my Switch and two extra controllers" },
    { name: "Leo Park", text: "Perfect. Anyone up for a Smash bracket after Mario Kart?" },
    { name: "You", text: "Count me in. Grabbing snacks on the way", me: true },
    { name: "Sam Okafor", text: "First time here, see you at 7!" },
  ];
  return (
    <Frame>
      <div className="mb-4 flex items-center justify-between border-b border-soil-800/10 pb-3">
        <div>
          <p className="font-display font-extrabold">Couch co-op night</p>
          <p className="text-xs text-soil-800/50">Party chat · 6 going</p>
        </div>
        <div className="flex -space-x-2">
          {["Dana Ruiz", "Leo Park", "Sam Okafor"].map((n) => (
            <Avatar key={n} name={n} size="sm" />
          ))}
        </div>
      </div>
      <div className="space-y-3">
        {lines.map((l) => (
          <div key={l.text} className={cn("flex items-end gap-2", l.me && "flex-row-reverse")}>
            {!l.me && <Avatar name={l.name} size="sm" />}
            <div
              className={cn(
                "max-w-[78%] rounded-2xl px-3.5 py-2 text-sm",
                l.me ? "rounded-br-md bg-spud-400 text-white" : "rounded-bl-md bg-cream-100"
              )}
            >
              {!l.me && <p className="text-[11px] font-semibold text-soil-800/50">{l.name.split(" ")[0]}</p>}
              {l.text}
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

/** A party page as a guest sees it before RSVPing. */
export function SafetyVisual() {
  return (
    <Frame>
      <div className="flex aspect-[2/1] items-end rounded-2xl bg-gradient-to-br from-spud-400 to-violet-800/70 p-4">
        <p className="font-display text-2xl font-extrabold text-white">Board game night</p>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Avatar name="Maya Chen" size="md" />
        <div className="flex-1">
          <p className="text-sm font-semibold">Hosted by Maya</p>
          <p className="flex items-center gap-1 text-xs text-soil-800/60">
            <Star className="size-3.5 fill-current text-spud-400" /> 4.9 · 23 reviews
          </p>
        </div>
        <span className="flex items-center gap-1 text-xs text-soil-800/40">
          <Flag className="size-3.5" /> Report
        </span>
      </div>
      <div className="mt-4 space-y-2 text-sm">
        <p className="flex items-center gap-2 text-soil-800/70">
          <CalendarDays className="size-4" /> Friday · 7:00 PM
        </p>
        <p className="flex items-center gap-2 text-soil-800/70">
          <MapPin className="size-4" /> Near you
        </p>
        <p className="flex items-center gap-2 rounded-xl bg-cream-100 px-3 py-2 text-soil-800/70">
          <Lock className="size-4 text-spud-400" /> Exact address once you RSVP
        </p>
      </div>
      <div className="mt-4 rounded-full bg-spud-400 py-2.5 text-center text-sm font-semibold text-white">
        RSVP
      </div>
    </Frame>
  );
}

/** After the night: repeat the party, follow the people you played with. */
export function WeeklyVisual() {
  return (
    <Frame>
      <div className="flex items-center justify-between">
        <p className="font-display font-extrabold">Smash night</p>
        <span className="flex items-center gap-1 rounded-full bg-sprout-100 px-2.5 py-1 text-xs font-semibold text-sprout-600">
          <Repeat className="size-3.5" /> Every Tuesday
        </span>
      </div>
      <p className="mt-4 text-sm font-semibold text-soil-800/60">You played with</p>
      <ul className="mt-2 space-y-2.5">
        {[
          { name: "Dana Ruiz", note: "Mains Kirby", following: true },
          { name: "Leo Park", note: "Brought the snacks" },
          { name: "Sam Okafor", note: "First party" },
        ].map((p) => (
          <li key={p.name} className="flex items-center gap-3">
            <Avatar name={p.name} size="md" />
            <div className="flex-1">
              <p className="text-sm font-semibold">{p.name}</p>
              <p className="text-xs text-soil-800/50">{p.note}</p>
            </div>
            {p.following ? (
              <span className="rounded-full border border-soil-800/15 px-3 py-1 text-xs font-semibold text-soil-800/60">
                Following
              </span>
            ) : (
              <span className="flex items-center gap-1 rounded-full bg-spud-400 px-3 py-1 text-xs font-semibold text-white">
                <UserPlus className="size-3.5" /> Follow
              </span>
            )}
          </li>
        ))}
      </ul>
    </Frame>
  );
}
