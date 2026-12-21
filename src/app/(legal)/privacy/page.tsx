import { LegalPage } from "@/components/legal-page";
import { LEGAL_DRAFT } from "@/lib/legal-status";

export const dynamic = "force-static";
export const metadata = {
  title: "Privacy Policy",
  // Drafts stay out of search engines until a lawyer has approved them.
  robots: LEGAL_DRAFT ? { index: false, follow: false } : undefined,
};

export default function Page() {
  return <LegalPage doc="privacy" draft={LEGAL_DRAFT} />;
}
