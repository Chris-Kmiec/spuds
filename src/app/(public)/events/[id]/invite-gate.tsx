import { Mascot } from "@/components/brand";
import { Button } from "@/components/ui/button";
import Link from "next/link";

/**
 * What a signed-out visitor sees on an invite link. Invite-only parties are
 * shown only to signed-in people the host invited, so this page says nothing
 * about the party itself, not even whether the link is right. After signing
 * in or up they come straight back to it.
 */
export function InviteGate({ next }: { next: string }) {
  const to = encodeURIComponent(next);
  return (
    <div className="flex flex-col items-center px-4 py-16 text-center">
      <Mascot className="size-24" />
      <h1 className="mt-6 font-display text-3xl font-extrabold">
        You&apos;re invited to a private party
      </h1>
      <p className="mt-2 max-w-sm text-soil-800/70">
        The host keeps the details for invited guests. Create a free account,
        or log in, and you&apos;ll come straight back to your invitation.
      </p>
      <Link href={`/signup?next=${to}`} className="mt-6 block w-full max-w-xs">
        <Button size="lg" className="w-full">
          Create an account
        </Button>
      </Link>
      <Link
        href={`/login?next=${to}`}
        className="mt-4 text-sm font-semibold text-spud-500 hover:underline"
      >
        I already have an account
      </Link>
    </div>
  );
}
