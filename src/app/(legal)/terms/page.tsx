import { LegalPage, legalMetadata } from "@/components/legal-page";

export const dynamic = "force-static";
export const metadata = legalMetadata("Terms of Service");

export default function Page() {
  return <LegalPage doc="terms" />;
}
