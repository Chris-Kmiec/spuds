-- 00049: make the "create the next party" job hard to knock over.
--
-- What was wrong:
--   1. Two runs of create_next_parties() at the same time raced. Both saw a
--      finished series, both inserted the next party; the loser's row was
--      dropped by "on conflict do nothing", but split_event_location() had
--      already written its address row, so the loser failed with a
--      foreign-key error. Production runs the job once an hour from pg_cron
--      so it never overlapped there, but the browser tests hit it often
--      enough to need a retry.
--   2. Any error in one series ended the whole run, so one broken series
--      (say, a timezone Postgres no longer knows) would stop every host's
--      next party from being created.
--
-- What changes (the body is otherwise the one from 00048):
--   - The run takes a transaction-level advisory lock first, so a second
--     run waits for the first to finish and then finds nothing left to do.
--   - Each series is handled in its own block. If it fails, the failure is
--     logged as a warning with the series id and the loop moves on.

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
  -- One run at a time. A second run blocks here until the first commits,
  -- then sees the parties it made and skips them.
  perform pg_advisory_xact_lock(hashtext('create_next_parties'));

  for s in
    select distinct on (ps.id)
           ps.frequency, e.*
      from party_series ps
      join events e on e.series_id = ps.id and e.host_id = ps.host_id
     where ps.active
     order by ps.id, e.start_time desc
  loop
    begin
      -- Wait until the latest party in the series is over.
      continue when coalesce(s.end_time, s.start_time + interval '3 hours') > now();

      -- Skip dates already past (e.g. the job was paused for a while).
      next_start := next_party_start(s.start_time, s.timezone, s.frequency);
      while next_start <= now() loop
        next_start := next_party_start(next_start, s.timezone, s.frequency);
      end loop;

      select * into loc from event_locations where event_id = s.id;

      -- The true spot goes in; split_event_location() gives the repeat the
      -- same public pin as every other party at that address.
      insert into events (
        host_id, community_id, series_id, title, description, image_url,
        event_type, games, platforms, start_time, end_time, timezone,
        location_name, address, latitude, longitude, capacity, price,
        skill_level, equipment, rules, join_mode, visibility, status
      ) values (
        s.host_id, s.community_id, s.series_id, s.title, s.description, s.image_url,
        s.event_type, s.games, s.platforms, next_start,
        next_start + (s.end_time - s.start_time), s.timezone,
        s.location_name, loc.address, loc.latitude, loc.longitude, s.capacity, s.price,
        s.skill_level, s.equipment, s.rules, s.join_mode, s.visibility, 'published'
      )
      on conflict (series_id, start_time) where series_id is not null do nothing
      returning id into new_id;

      continue when new_id is null;
      made := made + 1;

      if s.visibility = 'invite' then
        insert into event_invite_access (event_id, user_id)
        select new_id, a.user_id
          from event_attendees a
         where a.event_id = s.id and a.status = 'going' and a.user_id <> s.host_id
           and not private.is_blocked(a.user_id, s.host_id)
        on conflict (event_id, user_id) do nothing;
      end if;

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
         and not private.is_blocked(a.user_id, s.host_id)
      on conflict (user_id, event_id) where type = 'party_repeat' do nothing;
    exception when others then
      -- One series failing must not stop the rest. The warning lands in the
      -- Postgres logs with the series id, so it can be found and fixed.
      raise warning 'create_next_parties: series % skipped: % (%)',
        s.series_id, sqlerrm, sqlstate;
    end;
  end loop;

  return made;
end;
$$;
revoke execute on function public.create_next_parties() from public, anon, authenticated;
