-- =============================================================
-- SPUDS — live updates by Broadcast instead of Postgres Changes
--
-- What was wrong. The notification bell and the party chat listened with
-- Realtime "postgres_changes". That makes Realtime poll the database's
-- write-ahead log twice a second (realtime.list_changes) for as long as
-- anyone has the app open, reading about 11 MB of buffers per poll, and
-- checking every inserted notification or message against every open
-- subscription (about 37 µs per change per subscription, on one serial
-- worker). On production it was 75.6% of all database time over 122 days,
-- to deliver 20 notifications and 3 messages. At 1,000 people online a
-- 50-guest cancellation would have stalled every bell and chat for ~4 s.
--
-- Now. Two small triggers call realtime.send(), which writes one row to
-- realtime.messages; Realtime streams that table over logical replication
-- (no polling) and fans the message out in memory. The cost is one row per
-- change, whatever the number of people online.
--
--   notifications -> topic  user:<recipient id>      event 'notification'  {id, type}
--   messages      -> topic  conversation:<chat id>   event 'message'       {id, conversation_id}
--
-- The payloads carry ids only. The chat client fetches the message row
-- through public.messages, so chat text never sits in realtime.messages
-- and the existing row-level security on messages stays the one rule that
-- guards it. The bell only counts.
--
-- Who may listen. Channels are private, so Realtime checks a select policy
-- on realtime.messages when someone joins a topic: a person may join their
-- own user:<their id> topic, and conversation:<id> only if they are a
-- participant (the same public.is_conversation_participant() that guards
-- public.messages). Nobody may send: no insert policy.
--
-- realtime.messages already has row-level security (Supabase owns that
-- table; "alter table ... enable row level security" is refused and would
-- abort the migration, so it isn't here). Both tables stay in the
-- supabase_realtime publication for now: with no postgres_changes
-- subscriber the poller never runs, and older clients keep working.
--
-- Order against the code: apply this BEFORE the app that subscribes to
-- broadcast ships. It is harmless to the current app.
--
-- The drift check (private.schema_fingerprint, 00037) now also lists
-- policies in the realtime schema, so production's copy of this policy is
-- checked like every other one.
-- =============================================================

-- ---------- notifications: tell the recipient's bell ----------
create or replace function private.broadcast_notification()
returns trigger
language plpgsql
security definer set search_path = public, realtime
as $$
begin
  perform realtime.send(
    jsonb_build_object('id', new.id, 'type', new.type),
    'notification',
    'user:' || new.user_id::text,
    true
  );
  return new;
end;
$$;
revoke execute on function private.broadcast_notification() from public, anon, authenticated;

drop trigger if exists broadcast_notification on public.notifications;
create trigger broadcast_notification
  after insert on public.notifications
  for each row execute function private.broadcast_notification();

-- ---------- messages: tell the chat's participants ----------
create or replace function private.broadcast_message()
returns trigger
language plpgsql
security definer set search_path = public, realtime
as $$
begin
  perform realtime.send(
    jsonb_build_object('id', new.id, 'conversation_id', new.conversation_id),
    'message',
    'conversation:' || new.conversation_id::text,
    true
  );
  return new;
end;
$$;
revoke execute on function private.broadcast_message() from public, anon, authenticated;

drop trigger if exists broadcast_message on public.messages;
create trigger broadcast_message
  after insert on public.messages
  for each row execute function private.broadcast_message();

-- ---------- who may join which topic ----------
-- Realtime evaluates this as the joining person (role authenticated, their
-- JWT claims) with realtime.topic() set to the topic they asked for. CASE
-- keeps the uuid cast behind the shape check, so a made-up topic is simply
-- refused rather than raising.
drop policy if exists "members receive their own broadcasts" on realtime.messages;
create policy "members receive their own broadcasts"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and case
      when realtime.topic() = 'user:' || (select auth.uid())::text then true
      when realtime.topic() ~ '^conversation:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then public.is_conversation_participant(substring(realtime.topic() from 14)::uuid)
      else false
    end
  );

-- ---------- drift check: include realtime policies ----------
create or replace function private.schema_fingerprint()
returns jsonb
language sql
stable
security definer set search_path = pg_catalog, public
as $$
  with api_roles(r) as (values ('anon'), ('authenticated')),
  items(k, n, v) as (
    -- columns
    select 'column', c.table_schema || '.' || c.table_name || '.' || c.column_name,
           c.data_type || coalesce('(' || c.character_maximum_length || ')', '')
             || case when c.is_nullable = 'NO' then ' not null' else '' end
             || coalesce(' default ' || c.column_default, '')
      from information_schema.columns c
     where c.table_schema in ('public', 'private')

    union all
    -- constraints (checks, keys, references), and whether they are enforced on old rows
    select 'constraint', ns.nspname || '.' || cl.relname || '.' || co.conname,
           pg_get_constraintdef(co.oid) || case when co.convalidated then '' else ' [not validated]' end
      from pg_constraint co
      join pg_class cl on cl.oid = co.conrelid
      join pg_namespace ns on ns.oid = cl.relnamespace
     where ns.nspname in ('public', 'private')

    union all
    select 'index', i.schemaname || '.' || i.indexname, i.indexdef
      from pg_indexes i where i.schemaname in ('public', 'private')

    union all
    -- row-level security switched on?
    select 'row security', ns.nspname || '.' || cl.relname,
           case when cl.relrowsecurity then 'on' else 'OFF' end
             || case when cl.relforcerowsecurity then ' (forced)' else '' end
      from pg_class cl join pg_namespace ns on ns.oid = cl.relnamespace
     where cl.relkind = 'r' and ns.nspname in ('public', 'private')

    union all
    select 'policy', p.schemaname || '.' || p.tablename || '."' || p.policyname || '"',
           p.cmd || ' to ' || array_to_string(p.roles, ',')
             || ' using ' || coalesce(p.qual, '-')
             || ' check ' || coalesce(p.with_check, '-')
      from pg_policies p where p.schemaname in ('public', 'storage', 'realtime')

    union all
    -- what the API roles may do to each table or view
    select 'grant', ns.nspname || '.' || cl.relname || ' to ' || ar.r,
           coalesce((select string_agg(priv, ',' order by priv)
                       from unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) priv
                      where has_table_privilege(ar.r, cl.oid, priv)), 'nothing')
      from pg_class cl
      join pg_namespace ns on ns.oid = cl.relnamespace
      cross join api_roles ar
     where cl.relkind in ('r', 'v') and ns.nspname in ('public', 'private')

    union all
    -- functions: what they do (hash), with whose rights, and who may call them
    select 'function', ns.nspname || '.' || pr.proname || '(' || pg_get_function_identity_arguments(pr.oid) || ')',
           'body ' || left(md5(regexp_replace(regexp_replace(pr.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g')), 12)
             || ' returns ' || pg_get_function_result(pr.oid)
             || case when pr.prosecdef then ' [runs as owner]' else '' end
             || coalesce(' [' || array_to_string(pr.proconfig, ',') || ']', '')
             || ' callable by: '
             || coalesce((select string_agg(ar.r, ',' order by ar.r) from api_roles ar
                           where has_function_privilege(ar.r, pr.oid, 'execute')), 'nobody')
      from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
     where ns.nspname in ('public', 'private')

    union all
    -- triggers on our tables, and ours on auth.users (signup)
    select 'trigger', ns.nspname || '.' || cl.relname || '.' || tg.tgname,
           regexp_replace(pg_get_triggerdef(tg.oid), '^CREATE TRIGGER \S+ ', '')
             || case when tg.tgenabled = 'O' then '' else ' [DISABLED]' end
      from pg_trigger tg
      join pg_class cl on cl.oid = tg.tgrelid
      join pg_namespace ns on ns.oid = cl.relnamespace
     where not tg.tgisinternal and ns.nspname in ('public', 'private', 'auth')

    union all
    select 'view', vw.schemaname || '.' || vw.viewname,
           'definition ' || left(md5(regexp_replace(vw.definition, '\s+', '', 'g')), 12)
      from pg_views vw where vw.schemaname in ('public', 'private')

    union all
    select 'scheduled job', j.jobname,
           j.schedule || ' : ' || j.command || case when j.active then '' else ' [PAUSED]' end
      from cron.job j

    union all
    select 'storage bucket', b.id,
           case when b.public then 'public' else 'private' end
             || ', max ' || coalesce(b.file_size_limit::text, 'unlimited') || ' bytes, types '
             || coalesce(array_to_string(b.allowed_mime_types, ','), 'any')
      from storage.buckets b

    union all
    select 'realtime', pt.schemaname || '.' || pt.tablename, 'published'
      from pg_publication_tables pt where pt.pubname = 'supabase_realtime'

    union all
    select 'extension', e.extname, 'installed'
      from pg_extension e where e.extname in ('pg_cron', 'pg_net')
  )
  select coalesce(jsonb_agg(jsonb_build_object('kind', k, 'name', n, 'is', v) order by k, n), '[]'::jsonb)
    from items;
$$;

revoke execute on function private.schema_fingerprint() from public, anon, authenticated;
