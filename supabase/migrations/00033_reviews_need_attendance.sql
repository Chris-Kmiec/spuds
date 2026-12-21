-- =============================================================
-- SPUDS — a review needs a party you actually went to
--
-- The insert policy on reviews only checked that the reviewer was the
-- caller. So anyone signed in could post a review of any host, for any
-- party (even one that hadn't happened), or use a real party to rate an
-- unrelated person. Host ratings are the trust signal on every party page.
-- Confirmed with tests, 2026-12-21.
--
-- Now a review is accepted only when:
--   * the person reviewed hosted that party,
--   * the reviewer had a confirmed spot ("going"), and
--   * the party is over.
-- This is the rule the party page already applied before showing the form.
-- =============================================================

create or replace function public.can_review(p_event uuid, p_host uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1
      from events e
      join event_attendees a on a.event_id = e.id
     where e.id = p_event
       and e.host_id = p_host
       and e.status in ('published', 'completed')
       and coalesce(e.end_time, e.start_time) < now()
       and a.user_id = auth.uid()
       and a.status = 'going'
  );
$$;

-- Used inside the policy below; it only answers about the caller.
revoke execute on function public.can_review(uuid, uuid) from public;
grant execute on function public.can_review(uuid, uuid) to anon, authenticated;

drop policy if exists "attendees can leave reviews" on public.reviews;
create policy "attendees can leave reviews"
  on public.reviews for insert
  with check (auth.uid() = reviewer_id and public.can_review(event_id, reviewed_user_id));
