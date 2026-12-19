-- =============================================================
-- SPUDS — private profile fields, phase 2 of 2
-- Run only after the app reads profile_private (deployed with 00021).
-- Drops the leaked columns from the public profiles table.
-- =============================================================

drop trigger if exists scrub_profile_private_fields on public.profiles;
drop function if exists private.scrub_profile_private_fields();

drop index if exists public.profiles_unsubscribe_token_idx;

alter table public.profiles
  drop column if exists latitude,
  drop column if exists longitude,
  drop column if exists email_opt_in,
  drop column if exists unsubscribe_token;
