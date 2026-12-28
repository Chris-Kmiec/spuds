import { AppNav } from "@/components/app-nav";
import { LivePartyBanner } from "@/components/live-party-banner";
import { getLiveParty } from "@/lib/live-party";
import { getCurrentProfile, getUnreadCount, getUserId } from "@/lib/data";
import { redirect } from "next/navigation";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const userId = await getUserId();
  if (!userId) redirect("/login");

  // Everything else needs only the id, so it all goes out in one round.
  const [{ profile }, liveParty, unread] = await Promise.all([
    getCurrentProfile(),
    getLiveParty(userId),
    getUnreadCount(userId),
  ]);
  if (profile && !profile.onboarded) redirect("/onboarding");

  return (
    <div className="min-h-dvh bg-cream-50">
      <main className="pb-nav pt-top-nav mx-auto max-w-xl px-4">
        {liveParty && <LivePartyBanner party={liveParty} />}
        {children}
      </main>
      <AppNav userId={userId} unread={unread} />
    </div>
  );
}
