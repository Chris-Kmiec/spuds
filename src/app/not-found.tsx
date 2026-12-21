import { Logo, Mascot } from "@/components/brand";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export const metadata = { title: "Page not found" };

/** Any address that doesn't lead anywhere. */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-cream-50 p-6 text-center">
      <Link href="/" aria-label="Spuds home">
        <Logo markClassName="size-8" />
      </Link>
      <Mascot className="mt-10 size-24" />
      <h1 className="mt-6 font-display text-3xl font-extrabold">
        We couldn&apos;t find that page
      </h1>
      <p className="mt-2 max-w-sm text-soil-800/70">
        The link may be old, or the address may have a typo in it.
      </p>
      <Link href="/discover" className="mt-6">
        <Button size="lg">Find parties near you</Button>
      </Link>
    </main>
  );
}
