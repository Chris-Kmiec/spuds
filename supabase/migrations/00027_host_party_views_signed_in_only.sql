-- =============================================================
-- SPUDS — host_party_views is signed-in only, from a clean build too
--
-- 00016 revoked EXECUTE from `public` and granted it to `authenticated`,
-- but Supabase also grants every new function to `anon` directly, and
-- revoking from `public` doesn't remove that. On the live database this
-- was fixed by hand on 2026-12-19 (a one-off recorded there as "00016b")
-- and never made it into the repo, so a database built from these files
-- let logged-out callers run the function. It only ever returns the
-- caller's own parties, so nothing leaked; this brings the repo in line
-- with production. On production it changes nothing.
-- =============================================================

revoke execute on function public.host_party_views() from public, anon;
grant execute on function public.host_party_views() to authenticated;
