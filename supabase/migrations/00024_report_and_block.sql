-- =============================================================
-- SPUDS — report and block
--
-- Blocks: either person in a block can't RSVP to the other's parties,
-- DM the other or follow the other. Blocking someone also removes follows
-- both ways and takes the blocked person off the blocker's upcoming guest
-- lists. Only the blocker can see their own blocks; the app hides blocked
-- people (either direction) with public.blocked_user_ids().
--
-- Reports: write-only for users. The founder reviews them in the Supabase
-- table editor (and gets an email when REPORTS_EMAIL is set on Vercel).
-- =============================================================

-- ---------- blocks ----------
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);

alter table public.blocks enable row level security;
revoke all on public.blocks from anon;

drop policy if exists "users see own blocks" on public.blocks;
create policy "users see own blocks"
  on public.blocks for select to authenticated
  using (auth.uid() = blocker_id);
drop policy if exists "users block" on public.blocks;
create policy "users block"
  on public.blocks for insert to authenticated
  with check (auth.uid() = blocker_id);
drop policy if exists "users unblock" on public.blocks;
create policy "users unblock"
  on public.blocks for delete to authenticated
  using (auth.uid() = blocker_id);

-- true when either person has blocked the other
create or replace function private.is_blocked(a uuid, b uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b)
       or (blocker_id = b and blocked_id = a)
  );
$$;

-- everyone the caller has blocked or been blocked by
create or replace function public.blocked_user_ids()
returns setof uuid
language sql stable security definer
set search_path = public
as $$
  select blocked_id from public.blocks where blocker_id = auth.uid()
  union
  select blocker_id from public.blocks where blocked_id = auth.uid();
$$;
revoke execute on function public.blocked_user_ids() from public, anon;
grant execute on function public.blocked_user_ids() to authenticated;

-- ---------- enforcement ----------

-- RSVPs: no joining a party whose host you've blocked or who blocked you
create or replace function private.enforce_block_rsvp()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.status in ('going', 'waitlist') and exists (
    select 1 from public.events e
    where e.id = new.event_id and private.is_blocked(e.host_id, new.user_id)
  ) then
    raise exception 'You can''t join this party.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists enforce_block_rsvp on public.event_attendees;
create trigger enforce_block_rsvp
  before insert or update of status on public.event_attendees
  for each row execute function private.enforce_block_rsvp();

-- DMs: no adding a blocked person to a DM, no sending into one
create or replace function private.enforce_block_dm_participant()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.conversations c
    join public.conversation_participants p on p.conversation_id = c.id
    where c.id = new.conversation_id and c.type = 'dm'
      and p.user_id <> new.user_id
      and private.is_blocked(p.user_id, new.user_id)
  ) then
    raise exception 'You can''t message this person.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists enforce_block_dm_participant on public.conversation_participants;
create trigger enforce_block_dm_participant
  before insert on public.conversation_participants
  for each row execute function private.enforce_block_dm_participant();

create or replace function private.enforce_block_message()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.conversations c
    join public.conversation_participants p on p.conversation_id = c.id
    where c.id = new.conversation_id and c.type = 'dm'
      and p.user_id <> new.sender_id
      and private.is_blocked(p.user_id, new.sender_id)
  ) then
    raise exception 'You can''t message this person.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists enforce_block_message on public.messages;
create trigger enforce_block_message
  before insert on public.messages
  for each row execute function private.enforce_block_message();

-- Follows
create or replace function private.enforce_block_follow()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if private.is_blocked(new.follower_id, new.following_id) then
    raise exception 'You can''t follow this person.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists enforce_block_follow on public.follows;
create trigger enforce_block_follow
  before insert on public.follows
  for each row execute function private.enforce_block_follow();

-- On block: drop follows both ways, take the blocked person off the
-- blocker's upcoming parties (frees their spot for the waitlist).
create or replace function private.apply_block()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and following_id = new.blocked_id)
     or (follower_id = new.blocked_id and following_id = new.blocker_id);

  update public.event_attendees a
  set status = 'cancelled'
  from public.events e
  where a.event_id = e.id
    and e.host_id = new.blocker_id
    and a.user_id = new.blocked_id
    and a.status in ('going', 'waitlist')
    and e.start_time > now();
  return new;
end;
$$;
drop trigger if exists apply_block on public.blocks;
create trigger apply_block
  after insert on public.blocks
  for each row execute function private.apply_block();

-- ---------- reports ----------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null
    default auth.uid(),
  reported_user_id uuid references public.profiles (id) on delete set null,
  event_id uuid references public.events (id) on delete set null,
  reason text not null check (reason in (
    'harassment', 'unsafe', 'spam', 'fake', 'inappropriate', 'other'
  )),
  details text check (char_length(details) <= 1000),
  status text not null default 'open'
    check (status in ('open', 'reviewed', 'actioned', 'dismissed')),
  created_at timestamptz not null default now(),
  check (reported_user_id is not null or event_id is not null)
);
create index if not exists reports_open_idx on public.reports (created_at desc)
  where status = 'open';

alter table public.reports enable row level security;
revoke all on public.reports from anon;
revoke update, delete on public.reports from authenticated;

drop policy if exists "users file reports" on public.reports;
create policy "users file reports"
  on public.reports for insert to authenticated
  with check (auth.uid() = reporter_id and status = 'open');

-- at most 10 reports a day per person, so the queue can't be flooded
create or replace function private.limit_reports()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if (select count(*) from public.reports
      where reporter_id = new.reporter_id
        and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You''ve sent a lot of reports today. Try again tomorrow.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists limit_reports on public.reports;
create trigger limit_reports
  before insert on public.reports
  for each row execute function private.limit_reports();

-- trigger/helper functions live in the unexposed private schema; keep
-- them uncallable all the same
revoke execute on function
  private.is_blocked(uuid, uuid),
  private.enforce_block_rsvp(),
  private.enforce_block_dm_participant(),
  private.enforce_block_message(),
  private.enforce_block_follow(),
  private.apply_block(),
  private.limit_reports()
from public, anon, authenticated;
