import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";

/**
 * The Supabase client for server components, actions and route handlers.
 * One per request: a layout, its page and the nav all ask for it, and each
 * client used to re-read the cookies and hold its own session copy.
 */
export const createClient = cache(async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(
          cookiesToSet: { name: string; value: string; options: CookieOptions }[]
        ) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component — session refresh is handled by middleware.
          }
        },
      },
    }
  );
});

/**
 * The signed-in member's id, or null. Read from the session cookie's access
 * token, whose signature is checked here against the project's public
 * signing key (`getClaims()`), so a page costs no round trip to the Auth
 * server just to learn who is asking. The database still decides what they
 * may see: every query carries the same token and goes through RLS.
 *
 * Trade-off, accepted: a session revoked elsewhere (sign-out on another
 * device, admin ban) keeps working here until its access token expires, an
 * hour at most. `getUser()` asked the server each time and noticed at once.
 * Actions that change data keep `getUser()`.
 */
export const getUserId = cache(async function getUserId(): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return null;
  return subjectOf(data.claims);
});

/** The user id a verified set of JWT claims speaks for, or null. */
export function subjectOf(claims: { sub?: unknown; role?: unknown } | null | undefined) {
  if (!claims || typeof claims.sub !== "string" || claims.sub.length === 0) return null;
  // Only real members: the anon key's own token has role "anon" and no sub.
  if (claims.role !== undefined && claims.role !== "authenticated") return null;
  return claims.sub;
}
