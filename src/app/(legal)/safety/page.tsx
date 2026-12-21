import { LegalPage } from "@/components/legal-page";
import { LEGAL_DRAFT } from "@/lib/legal-status";

export const dynamic = "force-static";
export const metadata = {
  title: "Staying safe",
  // Drafts stay out of search engines until a lawyer has approved them.
  robots: LEGAL_DRAFT ? { index: false, follow: false } : undefined,
};

export default function Page() {
  return <LegalPage doc="safety" draft={LEGAL_DRAFT} />;
}
