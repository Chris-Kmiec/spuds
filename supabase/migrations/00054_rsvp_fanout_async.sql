-- 00054: an RSVP no longer pays for the guest's followers.
--
-- What was wrong: private.notify_followers_going() (00025, 00039) wrote one
-- friend_going notification per follower inside the guest's own RSVP
-- transaction, and every row fired dispatch_notification_email() (four
-- lookups and one pg_net request each). Measured on the local stack, as the
-- guest through the API: 34 ms with no followers, 177 ms with 100, 1.1 s
-- with 1,000, and with 10,000 followers the statement hit the 8 s timeout
-- Supabase sets for signed-in users, so the RSVP itself was refused.
--
-- What changes:
--   - notify_followers_going() still writes the alerts itself when the guest
--     has 20 followers or fewer (every account today), so nothing changes for
--     them. Above that it writes one row to private.follower_alert_jobs and
--     returns; the job below tells the followers within a minute or two.
--   - private.send_follower_alerts(), run by pg_cron every minute, drains the
--     jobs in batches of 2,000 followers, with the same rules as the inline
--     path (public upcoming party, guest still going, not the host, not
--     already going or told, never across a block). Emails are untouched:
--     dispatch_notification_email() runs on the rows the job inserts exactly
--     as it runs on the rows the trigger inserts.
--
-- Order: safe before or after the code; the app does not change. It adds a
-- pg_cron job ("follower-alerts").

-- 1. The queue -----------------------------------------------------------
create table if not exists private.follower_alert_jobs (
  event_id    uuid not null references public.events (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  -- followers are told in id order; this is how far the job has got
  after_follower uuid,
  created_at  timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table private.follower_alert_jobs enable row level security;
revoke all on private.follower_alert_jobs from public, anon, authenticated;

-- 2. The RSVP trigger: inline for small accounts, queued for large ones -----
create or replace function private.notify_followers_going()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  actor_name text;
  inline_limit constant integer := 20;
  follower_sample integer;
begin
  if new.status <> 'going'
     or (tg_op = 'UPDATE' and old.status = 'going') then
    return new;
  end if;

  -- Count followers only up to the limit, so the check stays cheap however
  -- many there are.
  select count(*) into follower_sample
    from (select 1 from public.follows
           where following_id = new.user_id
           limit inline_limit + 1) s;

  if follower_sample > inline_limit then
    insert into private.follower_alert_jobs (event_id, user_id)
    values (new.event_id, new.user_id)
    on conflict do nothing;
    return new;
  end if;

  select coalesce(display_name, username) into actor_name
    from public.profiles where id = new.user_id;

  insert into public.notifications (user_id, actor_id, type, event_id, body, link)
  select f.follower_id, new.user_id, 'friend_going', e.id,
         actor_name || ' is going to ' || e.title,
         '/events/' || e.id
    from public.follows f
    join public.events e on e.id = new.event_id
   where f.following_id = new.user_id
     and e.status = 'published'
     and e.visibility = 'public'
     and e.start_time > now()
     and f.follower_id <> e.host_id
     -- already going or waitlisted: they know
     and not exists (
       select 1 from public.event_attendees a
        where a.event_id = e.id and a.user_id = f.follower_id
          and a.status in ('going', 'waitlist'))
     -- one alert per party, however many friends join
     and not exists (
       select 1 from public.notifications n
        where n.user_id = f.follower_id and n.event_id = e.id
          and n.type = 'friend_going')
     and not private.is_blocked(f.follower_id, new.user_id)
     and not private.is_blocked(f.follower_id, e.host_id);

  return new;
end;
$$;
revoke execute on function private.notify_followers_going() from public, anon, authenticated;

drop trigger if exists on_attendee_notify_followers on public.event_attendees;
create trigger on_attendee_notify_followers
  after insert or update of status on public.event_attendees
  for each row execute function private.notify_followers_going();

-- 3. The job that drains the queue ------------------------------------------
-- Each run takes the oldest jobs first and works through followers in batches
-- of 2,000, at most 10,000 followers per run, so a run stays short; what is
-- left waits for the next minute. Overlapping runs skip each other's jobs.
create or replace function private.send_follower_alerts()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  job record;
  batch_size constant integer := 2000;
  run_limit constant integer := 10000;
  batch_count integer;
  batch_last uuid;
  told integer := 0;
  total integer := 0;   -- followers looked at this run
  alerts integer := 0;  -- notifications written this run
begin
  for job in
    select j.event_id, j.user_id, j.after_follower
      from private.follower_alert_jobs j
     order by j.created_at
       for update skip locked
  loop
    exit when total >= run_limit;

    -- Work through this guest's followers a batch at a time.
    loop
    with batch as (
      select f.follower_id
        from public.follows f
       where f.following_id = job.user_id
         and (job.after_follower is null or f.follower_id > job.after_follower)
       order by f.follower_id
       limit batch_size
    ),
    sent as (
      insert into public.notifications (user_id, actor_id, type, event_id, body, link)
      select b.follower_id, job.user_id, 'friend_going', e.id,
             coalesce(p.display_name, p.username) || ' is going to ' || e.title,
             '/events/' || e.id
        from batch b
        join public.events e on e.id = job.event_id
        join public.profiles p on p.id = job.user_id
       where e.status = 'published'
         and e.visibility = 'public'
         and e.start_time > now()
         and b.follower_id <> e.host_id
         -- the guest is still going
         and exists (
           select 1 from public.event_attendees g
            where g.event_id = e.id and g.user_id = job.user_id
              and g.status = 'going')
         -- already going or waitlisted: they know
         and not exists (
           select 1 from public.event_attendees a
            where a.event_id = e.id and a.user_id = b.follower_id
              and a.status in ('going', 'waitlist'))
         -- one alert per party, however many friends join
         and not exists (
           select 1 from public.notifications n
            where n.user_id = b.follower_id and n.event_id = e.id
              and n.type = 'friend_going')
         and not private.is_blocked(b.follower_id, job.user_id)
         and not private.is_blocked(b.follower_id, e.host_id)
      returning 1
    )
    select count(*),
           (select b2.follower_id from batch b2 order by b2.follower_id desc limit 1),
           (select count(*) from sent)
      into batch_count, batch_last, told
      from batch b;

    total := total + batch_count;
    alerts := alerts + coalesce(told, 0);

    if batch_count < batch_size then
      delete from private.follower_alert_jobs
       where event_id = job.event_id and user_id = job.user_id;
      exit;
    end if;

    update private.follower_alert_jobs
       set after_follower = batch_last
     where event_id = job.event_id and user_id = job.user_id;
    job.after_follower := batch_last;
    exit when total >= run_limit;
    end loop;
  end loop;

  return alerts;
end;
$$;
revoke execute on function private.send_follower_alerts() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule('follower-alerts');
exception when others then
  null;
end;
$$;

select cron.schedule(
  'follower-alerts',
  '* * * * *',
  $$select private.send_follower_alerts();$$
);
