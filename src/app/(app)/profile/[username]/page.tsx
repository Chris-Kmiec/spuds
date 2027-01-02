import { PublicProfileActions } from "./profile-actions";
import { ProfileView } from "@/components/profile-view";
import { getBlockedIds, getCurrentProfile, getProfileViewData } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { BackLink } from "@/components/ui/back-link";
import { notFound, redirect } from "next/navigation";

export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  // The viewer, the profile and the viewer's block list don't depend on
  // each other, so they load together.
  const [{ profile: viewer }, data, blockedIds] = await Promise.all([
    getCurrentProfile(),
    getProfileViewData(username),
    getBlockedIds(),
  ]);

  if (viewer?.username === username) redirect("/profile");
  if (!data) notFound();

  // Follow and block state need both ids.
  const supabase = await createClient();
  const [{ data: followRow }, { data: myBlock }] = viewer
    ? await Promise.all([
        supabase
          .from("follows")
          .select("follower_id")
          .eq("follower_id", viewer.id)
          .eq("following_id", data.profile.id)
          .maybeSingle(),
        supabase
          .from("blocks")
          .select("blocked_id")
          .eq("blocker_id", viewer.id)
          .eq("blocked_id", data.profile.id)
          .maybeSingle(),
      ])
    : [{ data: null }, { data: null }];

  return (
    <div className="space-y-4 pt-2">
      <BackLink href="/discover" label="Back to Discover" />
      <ProfileView
        data={data}
        actions={
          viewer ? (
            <PublicProfileActions
              targetId={data.profile.id}
              username={username}
              name={data.profile.display_name ?? `@${username}`}
              isFollowing={!!followRow}
              blockedByMe={!!myBlock}
              blocked={blockedIds.has(data.profile.id)}
            />
          ) : null
        }
      />
    </div>
  );
}
