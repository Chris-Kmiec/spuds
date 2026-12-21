-- =============================================================
-- SPUDS — the note a guest writes to the host is private
--
-- The guest list has to be public (faces on the party page), so
-- event_attendees is readable by everyone. But it also held `message`,
-- the note from the RSVP sheet ("Say hi to the host", or on approval
-- parties "Tell the host a bit about you"). People put phone numbers and
-- questions about the address there. Anyone, logged out, could read every
-- note on every party through the API. Confirmed with a test, 2026-12-21.
--
-- Same shape as private addresses (00018): notes move to rsvp_notes,
-- readable only by the guest who wrote it and the party's host. The app
-- keeps writing `message` on the RSVP; a trigger moves it across and
-- leaves the public column empty ('' clears a note, null leaves it alone).
-- =============================================================

create table if not exists public.rsvp_notes (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 1000),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

alter table public.rsvp_notes enable row level security;
revoke all on public.rsvp_notes from anon, authenticated;
grant select on public.rsvp_notes to authenticated;

drop policy if exists "guests and hosts read rsvp notes" on public.rsvp_notes;
create policy "guests and hosts read rsvp notes"
  on public.rsvp_notes for select to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.events e
                where e.id = rsvp_notes.event_id and e.host_id = auth.uid())
  );

create or replace function private.split_rsvp_note()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.message is null then
    return new; -- not written this time
  end if;

  if btrim(new.message) = '' then
    delete from rsvp_notes where event_id = new.event_id and user_id = new.user_id;
  else
    insert into rsvp_notes (event_id, user_id, message)
    values (new.event_id, new.user_id, left(btrim(new.message), 1000))
    on conflict (event_id, user_id)
      do update set message = excluded.message, updated_at = now();
  end if;

  new.message := null;
  return new;
end;
$$;

revoke execute on function private.split_rsvp_note() from public, anon, authenticated;

-- Runs last among the BEFORE triggers (name order), after the ones that
-- can refuse the RSVP.
drop trigger if exists split_rsvp_note on public.event_attendees;
create trigger split_rsvp_note
  before insert or update on public.event_attendees
  for each row execute function private.split_rsvp_note();

-- Move what's there. The update below goes through the trigger, which
-- finds the note already copied and empties the public column.
insert into public.rsvp_notes (event_id, user_id, message)
select event_id, user_id, left(btrim(message), 1000)
  from public.event_attendees
 where message is not null and btrim(message) <> ''
on conflict (event_id, user_id) do nothing;

update public.event_attendees set message = message where message is not null;
