import { Mascot } from "@/components/brand";
import { Button } from "@/components/ui/button";
import Link from "next/link";

/**
 * A party link that no longer leads to a party: the host cancelled it, it
 * was never published, or the link is wrong. We can't say which (cancelled
 * and draft parties are hidden from everyone but the host), so say what it
 * most likely is and offer the way forward.
 */
export default function PartyNotFound() {
  return (
    <div className="flex flex-col items-center px-4 py-16 text-center">
      <Mascot className="size-24" />
      <h1 className="mt-6 font-display text-3xl font-extrabold">
        This party isn&apos;t available
      </h1>
      <p className="mt-2 max-w-sm text-soil-800/70">
        The host may have cancelled it, or the link may be wrong. If you had a
        spot, check your notifications.
      </p>
      <Link href="/discover" className="mt-6">
        <Button size="lg">Find another party</Button>
      </Link>
    </div>
  );
}
