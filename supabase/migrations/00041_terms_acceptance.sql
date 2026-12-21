-- =============================================================
-- SPUDS — a record of agreeing to the Terms
--
-- When signup starts asking people to agree to the Terms and Privacy Policy
-- and confirm their age (switched off until a lawyer approves the wording),
-- this is where the answer is kept: when they agreed, and to which version.
--
-- It lives in profile_private, which only the person themselves can read.
-- The two columns can be written only by accept_terms(), which stamps the
-- database's own clock, so the record can't be back-dated or made up by
-- editing the row directly.
-- =============================================================

alter table public.profile_private
  add column if not exists accepted_terms_at timestamptz,
  add column if not exists accepted_terms_version text;

alter table public.profile_private drop constraint if exists profile_private_terms_version_check;
alter table public.profile_private add constraint profile_private_terms_version_check
  check (accepted_terms_version is null or char_length(accepted_terms_version) between 1 and 40);

-- Direct edits to the two columns are quietly undone.
create or replace function private.protect_terms_acceptance()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null or coalesce(current_setting('spuds.accepting_terms', true), '') = 'on' then
    return new; -- staff, or accept_terms() itself
  end if;
  if tg_op = 'INSERT' then
    new.accepted_terms_at := null;
    new.accepted_terms_version := null;
  else
    new.accepted_terms_at := old.accepted_terms_at;
    new.accepted_terms_version := old.accepted_terms_version;
  end if;
  return new;
end;
$$;
revoke execute on function private.protect_terms_acceptance() from public, anon, authenticated;

drop trigger if exists protect_terms_acceptance on public.profile_private;
create trigger protect_terms_acceptance
  before insert or update on public.profile_private
  for each row execute function private.protect_terms_acceptance();

-- Records that the caller agreed to this version, now. Agreeing again to
-- the same version keeps the original time; a new version is a new record.
create or replace function public.accept_terms(p_version text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  v text := btrim(coalesce(p_version, ''));
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = 'P0001';
  end if;
  if v = '' or char_length(v) > 40 then
    raise exception 'Unknown version of the terms.' using errcode = 'P0001';
  end if;

  perform set_config('spuds.accepting_terms', 'on', true);
  insert into profile_private (user_id, accepted_terms_at, accepted_terms_version)
  values (me, now(), v)
  on conflict (user_id) do update
    set accepted_terms_at = now(), accepted_terms_version = excluded.accepted_terms_version
  where profile_private.accepted_terms_version is distinct from excluded.accepted_terms_version;
  perform set_config('spuds.accepting_terms', 'off', true);
end;
$$;
revoke execute on function public.accept_terms(text) from public, anon;
grant execute on function public.accept_terms(text) to authenticated;
