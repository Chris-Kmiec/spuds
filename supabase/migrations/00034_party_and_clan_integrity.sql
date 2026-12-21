-- =============================================================
-- SPUDS — things that weren't a user's to set
--
-- Smaller holes of the same kind (the app never offers these, the API
-- allowed them). Confirmed with tests, 2026-12-21:
--   * any host could mark their own party "featured", which puts it at the
--     top of Discover for everyone;
--   * a party could be attached to any clan, member or not, and then
--     showed on that clan's page as a clan party;
--   * joining a clan accepted any role, so anyone could list themselves as
--     its owner or admin;
--   * six helper functions were still callable from the public API.
-- =============================================================

-- ---------- parties ----------
create or replace function private.guard_party_fields()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  -- Staff and scheduled jobs (no signed-in user) may do as they like.
  if auth.uid() is null then
    return new;
  end if;

  -- Featuring is an editorial choice, not the host's.
  if tg_op = 'INSERT' then
    new.featured := false;
  else
    new.featured := old.featured;
  end if;

  -- Hosting "for a clan" needs membership of that clan.
  if new.community_id is not null
     and (tg_op = 'INSERT' or new.community_id is distinct from old.community_id)
     and not exists (
       select 1 from community_members m
        where m.community_id = new.community_id and m.user_id = new.host_id
     ) then
    raise exception 'Join the clan before hosting a party for it.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke execute on function private.guard_party_fields() from public, anon, authenticated;

drop trigger if exists guard_party_fields on public.events;
create trigger guard_party_fields
  before insert or update on public.events
  for each row execute function private.guard_party_fields();

-- ---------- clans ----------
-- Creating a clan makes its creator the owner through a trigger, which is
-- not subject to this policy. Everyone else joins as a member.
drop policy if exists "users can join communities" on public.community_members;
create policy "users can join communities"
  on public.community_members for insert
  with check (auth.uid() = user_id and role = 'member');

-- ---------- helper functions ----------
-- Only other database functions use these. None is dangerous on its own;
-- the rule (migration 00023) is that nothing internal is callable.
revoke execute on function private.create_profile_private() from public, anon, authenticated;
revoke execute on function public.after_party_nudge_at(timestamptz, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.area_from_address(text) from public, anon, authenticated;
revoke execute on function public.next_party_start(timestamptz, text, text) from public, anon, authenticated;
revoke execute on function public.random_pin_offset() from public, anon, authenticated;
