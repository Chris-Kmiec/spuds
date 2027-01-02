import { InstallPrompt } from "@/components/install-prompt";
import { LegalLinks } from "@/components/legal-page";
import { ProfileSettings } from "../edit-form";
import { EventCard, type EventCardData } from "@/components/event-card";
import { hasProfileDetails, ProfileView } from "@/components/profile-view";
import { getCurrentProfile, getProfileViewData } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { EventRow, Profile, ClanSummary, PartySeries } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ChartNoAxesColumn, ChevronRight, LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata = { title: "Profile" };

export default async function MyProfilePage() {
  const { profile } = await getCurrentProfile();
  if (!profile) redirect("/login");

  const data = await getProfileViewData(profile.username);
  if (!data) redirect("/login");

  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("is_admin");
  // Upcoming parties I'm going to. The database keeps only published
  // parties that haven't started (`!inner` lets the filters on the embedded
  // party drop the row), so a long-time member doesn't pull their whole
  // history to show the next few.
  const { data: upcomingData } = await supabase
    .from("event_attendees")
    .select(
      "event:events!inner(*, host:profiles!events_host_id_fkey(id, username, display_name, avatar_url), attendees:event_attendees(status), clan:communities(name, slug, image_url), series:party_series(frequency, active))"
    )
    .eq("user_id", profile.id)
    .eq("status", "going")
    .eq("event.status", "published")
    .gt("event.start_time", new Date().toISOString());

  const upcoming = ((upcomingData ?? []) as unknown as {
    event: EventRow & {
      host: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
      attendees: { status: string }[];
      clan: ClanSummary | null;
      series: PartySeries | null;
    };
  }[])
    .map((r) => r.event)
    .filter(
      (e) =>
        e && e.status === "published" && new Date(e.start_time) > new Date()
    )
    .sort(
      (a, b) =>
        new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
    )
    .map(
      (e): EventCardData => ({
        ...e,
        going: e.attendees.filter((a) => a.status === "going").length,
      })
    );

  return (
    <div className="space-y-4 pt-2">
      <ProfileView
        data={data}
        actions={<ProfileSettings profile={profile} />}
        links={
          <>
            <InstallPrompt />

            <Link
              href="/profile/hosting"
              className="flex items-center gap-3 rounded-card bg-surface p-4 shadow-sm shadow-soil-800/5 transition-colors hover:bg-cream-100"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-spud-400/10 text-spud-500">
                <LayoutDashboard className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display font-extrabold">
                  Host dashboard
                </span>
                <span className="block text-sm text-soil-800/70">
                  Guests, check-ins and numbers
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-soil-800/40" />
            </Link>

            {isAdmin === true && (
              <Link
                href="/admin"
                className="flex items-center gap-3 rounded-card bg-surface p-4 shadow-sm shadow-soil-800/5 transition-colors hover:bg-cream-100"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-spud-400/10 text-spud-500">
                  <ChartNoAxesColumn className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display font-extrabold">Numbers</span>
                  <span className="block text-sm text-soil-800/70">
                    Weekly signups, parties and turnout
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-soil-800/40" />
              </Link>
            )}
          </>
        }
      />

      {upcoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-extrabold">
            Your upcoming parties
          </h2>
          <div
            className={cn(
              "grid grid-cols-1 gap-3",
              hasProfileDetails(data) && "lg:grid-cols-3 lg:gap-4"
            )}
          >
            {upcoming.map((e) => (
              <EventCard
                key={e.id}
                event={e}
                viewer={{
                  latitude: profile.latitude,
                  longitude: profile.longitude,
                }}
              />
            ))}
          </div>
        </section>
      )}

      <LegalLinks className="pt-4" />
    </div>
  );
}
