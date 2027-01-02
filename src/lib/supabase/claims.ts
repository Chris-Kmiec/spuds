import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Who the session cookie speaks for, without a round trip to the Auth
 * server. `getClaims()` checks the access token's signature against the
 * project's public signing key (ES256; the key set is fetched once and kept
 * for ten minutes), refreshes the session first if the token has expired,
 * and rejects a token that was edited. On a project that signs with a
 * shared secret (HS256, no `kid`) it falls back to a network `getUser()`,
 * which is what every caller did before.
 *
 * Trade-off, accepted for reads: a session revoked elsewhere (sign-out on
 * another device, an admin deleting it) keeps rendering pages here until its
 * access token expires, an hour at most. The REST API never checked that
 * (PostgREST only validates the token), so what a person can read was
 * already bound to the token's lifetime. Actions that change data keep
 * `getUser()`.
 */
export async function sessionUserId(supabase: SupabaseClient): Promise<string | null> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return null;
  return subjectOf(data.claims);
}

/** The member id a verified set of JWT claims speaks for, or null. */
export function subjectOf(
  claims: { sub?: unknown; role?: unknown } | null | undefined
): string | null {
  if (!claims || typeof claims.sub !== "string" || claims.sub.length === 0) return null;
  // Only real members: the anon key's own token has role "anon" and no sub.
  if (claims.role !== undefined && claims.role !== "authenticated") return null;
  return claims.sub;
}
