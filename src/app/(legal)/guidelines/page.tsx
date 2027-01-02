import { LegalPage, legalMetadata } from "@/components/legal-page";

export const dynamic = "force-static";
export const metadata = legalMetadata("Community Guidelines");

export default function Page() {
  return <LegalPage doc="guidelines" />;
}
