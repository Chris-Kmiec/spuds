import { LegalPage } from "@/components/legal-page";
import { LEGAL_DRAFT } from "@/lib/legal-status";

export const dynamic = "force-static";
export const metadata = {
  title: "Community Guidelines",
  // Drafts stay out of search engines until a lawyer has approved them.
  robots: LEGAL_DRAFT ? { index: false, follow: false } : undefined,
};

export default function Page() {
  return <LegalPage doc="guidelines" draft={LEGAL_DRAFT} />;
}
