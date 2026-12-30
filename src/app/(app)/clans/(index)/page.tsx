import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { Community } from "@/lib/types";
import { Plus, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export const metadata = { title: "Clans" };

const GRID = "grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4";

type CommunityWithCount = Community & { members: { count: number }[] };

export default async function CommunitiesPage() {
  const supabase = await createClient();
  const { userId } = await getCurrentProfile();

  const [{ data: communitiesData }, { data: myMemberships }] =
    await Promise.all([
      supabase
        .from("communities")
        .select("*, members:community_members(count)")
        .order("created_at", { ascending: true }),
      supabase
        .from("community_members")
        .select("community_id")
        .eq("user_id", userId!),
    ]);

  const communities = (communitiesData ?? []) as unknown as CommunityWithCount[];
  const mine = new Set((myMemberships ?? []).map((m) => m.community_id));

  const myCommunities = communities.filter((c) => mine.has(c.id));
  const discover = communities.filter((c) => !mine.has(c.id));

  return (
    <div data-page="wide" className="space-y-6">
      <PageHeader
        title="Clans"
        action={
          <Link href="/clans/new">
            <Button size="sm" variant="outline" className="whitespace-nowrap">
              <Plus className="size-4" /> New clan
            </Button>
          </Link>
        }
      />

      {myCommunities.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-extrabold">
            Your clans
          </h2>
          <div className={GRID}>
            {myCommunities.map((c) => (
              <CommunityCard key={c.id} community={c} isMember />
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-display text-lg font-extrabold">
          {myCommunities.length > 0 ? "More clans" : "Clans near you"}
        </h2>
        {discover.length === 0 && myCommunities.length === 0 && (
          <EmptyState title="No clans yet">
            <Link href="/clans/new" className="font-semibold text-spud-500">
              Start the first one
            </Link>
          </EmptyState>
        )}
        <div className={GRID}>
          {discover.map((c) => (
            <CommunityCard key={c.id} community={c} />
          ))}
        </div>
      </section>
    </div>
  );
}

function CommunityCard({
  community: c,
  isMember = false,
}: {
  community: CommunityWithCount;
  isMember?: boolean;
}) {
  return (
    <Link href={`/clans/${c.slug}`} className="block h-full">
      <Card className="flex h-full gap-3 overflow-hidden p-3 transition-colors hover:bg-cream-50">
        <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-cream-200">
          {c.image_url && (
            <Image
              src={c.image_url}
              alt={c.name}
              fill
              sizes="80px"
              className="object-cover"
            />
          )}
        </div>
        <div className="min-w-0 flex-1 py-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-display font-extrabold">{c.name}</h3>
            {isMember && (
              <span className="shrink-0 text-xs font-medium text-soil-800/70">
                Joined
              </span>
            )}
          </div>
          <p className="mt-0.5 line-clamp-2 text-sm text-soil-800/70">
            {c.description}
          </p>
          <p className="mt-1 flex items-center gap-x-3 text-xs font-semibold text-soil-800/70">
            <span className="flex items-center gap-1">
              <Users className="size-4" />
              {c.members?.[0]?.count ?? 0} members
            </span>
            {c.location && <span className="truncate">{c.location.split(",")[0]}</span>}
          </p>
        </div>
      </Card>
    </Link>
  );
}
