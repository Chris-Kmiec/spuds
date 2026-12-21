-- =============================================================
-- SPUDS — a switch for the demo parties, and who may flip it
--
-- The demo parties (hosted by the demo accounts) made the app look alive
-- before launch. At launch they are made-up listings next to real ones, so
-- the founder needs one switch:
--
--   show   as today
--   label  shown, marked "Example"
--   hide   left out of Discover, the map and clan pages for real members;
--          their links still open (the production tests and demos use them)
--
-- Three pieces:
--   events.demo     true for a party hosted by a demo account. Set by the
--                   database, never by the host.
--   app_settings    one row per setting; everyone may read, only admins write
--                   (through set_demo_parties()).
--   app_admins      who is an admin. Rows are added by hand in the Supabase
--                   dashboard: there is deliberately no way to do it from
--                   the app.
-- =============================================================

-- ---------- which parties are demos ----------
alter table public.events add column if not exists demo boolean not null default false;

-- Demo accounts have ids starting a0000000- (supabase/seed.sql, 00014).
create or replace function private.mark_demo_party()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.demo := new.host_id::text like 'a0000000-%';
  return new;
end;
$$;
revoke execute on function private.mark_demo_party() from public, anon, authenticated;

drop trigger if exists mark_demo_party on public.events;
create trigger mark_demo_party
  before insert or update of demo, host_id on public.events
  for each row execute function private.mark_demo_party();

update public.events set demo = true
 where host_id::text like 'a0000000-%' and not demo;

create index if not exists events_demo_idx on public.events (demo) where demo;

-- ---------- admins ----------
create table if not exists public.app_admins (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;

drop policy if exists "people can see whether they are an admin" on public.app_admins;
create policy "people can see whether they are an admin" on public.app_admins
  for select to authenticated
  using (user_id = auth.uid());
revoke all on public.app_admins from anon, authenticated;
grant select on public.app_admins to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (select 1 from app_admins a where a.user_id = auth.uid());
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------- settings ----------
create table if not exists public.app_settings (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
alter table public.app_settings enable row level security;

drop policy if exists "settings are readable by everyone" on public.app_settings;
create policy "settings are readable by everyone" on public.app_settings
  for select using (true);
revoke all on public.app_settings from anon, authenticated;
grant select (key, value) on public.app_settings to anon, authenticated;

insert into public.app_settings (key, value) values ('demo_parties', 'show')
on conflict (key) do nothing;

create or replace function public.set_demo_parties(p_mode text)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change this.' using errcode = 'P0001';
  end if;
  if p_mode is null or p_mode not in ('show', 'label', 'hide') then
    raise exception 'Choose show, label or hide.' using errcode = 'P0001';
  end if;
  insert into app_settings (key, value, updated_at, updated_by)
  values ('demo_parties', p_mode, now(), auth.uid())
  on conflict (key) do update
    set value = excluded.value, updated_at = now(), updated_by = auth.uid();
end;
$$;
revoke execute on function public.set_demo_parties(text) from public, anon;
grant execute on function public.set_demo_parties(text) to authenticated;
