-- 00052: "Showed up to N parties" counts the last 12 months.
--
-- What was wrong: it counted every finished party a person was ever checked
-- in at, so the number only grew and said nothing about whether someone
-- still comes out.
--
-- What changes: only the window. Same function, same callers (the profile
-- badge and the "Came to N parties" line a host sees on a request to join).
-- Still finished parties only, so it never says where someone is right now.
--
-- Already on production: applied 2026-12-25 under the name
-- 00049_showed_up_window, but the file never reached the repo. Chris
-- confirmed the 12 months on 2027-01-02. Numbered 00052 because main has
-- another 00049. Same body, so applying it again changes nothing.

create or replace function public.showed_up_counts(p_users uuid[])
returns table (user_id uuid, parties integer)
language sql
stable
security definer set search_path = public
as $$
  select a.user_id, count(*)::integer
    from event_attendees a
    join events e on e.id = a.event_id
   where a.user_id = any (p_users)
     and a.checked_in_at is not null
     and coalesce(e.end_time, e.start_time + interval '4 hours') < now()
     and coalesce(e.end_time, e.start_time + interval '4 hours') >= now() - interval '12 months'
   group by a.user_id;
$$;
revoke execute on function public.showed_up_counts(uuid[]) from public;
grant execute on function public.showed_up_counts(uuid[]) to anon, authenticated;
