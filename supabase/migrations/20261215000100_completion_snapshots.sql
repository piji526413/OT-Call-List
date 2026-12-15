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
  end loop;
  -- Record both ranked departments after selected increments, including unchanged
  -- balances. No employee or offer writes for those without a selection.
  -- A conflicting historical row must abort the transaction, never be overwritten.
  insert into public.ot_history(employee_id,snapshot_date,ci_ot_hours,painter_ot_hours)
    select id,s.session_date,ci_ot_hours,painter_ot_hours
    from public.employees where active and department in ('CI','Painter');
  update public.ot_sessions set status='completed',completed_at=clock_timestamp() where id=s.id;
end $$;
