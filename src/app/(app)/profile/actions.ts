"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { userMessage } from "@/lib/errors";

export async function updateProfile(input: {
  display_name: string;
  bio: string;
  location: string;
  avatar_url?: string | null;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  const patch: Record<string, string | null> = {
    display_name: input.display_name.trim() || null,
    bio: input.bio.trim() || null,
    location: input.location.trim() || null,
  };
  if (input.avatar_url !== undefined) patch.avatar_url = input.avatar_url;

  const { error } = await supabase
    .from("profiles")
    .update(patch)
    .eq("id", user.id);

  if (error) return { error: userMessage(error) };

  revalidatePath("/profile");
  return {};
}

/**
 * Follow or unfollow someone. The client sends the state it wants, so a
 * stale screen (the same profile open in two tabs) can't flip the follow
 * the wrong way, and the action needs no read before it writes.
 */
export async function toggleFollow(
  targetId: string,
  username: string,
  follow: boolean
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  if (follow) {
    const { error } = await supabase
      .from("follows")
      .insert({ follower_id: user.id, following_id: targetId });
    // Already following (23505, the primary key on the pair) is the state
    // they asked for, so it counts as success.
    if (error && error.code !== "23505") return { error: userMessage(error) };
  } else {
    const { error } = await supabase
      .from("follows")
      .delete()
      .eq("follower_id", user.id)
      .eq("following_id", targetId);
    if (error) return { error: userMessage(error) };
  }

  revalidatePath(`/profile/${username}`);
  return {};
}

export async function startDm(targetId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };
  if (targetId === user.id) return { error: "That's you!" };

  // Both reads need only the two ids, so they go out together. The block
  // check still comes first: nothing below runs for a blocked pair.
  const [{ data: blocked }, { data: myConvs }] = await Promise.all([
    supabase.rpc("blocked_user_ids"),
    // Reuse an existing DM with this person if one exists
    supabase
      .from("conversation_participants")
      .select("conversation_id, conversation:conversations(type)")
      .eq("user_id", user.id),
  ]);
  if (((blocked ?? []) as unknown as string[]).includes(targetId))
    return { error: "You can't message this person." };

  const dmIds = (myConvs ?? [])
    .filter(
      (c) => (c.conversation as unknown as { type: string })?.type === "dm"
    )
    .map((c) => c.conversation_id);

  if (dmIds.length > 0) {
    const { data: shared } = await supabase
      .from("conversation_participants")
      .select("conversation_id")
      .in("conversation_id", dmIds)
      .eq("user_id", targetId)
      .limit(1);
    if (shared && shared.length > 0)
      redirect(`/messages/${shared[0].conversation_id}`);
  }

  // Make the id here: reading the new row back (insert + select) fails RLS,
  // because you aren't a participant until the next insert. That bug kept
  // every DM from being created until 2026-12-19.
  const conv = { id: crypto.randomUUID() };
  const { error: convError } = await supabase
    .from("conversations")
    .insert({ id: conv.id, type: "dm" });
  if (convError) return { error: userMessage(convError) };

  // Insert self first so the participant policy lets us invite the other person
  const { error: selfError } = await supabase
    .from("conversation_participants")
    .insert({ conversation_id: conv.id, user_id: user.id });
  if (selfError) return { error: userMessage(selfError) };

  const { error: otherError } = await supabase
    .from("conversation_participants")
    .insert({ conversation_id: conv.id, user_id: targetId });
  if (otherError) return { error: userMessage(otherError) };

  redirect(`/messages/${conv.id}`);
}

/**
 * Follow several people at once (after-party "Follow everyone"). Never
 * unfollows, and skips people already followed, so it's safe to repeat.
 */
export async function followMany(targetIds: string[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  const rows = [...new Set(targetIds)]
    .filter((id) => id !== user.id)
    .map((id) => ({ follower_id: user.id, following_id: id }));
  if (rows.length === 0) return {};

  const { error } = await supabase
    .from("follows")
    .upsert(rows, {
      onConflict: "follower_id,following_id",
      ignoreDuplicates: true,
    });
  if (error) return { error: userMessage(error) };

  revalidatePath("/profile");
  return {};
}

const IMAGE_BUCKETS = ["avatars", "event-images", "community-images"] as const;

/**
 * Deletes the signed-in person's account for good. Their uploaded images go
 * first (through the Storage API, which is the only way to remove them),
 * then the database function removes everything else and tells the guests
 * of any upcoming party they host (migration 00040). `username` is what they
 * typed to confirm; the database checks it again.
 */
export async function deleteAccount(username: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in to delete your account." };

  // Check the confirmation before touching anything, so a typo can't cost
  // someone their photos while the account stays.
  const { data: me } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .maybeSingle();
  if (!me || me.username.toLowerCase() !== username.trim().toLowerCase()) {
    return { error: "Type your username exactly to confirm." };
  }

  // Every upload lives under "<user id>/" in its bucket.
  for (const bucket of IMAGE_BUCKETS) {
    for (let page = 0; page < 20; page++) {
      const { data: files, error } = await supabase.storage
        .from(bucket)
        .list(user.id, { limit: 100 });
      if (error || !files?.length) break;
      const { error: removeError } = await supabase.storage
        .from(bucket)
        .remove(files.map((f) => `${user.id}/${f.name}`));
      if (removeError) {
        console.error("deleteAccount: could not remove images", bucket, removeError);
        return { error: "We couldn't remove your photos, so your account was not deleted. Please try again." };
      }
    }
  }

  const { error } = await supabase.rpc("delete_my_account", { p_username: username.trim() });
  if (error) return { error: userMessage(error) };

  // The account is gone; clear this browser's session cookie.
  await supabase.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/goodbye");
}
