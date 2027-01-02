"use client";

import { checkInMyself } from "@/app/(public)/events/[id]/actions";
import { Button } from "@/components/ui/button";
import { actionSettled } from "@/lib/after-action";
import type { LiveParty } from "@/lib/live-party";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/**
 * "Your party is on", shown at the top of every screen while a party you
 * host or are going to is live. For a guest who hasn't checked in it carries
 * the "I'm here" button, so opening Spuds anywhere is one tap from the list
 * of who's there. The party page has the full thing and sits outside this layout.
 */
export function LivePartyBanner({ party }: { party: LiveParty }) {
  const pathname = usePathname();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const href = `/events/${party.id}`;

  const waiting = party.role === "guest" && !party.checkedIn;

  function imHere() {
    setError(null);
    startTransition(async () => {
      const result = await checkInMyself(party.id, true);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      // The action's response redraws this page, which the push then leaves
      // behind. Let the action settle first (see actionSettled), so the push
      // fetches the party page once; the action cleared the router's cache
      // for it when it revalidated. Pushing in the same tick made Next fall
      // back to a full page load of the party page on top of the fetch.
      await actionSettled();
      router.push(`${href}#whos-here`);
    });
  }

  // Discover is a full-screen map with its own fixed search bar and sheet,
  // so there the banner floats just above the bottom navigation instead of
  // sitting at the top of the page (where it would be covered).
  const floating = pathname === "/discover";

  return (
    <aside
      aria-label="Your party is on"
      className={
        floating
          ? "above-nav fixed inset-x-0 z-40 mx-auto max-w-xl px-3 pb-3"
          : "mb-4"
      }
    >
      <div
        className={
          floating
            ? "rounded-card bg-surface p-3 pl-4 shadow-lg shadow-soil-800/20 ring-1 ring-soil-800/10"
            : "rounded-card bg-surface p-3 pl-4 shadow-sm shadow-soil-800/5"
        }
      >
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-display font-extrabold">
              {party.title}
            </p>
            <p className="text-xs text-soil-800/70">
              {waiting
                ? "It's on. Arrived?"
                : party.role === "host"
                  ? "Your party is on."
                  : "You're checked in."}
            </p>
          </div>
          {waiting ? (
            <Button className="shrink-0" onClick={imHere} disabled={pending}>
              {pending ? "Checking in…" : "I'm here"}
            </Button>
          ) : (
            <Link
              href={`${href}#whos-here`}
              className="inline-flex h-11 shrink-0 items-center rounded-xl border-2 border-soil-800/15 px-4 text-sm font-semibold hover:border-spud-400 hover:text-spud-500"
            >
              Who&apos;s here
            </Link>
          )}
        </div>
        {waiting && (
          <p className="mt-1 text-xs">
            <Link
              href={href}
              className="font-semibold text-soil-800/70 underline"
            >
              Open the party
            </Link>
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm font-semibold text-red-600">
            {error}
          </p>
        )}
      </div>
    </aside>
  );
}
