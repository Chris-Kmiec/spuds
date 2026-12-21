-- =============================================================
-- SPUDS — weekly numbers for the founder
--
-- The launch plan's funnel (docs/launch-plan.md, section 6), as functions
-- only an admin can call, so the numbers can be read on a phone instead of
-- pasted into the SQL editor.
--
-- "Real" means not a demo account (ids starting a0000000-) and not a demo
-- party. Weeks start on Monday, Detroit time.
-- =============================================================

create or replace function public.admin_weekly_numbers(p_weeks integer default 8)
returns table (
  week_start        date,
  signups           integer,
  invited_signups   integer,
  parties_posted    integer,
  rsvps             integer,
  checked_in        integer,
  parties_with_3_in integer
)
language plpgsql
stable
security definer set search_path = public
as $$
declare
  tz constant text := 'America/Detroit';
  weeks integer := least(greatest(coalesce(p_weeks, 8), 1), 52);
begin
  if not public.is_admin() then
    raise exception 'Only an admin can see this.' using errcode = 'P0001';
  end if;

  return query
  with w as (
    select (date_trunc('week', now() at time zone tz)::date - (7 * g))::date as ws
      from generate_series(0, weeks - 1) g
  ),
  bounds as (
    select ws,
           (ws::timestamp at time zone tz) as starts,
           ((ws + 7)::timestamp at time zone tz) as ends
      from w
  )
  select b.ws,
         (select count(*)::int from profiles p
           where p.id::text not like 'a0000000-%'
             and p.created_at >= b.starts and p.created_at < b.ends),
         (select count(*)::int from signup_sources s
           where s.invited_by is not null
             and s.user_id::text not like 'a0000000-%'
             and s.created_at >= b.starts and s.created_at < b.ends),
         (select count(*)::int from events e
           where not e.demo and e.status <> 'draft'
             and e.created_at >= b.starts and e.created_at < b.ends),
         (select count(*)::int from event_attendees a
           join events e on e.id = a.event_id
           where not e.demo
             and a.user_id::text not like 'a0000000-%'
             and a.status in ('going', 'waitlist', 'requested')
             and a.joined_at >= b.starts and a.joined_at < b.ends),
         (select count(*)::int from event_attendees a
           join events e on e.id = a.event_id
           where not e.demo
             and a.user_id::text not like 'a0000000-%'
             and a.checked_in_at >= b.starts and a.checked_in_at < b.ends),
         (select count(*)::int from events e
           where not e.demo
             and e.start_time >= b.starts and e.start_time < b.ends
             and (select count(*) from event_attendees a
                   where a.event_id = e.id and a.checked_in_at is not null) >= 3)
    from bounds b
   order by b.ws desc;
end;
$$;
revoke execute on function public.admin_weekly_numbers(integer) from public, anon;
grant execute on function public.admin_weekly_numbers(integer) to authenticated;

-- All-time totals and the people whose links brought the most new members.
create or replace function public.admin_totals()
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can see this.' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'members', (select count(*) from profiles p where p.id::text not like 'a0000000-%'),
    'hosts', (select count(distinct e.host_id) from events e
               where not e.demo and e.status in ('published', 'completed')),
    'upcoming_parties', (select count(*) from events e
               where not e.demo and e.status = 'published'
                 and coalesce(e.end_time, e.start_time) > now()),
    'repeat_guests', (select count(*) from (
               select a.user_id from event_attendees a
                 join events e on e.id = a.event_id
                where not e.demo and a.checked_in_at is not null
                  and a.user_id::text not like 'a0000000-%'
                group by a.user_id having count(*) >= 2) r),
    'open_reports', (select count(*) from reports r where r.status = 'open'),
    'top_inviters', coalesce((
               select jsonb_agg(jsonb_build_object('username', t.username, 'name', t.name, 'brought', t.n)
                                order by t.n desc, t.username)
                 from (select p.username, coalesce(p.display_name, p.username) as name, count(*) as n
                         from signup_sources s
                         join profiles p on p.id = s.invited_by
                        where s.user_id::text not like 'a0000000-%'
                        group by p.id, p.username, p.display_name
                        order by count(*) desc, p.username
                        limit 10) t), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.admin_totals() from public, anon;
grant execute on function public.admin_totals() to authenticated;
