-- =============================================================
-- SPUDS — repeating parties
-- A host marks a party as repeating (weekly, every 2 weeks, or monthly on
-- the same weekday, e.g. "2nd Thursday"). Once the latest party in the
-- series ends, a job creates the next one, copying the latest party's
-- details (so edits to this week carry forward), and tells the guests who
-- were going that it's open. Only one upcoming party per series at a time.
--
-- Times are shifted in the party's own timezone, so 7pm stays 7pm across
-- daylight-saving changes. Same rules as src/lib/repeat.ts.
-- =============================================================

create table if not exists public.party_series (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  frequency text not null check (frequency in ('weekly', 'biweekly', 'monthly')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.party_series enable row level security;

drop policy if exists "series are viewable by everyone" on public.party_series;
create policy "series are viewable by everyone"
  on public.party_series for select using (true);
-- No insert/update policies: hosts change series through set_party_repeat().

alter table public.events
  add column if not exists series_id uuid references public.party_series (id) on delete set null;

create index if not exists events_series_idx on public.events (series_id, start_time desc);

-- One party per series per start time, so the job can never double up.
create unique index if not exists events_series_start_once
  on public.events (series_id, start_time)
  where series_id is not null;

-- ---------- next start time ----------
create or replace function public.next_party_start(p_start timestamptz, p_tz text, p_frequency text)
returns timestamptz
language plpgsql
immutable
as $$
declare
  local_start timestamp := p_start at time zone p_tz;
  nth integer := ceil(extract(day from local_start) / 7.0);
  candidate timestamp;
begin
  if p_frequency = 'weekly' then
    candidate := local_start + interval '7 days';
  elsif p_frequency = 'biweekly' then
    candidate := local_start + interval '14 days';
  else
    -- Monthly on the same weekday: the nth weekday of next month, where n
    -- is this party's week of the month (a 5th week counts as the 4th).
    candidate := local_start + interval '28 days';
    if date_trunc('month', candidate) = date_trunc('month', local_start)
       or ceil(extract(day from candidate) / 7.0) < least(nth, 4) then
      candidate := candidate + interval '7 days';
    end if;
  end if;
  return candidate at time zone p_tz;
end;
$$;

-- ---------- host turns repeating on, changes it, or stops it ----------
create or replace function public.set_party_repeat(p_event_id uuid, p_frequency text)
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  e events;
  sid uuid;
begin
  select * into e from events where id = p_event_id;
  if e.id is null or e.host_id is distinct from auth.uid() then
    raise exception 'Only the host can change how a party repeats.';
  end if;

  if p_frequency is null then
    update party_series set active = false
     where id = e.series_id and host_id = e.host_id;
    return null;
  end if;

  if p_frequency not in ('weekly', 'biweekly', 'monthly') then
    raise exception 'Unknown repeat: %', p_frequency;
  end if;

  select id into sid from party_series
   where id = e.series_id and host_id = e.host_id;
  if sid is null then
    insert into party_series (host_id, frequency)
    values (e.host_id, p_frequency)
    returning id into sid;
    update events set series_id = sid where id = e.id;
  else
    update party_series set frequency = p_frequency, active = true where id = sid;
  end if;

  return p_frequency;
end;
$$;

revoke all on function public.set_party_repeat(uuid, text) from public, anon;
grant execute on function public.set_party_repeat(uuid, text) to authenticated;

-- ---------- notifications ----------
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('waitlist_promoted', 'new_rsvp', 'new_review', 'new_follow',
                  'after_party', 'party_repeat'));

create unique index if not exists notifications_party_repeat_once
  on public.notifications (user_id, event_id)
  where type = 'party_repeat';

-- ---------- the job: create each series' next party ----------
create or replace function public.create_next_parties()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  s record;
  loc event_locations;
  next_start timestamptz;
  new_id uuid;
  made integer := 0;
begin
  for s in
    select distinct on (ps.id)
           ps.frequency, e.*
      from party_series ps
      join events e on e.series_id = ps.id and e.host_id = ps.host_id
     where ps.active
     order by ps.id, e.start_time desc
  loop
    -- Wait until the latest party in the series is over.
    continue when coalesce(s.end_time, s.start_time + interval '3 hours') > now();

    -- Skip dates already past (e.g. the job was paused for a while).
    next_start := next_party_start(s.start_time, s.timezone, s.frequency);
    while next_start <= now() loop
      next_start := next_party_start(next_start, s.timezone, s.frequency);
    end loop;

    select * into loc from event_locations where event_id = s.id;

    insert into events (
      host_id, community_id, series_id, title, description, image_url,
      event_type, games, platforms, start_time, end_time, timezone,
      location_name, address, latitude, longitude, capacity, price,
      skill_level, equipment, rules, status
    ) values (
      s.host_id, s.community_id, s.series_id, s.title, s.description, s.image_url,
      s.event_type, s.games, s.platforms, next_start,
      next_start + (s.end_time - s.start_time), s.timezone,
      s.location_name, loc.address, loc.latitude, loc.longitude, s.capacity, s.price,
      s.skill_level, s.equipment, s.rules, 'published'
    )
    on conflict (series_id, start_time) where series_id is not null do nothing
    returning id into new_id;

    continue when new_id is null;
    made := made + 1;

    insert into notifications (user_id, type, event_id, body, link)
    select a.user_id, 'party_repeat', new_id,
           'The next ' || s.title || ' is up for '
             || to_char(next_start at time zone s.timezone, 'Dy, Mon FMDD')
             || '. Save your spot.',
           '/events/' || new_id
      from event_attendees a
     where a.event_id = s.id
       and a.status = 'going'
       and a.user_id <> s.host_id
    on conflict (user_id, event_id) where type = 'party_repeat' do nothing;
  end loop;

  return made;
end;
$$;

revoke all on function public.create_next_parties() from public, anon, authenticated;

create extension if not exists pg_cron;

do $$
begin
  perform cron.unschedule('create-next-parties');
exception when others then
  null;
end;
$$;

select cron.schedule(
  'create-next-parties',
  '40 * * * *',
  $$select public.create_next_parties();$$
);
