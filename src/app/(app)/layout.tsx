import { AppNav } from "@/components/app-nav";
import { LivePartyBanner } from "@/components/live-party-banner";
import { getLiveParty } from "@/lib/live-party";
import { getCurrentProfile } from "@/lib/data";
import { getUserId } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Who is asking comes from the session cookie, no round trip; the profile
  // and the live-party check then run side by side.
  const userId = await getUserId();
  if (!userId) redirect("/login");

  const [{ profile }, liveParty] = await Promise.all([
    getCurrentProfile(),
    getLiveParty(userId),
  ]);
  if (profile && !profile.onboarded) redirect("/onboarding");

  return (
    <div className="min-h-dvh bg-cream-50">
      <main className="pb-nav pt-top-nav mx-auto max-w-xl px-4">
        {liveParty && <LivePartyBanner party={liveParty} />}
        {children}
      </main>
      <AppNav />
    </div>
  );
}
