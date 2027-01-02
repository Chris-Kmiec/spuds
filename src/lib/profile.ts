import type { MyProfile, Profile } from "@/lib/types";

/**
 * The public part of the signed-in user's profile: what anyone may see,
 * without the home coordinates `getCurrentProfile` adds from
 * profile_private. Listed field by field so a new private field can't
 * slip through by accident.
 */
export function publicProfile(p: MyProfile): Profile {
  return {
    id: p.id,
    username: p.username,
    display_name: p.display_name,
    avatar_url: p.avatar_url,
    bio: p.bio,
    location: p.location,
    onboarded: p.onboarded,
    created_at: p.created_at,
  };
}
