import { Mascot } from "@/components/brand";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export const metadata = { title: "Account deleted", robots: { index: false } };

/** Where someone lands after deleting their account. */
export default function GoodbyePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-cream-50 px-4 py-16 text-center">
      <Mascot className="size-24" />
      <h1 className="mt-6 font-display text-3xl font-extrabold">Your account is deleted</h1>
      <p className="mt-2 max-w-sm text-soil-800/70">
        Your profile, parties, messages and photos are gone, and you&apos;re
        signed out. Thanks for playing with us. You&apos;re welcome back any
        time.
      </p>
      <Link href="/" className="mt-6">
        <Button size="lg">Back to Spuds</Button>
      </Link>
    </main>
  );
}
