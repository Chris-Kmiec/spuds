"use client";

import { Mascot } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { useEffect } from "react";

/**
 * Shown when a page fails to load or crashes. Never shows the error itself
 * (it can contain database details); the digest is enough for us to find
 * it in the server logs.
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[70dvh] flex-col items-center justify-center p-6 text-center">
      <Mascot className="size-24" />
      <h1 className="mt-6 font-display text-3xl font-extrabold">
        Something went wrong
      </h1>
      <p className="mt-2 max-w-sm text-soil-800/70">
        That&apos;s on us, not you. Try again, and if it keeps happening, come
        back in a few minutes.
      </p>
      <div className="mt-6 flex gap-2">
        <Button size="lg" onClick={reset}>
          Try again
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={() => window.location.assign("/discover")}
        >
          Go to Discover
        </Button>
      </div>
      {error.digest && (
        <p className="mt-6 text-xs text-soil-800/50">Reference: {error.digest}</p>
      )}
    </main>
  );
}
