begin;
-- Each table holds at most one current object. No history or regular OT writes.
create table public.holiday_catalog (
  slot smallint primary key check(slot between 1 and 11),
  name text unique not null check(btrim(name)<>'')
);
create table public.holiday_ot (
  singleton boolean primary key default true check(singleton),
  slot smallint not null references public.holiday_catalog,
  work_date date not null,
  choices jsonb not null default '{}' check(jsonb_typeof(choices)='object'),
  committed boolean not null default false,
  revision uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default clock_timestamp()
);
create table public.ot_assignment (
  singleton boolean primary key default true check(singleton),
  message text not null check(length(message) between 1 and 4000),
  updated_at timestamptz not null,
  expires_at timestamptz not null
);
alter table public.holiday_catalog enable row level security;
alter table public.holiday_ot enable row level security;
alter table public.ot_assignment enable row level security;
revoke all on public.holiday_catalog,public.holiday_ot,public.ot_assignment
  from public,anon,authenticated,ot_auth_backend;
grant select on public.holiday_catalog,public.holiday_ot,public.ot_assignment to anon,authenticated;
create policy names on public.holiday_catalog for select to anon,authenticated using(true);
create policy published on public.holiday_ot for select to anon,authenticated using(committed);
create policy current_message on public.ot_assignment for select to anon,authenticated
  using(expires_at>statement_timestamp());

insert into public.holiday_catalog(slot,name) values
  (1,'New Year''s Day'),
  (2,'Martin Luther King Jr. Day'),
  (3,'Presidents'' Day'),
  (4,'Memorial Day'),
  (5,'Juneteenth'),
  (6,'Independence Day'),
  (7,'Labor Day'),
  (8,'Veterans Day'),
  (9,'Thanksgiving Day'),
  (10,'Black Friday'),
  (11,'Christmas Day');

create function ot_private.holiday_request(token_hash text, payload jsonb)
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
        choices='{}',committed=false,updated_at=clock_timestamp(),revision=gen_random_uuid()
      returning * into cur;
  elsif op='edit' and cur.committed then
    update public.holiday_ot set committed=false,updated_at=clock_timestamp(),
      revision=gen_random_uuid() where singleton returning * into cur;
  elsif op in ('save','commit') and not cur.committed then
    if jsonb_typeof(picks) is distinct from 'object' then raise exception 'Invalid holiday selection'; end if;
    if exists(select from jsonb_each_text(picks) p
      where p.value is null or p.value not in ('P','S') or not exists
        (select from public.employees e where e.active and e.id::text=p.key)) then
      raise exception 'Invalid holiday selection';
    end if;
    update public.holiday_ot set choices=picks,committed=(op='commit'),
      revision=gen_random_uuid(),updated_at=clock_timestamp() where singleton returning * into cur;
  else
    raise exception 'Invalid holiday transition';
  end if;
  return to_jsonb(cur);
exception when datetime_field_overflow or invalid_datetime_format then
  raise exception 'Invalid holiday or date';
end $$;

create function ot_private.assignment_request(token_hash text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  msg text := payload->>'message';
  stamp timestamptz;
  board public.ot_assignment%rowtype;
begin
  if token_hash is null or ot_private.is_admin_session_valid(token_hash) is not true then
    raise exception 'Unauthorized';
  end if;
  perform pg_advisory_xact_lock(526413,324);
  if payload->>'operation'='clear' then
    delete from public.ot_assignment where singleton;
    return null;
  end if;
  if payload->>'operation' is distinct from 'publish'
     or jsonb_typeof(payload->'message') is distinct from 'string'
     or msg !~ '[^[:space:]]' or length(msg)>4000 then
    raise exception 'Invalid assignment';
  end if;
  stamp:=clock_timestamp();
  insert into public.ot_assignment(message,updated_at,expires_at)
    values(msg,stamp,(((stamp at time zone 'America/New_York')::date+1)::timestamp
      at time zone 'America/New_York'))
    on conflict(singleton) do update set message=excluded.message,
      updated_at=excluded.updated_at,expires_at=excluded.expires_at
    returning * into board;
  return to_jsonb(board);
end $$;
revoke all on function ot_private.holiday_request(text,jsonb),ot_private.assignment_request(text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function ot_private.holiday_request(text,jsonb),ot_private.assignment_request(text,jsonb)
  to ot_auth_backend;
commit;
