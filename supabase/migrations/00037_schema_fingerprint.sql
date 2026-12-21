-- =============================================================
-- SPUDS — a description of the schema, for the drift check
--
-- Twice in December a migration everyone thought was applied to production
-- wasn't. scripts/check-drift.mjs now compares production with a database
-- built from the repo's migrations; this function is the "what does this
-- database look like" half, run on both sides.
--
-- It returns one row per thing that matters: tables' columns, constraints,
-- indexes, row-level security, policies, grants, functions (body hash,
-- rights and who may call them), triggers, views, scheduled jobs, storage
-- buckets and what realtime publishes. No data, only structure.
--
-- Function bodies are compared with comments and spacing removed: four
-- functions on production were applied by hand without their comments, and
-- that is not a difference worth an alarm.
--
-- Callable by nobody through the API. A read-only role for the scheduled
-- check gets execute on this one function and nothing else (HANDOFF.md).
-- =============================================================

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
      from pg_policies p where p.schemaname in ('public', 'storage')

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

-- ---------- a role that can do this and nothing else ----------
-- For the scheduled drift check. Created without a login: it can't be used
-- until someone gives it a password (HANDOFF.md, "Drift check"). It has no
-- access to any table; its only right is to call the function above.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'drift_check') then
    create role drift_check nologin noinherit;
  end if;
end;
$$;

grant usage on schema private to drift_check;
grant execute on function private.schema_fingerprint() to drift_check;
