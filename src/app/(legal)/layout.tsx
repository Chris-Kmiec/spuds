import { Logo } from "@/components/brand";
import { LegalLinks } from "@/components/legal-page";
import Link from "next/link";

/** The frame around Terms, Privacy, Safety and Community guidelines. */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-cream-50">
      <header className="mx-auto flex max-w-2xl items-center px-4 py-4">
        <Link href="/" aria-label="Spuds home">
          <Logo />
        </Link>
      </header>
      <main className="mx-auto max-w-2xl px-4 pb-12 pt-2">{children}</main>
      <footer className="border-t border-soil-800/10 px-4 py-6">
        <LegalLinks />
      </footer>
    </div>
  );
}
