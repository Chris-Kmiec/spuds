import { LegalPage, legalMetadata } from "@/components/legal-page";

export const dynamic = "force-static";
export const metadata = legalMetadata("Staying safe");

export default function Page() {
  return <LegalPage doc="safety" />;
}
