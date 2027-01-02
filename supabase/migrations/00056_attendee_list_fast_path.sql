-- Faster guest lists: the same rows, without a function call per row.
--
-- The SELECT policy on event_attendees called can_see_party() once for
-- every guest row read. That function is security definer, so Postgres
-- can't inline it: about 60 µs a row locally, 250 µs on the hosted
-- instance. Discover and the public /parties page read ten or so rows per
-- party, so the guest lists were most of their database time (45 of 55 ms
-- and 161 of 176 ms with 10,000 parties loaded), and 8.6 of the 9.7 ms of
-- the party page's query in production.
--
-- Who may see a guest row is unchanged:
--   * your own row, always;
--   * every row of a party you host;
--   * going, waitlisted and cancelled rows of a party you may see
--     (can_see_party: public, or invited, or asked to join; never across a
--     block with the host).
-- The new policy answers the common case first with plain SQL the planner
-- can run as an index lookup: a published public party whose host the
-- viewer hasn't blocked or been blocked by. The blocked set comes from
-- blocked_user_ids(), evaluated once per query, not once per row. Any row
-- that doesn't pass the fast path (invite-only parties, drafts, cancelled
-- parties) still goes through can_see_party() exactly as before.
--
-- blocked_user_ids() is now callable by logged-out visitors too, because
-- the policy runs as them; with no viewer it returns nothing.
-- tests/db/visibility.test.ts covers every position; row sets were also
-- compared before and after for every role on the scale data.

drop policy if exists "attendee lists are viewable by everyone" on public.event_attendees;
create policy "attendee lists are viewable by everyone" on public.event_attendees
  for select
  using (
    user_id = auth.uid()
    or exists (select 1 from public.events e
                where e.id = event_attendees.event_id
                  and (e.host_id = auth.uid()
                       or (event_attendees.status in ('going', 'waitlist', 'cancelled')
                           and e.status = 'published'
                           and e.visibility = 'public'
                           and e.host_id <> all (array(select public.blocked_user_ids())))))
    or (status in ('going', 'waitlist', 'cancelled')
        and public.can_see_party(event_id))
  );

grant execute on function public.blocked_user_ids() to anon;
