-- =============================================================
-- SPUDS — private profile fields, phase 1 of 2
--
-- profiles is readable by everyone (it has to be: names and avatars show
-- on public party pages). But it also held:
--   * latitude/longitude from onboarding's GPS prompt (~11 m precision,
--     i.e. effectively a home address), and
--   * email_opt_in / unsubscribe_token, which let anyone unsubscribe anyone.
-- All readable by anyone holding the public anon key.
--
-- These move to profile_private, readable and writable only by the user
-- themselves. Unsubscribe tokens are re-issued, since the old ones were
-- public. Phase 2 (00022) drops the old columns once the app no longer
-- reads them; until then the trigger below scrubs anything an older
-- deploy still writes there.
-- =============================================================

create table if not exists public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  latitude double precision,
  longitude double precision,
  email_opt_in boolean not null default true,
  unsubscribe_token uuid not null default gen_random_uuid() unique
);

alter table public.profile_private enable row level security;
revoke all on public.profile_private from anon;

drop policy if exists "users read their own private fields" on public.profile_private;
create policy "users read their own private fields"
  on public.profile_private for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "users add their own private fields" on public.profile_private;
create policy "users add their own private fields"
  on public.profile_private for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "users update their own private fields" on public.profile_private;
create policy "users update their own private fields"
  on public.profile_private for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Backfill. Tokens are fresh (column default), not copied: the old ones leaked.
insert into public.profile_private (user_id, latitude, longitude, email_opt_in)
select id, latitude, longitude, coalesce(email_opt_in, true)
from public.profiles
on conflict (user_id) do nothing;

-- Every new profile gets a private row, so email always has a token.
create or replace function private.create_profile_private()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into profile_private (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists create_profile_private on public.profiles;
create trigger create_profile_private
  after insert on public.profiles
  for each row execute function private.create_profile_private();

-- Transitional: an older deploy may still write coordinates or the opt-in
-- to profiles. Move them across and keep profiles clean. Dropped in 00022.
create or replace function private.scrub_profile_private_fields()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.latitude is not null or new.longitude is not null then
    insert into profile_private (user_id, latitude, longitude)
    values (new.id, new.latitude, new.longitude)
    on conflict (user_id) do update
      set latitude = excluded.latitude, longitude = excluded.longitude;
    new.latitude := null;
    new.longitude := null;
  end if;
  return new;
end;
$$;

drop trigger if exists scrub_profile_private_fields on public.profiles;
create trigger scrub_profile_private_fields
  before insert or update of latitude, longitude on public.profiles
  for each row execute function private.scrub_profile_private_fields();

update public.profiles set latitude = null, longitude = null
where latitude is not null or longitude is not null;

-- Email reads opt-in and token from the private table now.
create or replace function public.unsubscribe_by_token(p_token uuid)
returns boolean
language plpgsql
security definer set search_path = public
as $$
declare
  hit int;
begin
  update public.profile_private
    set email_opt_in = false
    where unsubscribe_token = p_token;
  get diagnostics hit = row_count;
  return hit > 0;
end;
$$;

create or replace function public.dispatch_notification_email()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'net', 'extensions'
as $$
declare
  cfg record;
  recipient record;
  party record;
  actor_name text;
begin
  select * into cfg from private.email_config where id = 1;
  if cfg is null then
    return new;
  end if;

  if new.type not in ('waitlist_promoted', 'new_rsvp', 'new_review') then
    return new;
  end if;

  select pp.unsubscribe_token, pp.email_opt_in, u.email
    into recipient
    from public.profile_private pp
    join auth.users u on u.id = pp.user_id
    where pp.user_id = new.user_id;

  if recipient is null or not recipient.email_opt_in or recipient.email is null then
    return new;
  end if;

  select title,
         to_char(start_time AT TIME ZONE coalesce(timezone, 'America/Chicago'),
                 'Dy Mon DD, HH12:MI AM') as when_text
    into party
    from public.events where id = new.event_id;

  select coalesce(display_name, username) into actor_name
    from public.profiles where id = new.actor_id;

  perform net.http_post(
    url     := cfg.endpoint,
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'x-spuds-secret', cfg.secret
               ),
    body    := jsonb_build_object(
                 'to', recipient.email,
                 'type', new.type,
                 'unsubscribe_token', recipient.unsubscribe_token,
                 'party_title', coalesce(party.title, ''),
                 'when', coalesce(party.when_text, ''),
                 'actor_name', coalesce(actor_name, 'Someone'),
                 'link', 'https://getspuds.com' || new.link
               )
  );

  update public.notifications set emailed_at = now() where id = new.id;
  return new;
end;
$$;
