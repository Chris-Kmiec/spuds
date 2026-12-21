-- =============================================================
-- SPUDS — tell guests when their party is cancelled
--
-- A host could cancel a party and nobody was told. Guests found out when
-- the party page stopped loading, or by turning up. Now everyone with a
-- place (going, on the waitlist, or waiting for an answer) gets an in-app
-- notification the moment the host cancels an upcoming party.
--
-- In-app only for now: whether this should also be an email is a product
-- decision (HANDOFF.md, decision 7 keeps email to a short list).
--
-- Also here: indexes for the lookups the app makes most, which the
-- foreign keys didn't have (Supabase's performance advisor, 2026-12-21).
-- =============================================================

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('waitlist_promoted', 'new_rsvp', 'new_review', 'new_follow',
                  'after_party', 'party_repeat', 'friend_going',
                  'join_request', 'request_approved', 'party_cancelled'));

create or replace function private.notify_party_cancelled()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  host_name text;
begin
  -- Only a live, upcoming party being cancelled. Not drafts, not parties
  -- that are already over, not a second cancel.
  if not (old.status = 'published' and new.status = 'cancelled')
     or coalesce(new.end_time, new.start_time) < now() then
    return new;
  end if;

  select coalesce(display_name, username) into host_name
    from profiles where id = new.host_id;

  insert into notifications (user_id, actor_id, type, event_id, body, link)
  select a.user_id, new.host_id, 'party_cancelled', new.id,
         host_name || ' cancelled ' || new.title || ' ('
           || to_char(new.start_time at time zone coalesce(new.timezone, 'America/Detroit'), 'Dy, Mon FMDD')
           || ')',
         '/discover'
    from event_attendees a
   where a.event_id = new.id
     and a.status in ('going', 'waitlist', 'requested')
     and a.user_id <> new.host_id;

  return new;
end;
$$;

revoke execute on function private.notify_party_cancelled() from public, anon, authenticated;

drop trigger if exists notify_party_cancelled on public.events;
create trigger notify_party_cancelled
  after update of status on public.events
  for each row execute function private.notify_party_cancelled();

-- ---------- indexes ----------
create index if not exists follows_following_idx on public.follows (following_id);
create index if not exists conversation_participants_user_idx on public.conversation_participants (user_id);
create index if not exists community_members_user_idx on public.community_members (user_id);
create index if not exists events_community_idx on public.events (community_id) where community_id is not null;
create index if not exists reviews_event_idx on public.reviews (event_id);
create index if not exists notifications_event_idx on public.notifications (event_id) where event_id is not null;
