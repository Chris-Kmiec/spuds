"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  INSTALL_CHANGE_EVENT,
  INSTALL_DISMISSED_KEY,
  installMode,
  type InstallMode,
} from "@/lib/install";
import { Share, SquarePlus, X } from "lucide-react";
import { useEffect, useState } from "react";

/** Chrome's install prompt event (not in TypeScript's DOM types). */
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type InstallWindow = Window & { __spudsInstall?: InstallEvent | null };

function readDismissed() {
  try {
    const raw = window.localStorage.getItem(INSTALL_DISMISSED_KEY);
    return raw ? Number(raw) || null : null;
  } catch {
    return null; // private mode: just offer it
  }
}

/**
 * "Put Spuds on your home screen." Shown at moments someone has just
 * committed to something (after RSVPing or publishing) and on their profile;
 * never when Spuds is already installed, and not again for three months
 * after "Not now". Android uses the browser's own prompt; iPhone has none,
 * so it gets the two taps spelled out.
 */
export function InstallPrompt({ className }: { className?: string }) {
  const [mode, setMode] = useState<InstallMode>(null);

  useEffect(() => {
    const decide = () =>
      setMode(
        installMode({
          userAgent: navigator.userAgent,
          maxTouchPoints: navigator.maxTouchPoints,
          standalone:
            window.matchMedia("(display-mode: standalone)").matches ||
            (navigator as Navigator & { standalone?: boolean }).standalone === true,
          dismissedAt: readDismissed(),
          now: Date.now(),
          hasPrompt: !!(window as InstallWindow).__spudsInstall,
          touch: window.matchMedia("(pointer: coarse)").matches,
        }),
      );
    // The browser's offer arrives once, early, on whatever page was open; the
    // script in the root layout keeps it and tells us when it lands or goes.
    window.addEventListener(INSTALL_CHANGE_EVENT, decide);
    decide();
    return () => window.removeEventListener(INSTALL_CHANGE_EVENT, decide);
  }, []);

  if (!mode) return null;

  function dismiss() {
    try {
      window.localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now()));
    } catch {
      /* private mode: it will simply be offered again */
    }
    setMode(null);
  }

  async function install() {
    const w = window as InstallWindow;
    const event = w.__spudsInstall;
    if (!event) return;
    w.__spudsInstall = null; // a prompt can only be used once
    await event.prompt();
    const { outcome } = await event.userChoice;
    if (outcome === "accepted") setMode(null);
    else dismiss();
  }

  return (
    <Card className={className}>
      <section aria-labelledby="install-title" className="relative p-4 pr-12">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Not now"
          className="absolute right-1 top-1 flex size-11 items-center justify-center rounded-full text-soil-800/70 hover:text-soil-800"
        >
          <X className="size-4" aria-hidden />
        </button>
        <h2 id="install-title" className="font-display text-base font-extrabold">
          Put Spuds on your home screen
        </h2>
        <p className="mt-1 text-sm text-soil-800/70">
          Your parties and chats, one tap away. No app store needed.
        </p>
        {mode === "prompt" ? (
          <Button size="sm" className="mt-3" onClick={install}>
            <SquarePlus className="size-4" aria-hidden /> Add to home screen
          </Button>
        ) : (
          <ol className="mt-3 space-y-1.5 text-sm">
            <li className="flex items-center gap-2">
              <span className="font-semibold">1.</span> Tap
              <Share className="size-4" aria-hidden />
              <span className="font-semibold">Share</span> in your browser
            </li>
            <li className="flex items-center gap-2">
              <span className="font-semibold">2.</span> Choose
              <SquarePlus className="size-4" aria-hidden />
              <span className="font-semibold">Add to Home Screen</span>
            </li>
          </ol>
        )}
      </section>
    </Card>
  );
}
