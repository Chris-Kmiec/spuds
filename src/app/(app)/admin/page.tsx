import { DemoSwitch } from "./demo-switch";
import { Card } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/data";
import { getDemoMode } from "@/lib/demo-mode";
import { createClient } from "@/lib/supabase/server";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

export const metadata = { title: "Numbers", robots: { index: false } };

type Week = {
  week_start: string;
  signups: number;
  invited_signups: number;
  parties_posted: number;
  rsvps: number;
  checked_in: number;
  parties_with_3_in: number;
};
type Totals = {
  members: number;
  hosts: number;
  upcoming_parties: number;
  repeat_guests: number;
  open_reports: number;
  top_inviters: { username: string; name: string; brought: number }[];
};

function weekLabel(start: string, index: number) {
  const [y, m, d] = start.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return index === 0 ? `This week (from ${date})` : `Week of ${date}`;
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <dd className="font-display text-2xl font-extrabold">{value}</dd>
      <dt className="text-xs text-soil-800/70">{label}</dt>
    </div>
  );
}

/**
 * The founder's page: the launch plan's weekly funnel and the demo-parties
 * switch. Admins only; to everyone else this address doesn't exist. The
 * numbers come from functions that check again in the database (00045), and
 * leave out the demo accounts and demo parties.
 */
export default async function AdminPage() {
  const { userId } = await getCurrentProfile();
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!userId || isAdmin !== true) notFound();

  const [{ data: weekRows }, { data: totalsData }, demoMode] = await Promise.all([
    supabase.rpc("admin_weekly_numbers", { p_weeks: 8 }),
    supabase.rpc("admin_totals"),
    getDemoMode(),
  ]);
  const weeks = (weekRows ?? []) as Week[];
  const totals = totalsData as Totals | null;

  return (
    <div className="space-y-6 pt-2">
      <header className="flex items-center gap-3">
        <Link href="/profile" className="rounded-full bg-surface p-2 shadow-sm" aria-label="Back to profile">
          <ArrowLeft className="size-5" />
        </Link>
        <div>
          <h1 className="font-display text-3xl font-extrabold">Numbers</h1>
          <p className="text-sm text-soil-800/70">Real people and real parties only. Weeks start Monday, Detroit time.</p>
        </div>
      </header>

      {totals && (
        <section aria-labelledby="totals-title">
          <h2 id="totals-title" className="mb-2 font-display text-lg font-extrabold">
            So far
          </h2>
          <Card className="p-4">
            <dl className="grid grid-cols-3 gap-4">
              <Stat value={totals.members} label="Members" />
              <Stat value={totals.hosts} label="Hosts" />
              <Stat value={totals.upcoming_parties} label="Upcoming parties" />
              <Stat value={totals.repeat_guests} label="Came twice or more" />
              <Stat value={totals.open_reports} label="Open reports" />
            </dl>
          </Card>
        </section>
      )}

      <section aria-labelledby="weeks-title">
        <h2 id="weeks-title" className="mb-2 font-display text-lg font-extrabold">
          Week by week
        </h2>
        <div className="space-y-3">
          {weeks.map((w, i) => (
            <Card key={w.week_start} className="p-4">
              <h3 className="mb-3 text-sm font-semibold">{weekLabel(w.week_start, i)}</h3>
              <dl className="grid grid-cols-3 gap-4">
                <Stat value={w.signups} label="Signups" />
                <Stat value={w.invited_signups} label="Signups from an invite" />
                <Stat value={w.parties_posted} label="Parties posted" />
                <Stat value={w.rsvps} label="RSVPs" />
                <Stat value={w.checked_in} label="Checked in" />
                <Stat value={w.parties_with_3_in} label="Parties with 3+ checked in" />
              </dl>
            </Card>
          ))}
        </div>
      </section>

      {totals && (
        <section aria-labelledby="inviters-title">
          <h2 id="inviters-title" className="mb-2 font-display text-lg font-extrabold">
            Whose links bring people
          </h2>
          <Card className="p-4">
            {totals.top_inviters.length === 0 ? (
              <p className="text-sm text-soil-800/70">
                Nobody has joined through an invite link yet.
              </p>
            ) : (
              <ol className="space-y-2">
                {totals.top_inviters.map((t) => (
                  <li key={t.username} className="flex items-center justify-between gap-3 text-sm">
                    <Link href={`/profile/${t.username}`} className="min-w-0 truncate font-semibold hover:underline">
                      {t.name}
                    </Link>
                    <span className="shrink-0 text-soil-800/70">
                      {t.brought} {t.brought === 1 ? "member" : "members"}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </section>
      )}

      <section aria-labelledby="demo-title">
        <h2 id="demo-title" className="mb-2 font-display text-lg font-extrabold">
          Demo parties
        </h2>
        <Card className="p-4">
          <DemoSwitch mode={demoMode} />
        </Card>
      </section>
    </div>
  );
}
