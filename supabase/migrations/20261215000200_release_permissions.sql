-- After the four approved Version 8 migrations. No application row changes.
begin;
set local lock_timeout = '5s';
alter view public.ot_history_display set (security_invoker=true);
revoke all privileges on table public.ot_history_display from public, anon, authenticated;
grant select on table public.ot_history_display to anon, authenticated;

-- Expose exactly one fixed aggregate to the existing restricted Edge role.
-- Never grant that role general access to the session table.
create function ot_private.public_call_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  with local_day as (
    select (statement_timestamp() at time zone 'America/New_York')::date as d
  )
  select jsonb_build_object(
    'today', d,
    'completed', exists(select from public.ot_sessions where status='completed' and session_date=d),
    'inProgress', exists(select from public.ot_sessions where status='in_progress')
  ) from local_day
$$;
revoke all on function ot_private.public_call_status() from public, anon, authenticated, service_role;
grant execute on function ot_private.public_call_status() to ot_auth_backend;

do $$
declare r text;
begin
  foreach r in array array['anon','authenticated'] loop
    if not has_table_privilege(r,'public.ot_history_display','SELECT')
       or has_table_privilege(r,'public.ot_history_display','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       or has_any_column_privilege(r,'public.ot_history_display','INSERT,UPDATE,REFERENCES')
       or has_function_privilege(r,'ot_private.public_call_status()','EXECUTE')
    then raise exception 'Unexpected effective release privileges for %',r;
    end if;
  end loop;
end $$;
commit;
