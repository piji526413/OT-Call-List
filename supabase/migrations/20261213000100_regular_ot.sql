-- Regular calls only. New Job Pick and manual adjustments use other tables.
begin;
set local lock_timeout = '5s';
lock table public.ot_sessions in access exclusive mode;
do $$
begin
  if exists (select from public.ot_sessions where status = 'in_progress') then
    raise exception 'Finish or cancel the active call before upgrading';
  end if;
end $$;

alter table public.ot_sessions alter column session_date set not null,
  add column call_scope text check (call_scope in ('CI','Painter','Combined'));
-- Historical completed sessions have no recorded scope.
alter table public.ot_sessions add constraint active_scope_required
  check (status <> 'in_progress' or call_scope is not null);
create unique index regular_ot_completed_day on public.ot_sessions(session_date)
  where status = 'completed';

drop function ot_private.start_ot_session(text);
create function ot_private.start_ot_session(p_token_hash text, p_scope text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  d date;
  sid bigint;
begin
  if p_token_hash is null or ot_private.is_admin_session_valid(p_token_hash) is not true then
    raise exception 'Unauthorized';
  end if;
  if p_scope is null or p_scope not in ('CI','Painter','Combined') then
    raise exception 'Invalid scope';
  end if;
  perform pg_advisory_xact_lock(526413,1);
  d := (clock_timestamp() at time zone 'America/New_York')::date;
  if exists (select from public.ot_sessions where status='in_progress') then
    raise exception 'Call already active';
  end if;
  if exists (select from public.ot_sessions where status='completed' and session_date=d) then
    raise exception 'Call already completed today';
  end if;
  insert into public.ot_sessions(status,session_date,started_by,call_scope)
    values ('in_progress',d,'admin',p_scope) returning id into sid;
  return sid;
end $$;

create function ot_private.ot_call_status(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d date := (clock_timestamp() at time zone 'America/New_York')::date;
begin
  if p_token_hash is null or ot_private.is_admin_session_valid(p_token_hash) is not true then
    raise exception 'Unauthorized';
  end if;
  return jsonb_build_object('today',d,
    'completed',exists(select from public.ot_sessions where session_date=d and status='completed'),
    'active',(select jsonb_build_object('id',s.id,'date',s.session_date,'scope',s.call_scope,
      'actions',coalesce((select jsonb_agg(jsonb_build_object('employee_id',c.employee_id,
        'response',c.response,'tour_change',c.tour_change)) from public.ot_calls c
        where c.session_id=s.id),'[]'::jsonb))
      from public.ot_sessions s where s.status='in_progress'));
end $$;

revoke all on function ot_private.start_ot_session(text,text), ot_private.ot_call_status(text)
  from public, anon, authenticated, service_role;
grant execute on function ot_private.start_ot_session(text,text), ot_private.ot_call_status(text)
  to ot_auth_backend;

-- Retain legacy Combined rows. New actions identify the actual employee group.
alter table public.ot_calls
  drop constraint ot_calls_valid_job_type,
  drop constraint ot_calls_valid_hours,
  add constraint ot_calls_valid_job_type check (job_type in ('CI','Painter','Combined','CTA')),
  add constraint ot_calls_valid_hours check (hours_changed =
    case when response='N/C' or job_type='CTA' then 0 else 8 end);

create function ot_private.eligible(scope text, dept text)
returns boolean language sql immutable set search_path='' as $$
  select coalesce(scope in ('CI','Painter','Combined') and (dept='CTA' or (dept in ('CI','Painter') and (scope='Combined' or scope=dept))),false)
$$;
revoke all on function ot_private.eligible(text,text) from public,anon,authenticated;

create or replace function ot_private.submit_ot_action(p_token_hash text,p_session_id bigint,
  p_employee_id bigint,p_response text,p_tour_change boolean)
returns void language plpgsql security definer set search_path='' as $$
declare
  scope text;
  dept text;
  hours bigint;

begin
  if p_token_hash is null or ot_private.is_admin_session_valid(p_token_hash) is not true then
    raise exception 'Unauthorized';
  end if;
  if p_response is null or p_response not in ('P','S','C','N/C') or p_tour_change is null then
    raise exception 'Invalid selection';
  end if;
  select call_scope into scope from public.ot_sessions
    where id=p_session_id and status='in_progress' for update;
  if not found then raise exception 'Call is not active'; end if;
  select department into dept from public.employees where id=p_employee_id and active for update;
  if not found then raise exception 'Employee not found or inactive'; end if;
  if not ot_private.eligible(scope,dept) then raise exception 'Employee outside call scope'; end if;
  hours := case when p_response='N/C' or dept='CTA' then 0 else 8 end;

  -- Update before insert because the existing BEFORE INSERT daily guard rejects duplicates.
  update public.ot_calls set job_type=dept,response=p_response,tour_change=p_tour_change,hours_changed=hours
    where session_id=p_session_id and employee_id=p_employee_id;
  if not found then
    insert into public.ot_calls(session_id,employee_id,job_type,response,tour_change,hours_changed)
    values(p_session_id,p_employee_id,dept,p_response,p_tour_change,hours);
  end if;
end $$;
revoke all on function ot_private.submit_ot_action(text,bigint,bigint,text,boolean) from public,anon,authenticated,service_role;
grant execute on function ot_private.submit_ot_action(text,bigint,bigint,text,boolean) to ot_auth_backend;

create or replace function public.complete_ot_session(p_session_id bigint)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  s public.ot_sessions%rowtype;
  item record;
begin
  select * into s from public.ot_sessions where id=p_session_id and status='in_progress' for update;
  if not found then raise exception 'Call is not active'; end if;
  if not exists(select from public.ot_calls where session_id=s.id) then
    raise exception 'Select at least one action';
  end if;
  for item in
    select e.id,e.active,e.department,c.hours_changed,c.job_type
    from public.ot_calls c join public.employees e on e.id=c.employee_id
    where c.session_id=s.id order by e.id for update of e
  loop
    if item.active is not true or not ot_private.eligible(s.call_scope,item.department)
       or item.job_type <> item.department then
      raise exception 'Employee no longer eligible';
    end if;
    if item.department='CTA' then continue; end if;
    if item.hours_changed > 0 then
      update public.employees set
        ci_ot_hours=ci_ot_hours + case when department='CI' then item.hours_changed else 0 end,
        painter_ot_hours=painter_ot_hours + case when department='Painter' then item.hours_changed else 0 end
      where id=item.id;
    end if;
    insert into public.ot_history(employee_id,snapshot_date,ci_ot_hours,painter_ot_hours)
      select id,s.session_date,ci_ot_hours,painter_ot_hours from public.employees where id=item.id
      on conflict(employee_id,snapshot_date) do update set
        ci_ot_hours=excluded.ci_ot_hours,painter_ot_hours=excluded.painter_ot_hours;
  end loop;
  update public.ot_sessions set status='completed',completed_at=clock_timestamp() where id=s.id;
end $$;

create or replace view public.ot_history_display with (security_invoker=true) as
select e.id employee_id,e.employee_name,e.seniority_number,e.department,e.prep_booth_qualified,
  h.snapshot_date,
  case when e.department='CI' then h.ci_ot_hours else h.painter_ot_hours end accumulated_ot_hours,
  case when c.response in ('P','S','C') then c.response end as action
from public.ot_history h join public.employees e on e.id=h.employee_id
left join public.ot_sessions s on s.status='completed' and s.session_date=h.snapshot_date
left join public.ot_calls c on c.employee_id=e.id and c.session_id=s.id
where e.active and e.department in ('CI','Painter');
commit;
