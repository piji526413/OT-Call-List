begin;
-- Preserve the installed credential verification, locking and session invalidation.
-- bcrypt accepts at most 72 bytes. PINs use only ASCII digits.
do $migration$
declare body text;
begin
  body := pg_get_functiondef('ot_private.change_admin_pin(text,text,text)'::regprocedure);
  if position('^[0-9]{4}$' in body)=0 then raise exception 'Unexpected PIN validator'; end if;
  execute replace(body,'^[0-9]{4}$','^[0-9]{4,72}$');
end $migration$;

-- Preserve publication RLS. Start stays private. Save explicitly publishes
-- Pending, while Finalize publishes Final. Existing lists keep their status.
alter table public.holiday_ot add column pending boolean not null default false;
create or replace function ot_private.holiday_request(token_hash text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  op text := payload->>'operation';
  cur public.holiday_ot%rowtype;
  picks jsonb := payload->'choices';
begin
  if token_hash is null or ot_private.is_admin_session_valid(token_hash) is not true then
    raise exception 'Unauthorized';
  end if;
  perform pg_advisory_xact_lock(526413,323);
  select * into cur from public.holiday_ot where singleton for update;
  if op='read' then
    if cur.revision is null then return null; end if;
    return to_jsonb(cur);
  end if;
  if (payload->>'revision') is distinct from cur.revision::text then
    raise exception 'List changed. Reload before editing';
  end if;
  if op='start' then
    if (select count(*) from public.holiday_catalog) <> 11
       or not exists(select from public.holiday_catalog where slot::text=payload->>'slot')
       or coalesce(payload->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Invalid holiday or date';
    end if;
    insert into public.holiday_ot(slot,work_date)
      values((payload->>'slot')::smallint,(payload->>'date')::date)
      on conflict(singleton) do update set slot=excluded.slot,work_date=excluded.work_date,
        choices='{}',pending=false,committed=false,updated_at=clock_timestamp(),revision=gen_random_uuid()
      returning * into cur;
  elsif op='edit' and cur.committed and not cur.pending then
    update public.holiday_ot set pending=true,updated_at=clock_timestamp(),
      revision=gen_random_uuid() where singleton returning * into cur;
  elsif op in ('save','commit') and (not cur.committed or cur.pending) then
    if jsonb_typeof(picks) is distinct from 'object' then raise exception 'Invalid holiday selection'; end if;
    if exists(select from jsonb_each_text(picks) p
      where p.value is null or p.value not in ('P','S') or not exists
        (select from public.employees e where e.active and e.id::text=p.key)) then
      raise exception 'Invalid holiday selection';
    end if;
    update public.holiday_ot set choices=picks,committed=true,pending=(op='save'),
      revision=gen_random_uuid(),updated_at=clock_timestamp() where singleton returning * into cur;
  else
    raise exception 'Invalid holiday transition';
  end if;
  return to_jsonb(cur);
exception when datetime_field_overflow or invalid_datetime_format then
  raise exception 'Invalid holiday or date';
end $$;

commit;
