-- =============================================================
-- SPUDS — only the right people can be in a conversation
--
-- The insert policy on conversation_participants was
--   auth.uid() = user_id OR is_conversation_participant(conversation_id)
-- so, given a conversation's id:
--   * anyone could add THEMSELVES to it, a party chat or someone else's
--     DM. A guest removed from a party (blocked, declined, cancelled)
--     already knows the chat's id and could walk straight back in to read
--     door codes and addresses;
--   * anyone already inside could add anyone else, turning a party chat or
--     a private DM into whatever they liked.
-- Confirmed with tests, 2026-12-21. Ids are random and only shown to
-- participants, so an outsider would have had to learn one first; former
-- guests had.
--
-- Now:
--   * party chats are filled only by the RSVP triggers (a spot = a seat);
--   * a DM takes exactly two people: whoever creates it adds themselves
--     to the empty conversation, then adds the one other person.
-- The app's "Message" button already works exactly this way.
-- =============================================================

create or replace function public.can_add_participant(p_conversation uuid, p_user uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select
    auth.uid() is not null
    and exists (select 1 from conversations c where c.id = p_conversation and c.type = 'dm')
    and case
      -- Starting a DM: joining a conversation nobody is in yet.
      when p_user = auth.uid() then
        not exists (select 1 from conversation_participants p where p.conversation_id = p_conversation)
      -- Bringing in the other person: the caller is its only participant.
      else
        exists (select 1 from conversation_participants p
                 where p.conversation_id = p_conversation and p.user_id = auth.uid())
        and (select count(*) from conversation_participants p
              where p.conversation_id = p_conversation) = 1
    end;
$$;

-- Used inside the policy below, so API roles must be able to run it. It only
-- ever answers "may the caller add this person to this conversation".
revoke execute on function public.can_add_participant(uuid, uuid) from public;
grant execute on function public.can_add_participant(uuid, uuid) to anon, authenticated;

drop policy if exists "users can add themselves or invite to dms" on public.conversation_participants;
create policy "users can add themselves or invite to dms"
  on public.conversation_participants for insert
  with check (public.can_add_participant(conversation_id, user_id));

-- A conversation made by hand is a DM and belongs to no party.
drop policy if exists "authenticated users can create dm conversations" on public.conversations;
create policy "authenticated users can create dm conversations"
  on public.conversations for insert
  with check (type = 'dm' and event_id is null and auth.uid() is not null);

-- A seat in the party chat goes with a spot at the party. It used to be
-- given on "going" and taken away only on "cancelled", so a guest who
-- stepped down to the waitlist kept reading the chat.
create or replace function public.handle_rsvp_chat()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  conv_id uuid;
begin
  select id into conv_id from public.conversations where event_id = new.event_id;
  if conv_id is null then
    return new;
  end if;

  if new.status = 'going' then
    insert into public.conversation_participants (conversation_id, user_id)
    values (conv_id, new.user_id)
    on conflict do nothing;
  else
    delete from public.conversation_participants
    where conversation_id = conv_id
      and user_id = new.user_id
      -- never the host, who can't RSVP to their own party anyway
      and user_id <> (select host_id from public.events where id = new.event_id);
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_rsvp_chat() from public, anon, authenticated;
