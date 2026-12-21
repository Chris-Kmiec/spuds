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

export async function toggleFollow(targetId: string, username: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  const { data: existing } = await supabase
    .from("follows")
    .select("follower_id")
    .eq("follower_id", user.id)
    .eq("following_id", targetId)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("follows")
      .delete()
      .eq("follower_id", user.id)
      .eq("following_id", targetId);
  } else {
    await supabase
      .from("follows")
      .insert({ follower_id: user.id, following_id: targetId });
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

  const { data: blocked } = await supabase.rpc("blocked_user_ids");
  if (((blocked ?? []) as unknown as string[]).includes(targetId))
    return { error: "You can't message this person." };

  // Reuse an existing DM with this person if one exists
  const { data: myConvs } = await supabase
    .from("conversation_participants")
    .select("conversation_id, conversation:conversations(type)")
    .eq("user_id", user.id);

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
