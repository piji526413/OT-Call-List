-- Staging implementation of the existing browser contracts.
create function ot_private.admin_request(op text, b jsonb, h text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  cred ot_private.credentials%rowtype;
  e public.employees%rowtype;
  ok jsonb := '{"success":true}';
  denied jsonb := '{"success":false,"error":"Unauthorized"}';
  raw_token text;
  pin text;
  dept text := b->>'department';
  ident bigint;
  hours bigint;
  affected int;
  cleared int;
  page_no int;
begin
  if op='admin-validate' then
    return jsonb_build_object('valid',ot_private.is_admin_session_valid(h));
  end if;
  if op='admin-logout' then
    delete from ot_private.sessions where token_hash=h;
    return ok;
  end if;
  perform pg_advisory_xact_lock(526413,1);
  if op<>'admin-login' and ot_private.is_admin_session_valid(h) is not true then return denied; end if;
  if op in ('admin-login','admin-change-pin','ot-new-job-pick') then
    select * into cred from ot_private.credentials where singleton for update;
    if not found or cred.locked_until>now() then return denied; end if;
    pin:=case when op='admin-change-pin' then b->>'current_pin' else b->>'pin' end;
    if pin is null or pin !~ '^[0-9]{4}$' or extensions.crypt(pin,cred.pin_hash)<>cred.pin_hash then
      update ot_private.credentials set
        locked_until=case when failures>=4 then now()+interval '15 minutes' end,
        failures=case when failures>=4 then 0 else failures+1 end;
      return denied;
    end if;
    update ot_private.credentials set failures=0,locked_until=null;
  end if;
  if op='admin-login' then
    raw_token:=encode(extensions.gen_random_bytes(32),'hex');
    delete from ot_private.sessions where expires_at<=now();
    insert into ot_private.sessions values(encode(sha256(convert_to(raw_token,'UTF8')),'hex'),now()+interval '8 hours');
    return ok||jsonb_build_object('token',raw_token,'expires_in',28800);
  end if;
  if op='ot-adjustment-history' then
    page_no:=coalesce((b->>'page')::int,1);
    if page_no not between 1 and 100000 then raise exception 'Invalid page'; end if;
    return ok||jsonb_build_object('page',page_no,'page_size',20,'records',
      coalesce((select jsonb_agg(x) from (select employee_name,department,adjustment_hours,adjusted_at
        from ot_private.ot_hour_adjustments order by id desc limit 20 offset (page_no-1)*20)x),'[]'::jsonb));
  end if;
  if exists(select from public.ot_sessions where status='in_progress') then
    return '{"success":false,"error":"An OT session is in progress"}';
  end if;
  case op
    when 'admin-change-pin' then
      if coalesce(b->>'new_pin','') !~ '^[0-9]{4}$' or b->>'new_pin' is distinct from b->>'confirm_pin' or b->>'new_pin'=pin then
        raise exception 'Invalid PIN';
      end if;
      update ot_private.credentials set pin_hash=extensions.crypt(b->>'new_pin',extensions.gen_salt('bf',11));
      delete from ot_private.sessions;
    when 'employee-add' then
      insert into public.employees(employee_name,seniority_number,department,prep_booth_qualified)
      values(btrim(b->>'employee_name'),(b->>'seniority_number')::bigint,dept,
        dept='CI' and coalesce((b->>'prep_booth_qualified')::boolean,false)) returning id into ident;
      return ok||jsonb_build_object('employee_id',ident);
    when 'ot-new-job-pick' then
      if dept is null or dept not in ('CI','Painter') then raise exception 'Invalid department';end if;
      update public.employees set ci_ot_hours=case when dept='CI' then 0 else ci_ot_hours end,
        painter_ot_hours=case when dept='Painter' then 0 else painter_ot_hours end where active and department=dept;
      get diagnostics affected=row_count;
      delete from ot_private.ot_hour_adjustments where department=dept;
      get diagnostics cleared=row_count;
      return ok||jsonb_build_object('employees_reset',affected,'adjustments_deleted',cleared,'department',dept);
    else
      select * into strict e from public.employees where id=(b->>'employee_id')::bigint and active for update;
      if op='employee-remove' then
        update public.employees set active=false where id=e.id;
      elsif op='employee-edit' then
        update public.employees set employee_name=btrim(b->>'employee_name'),
          seniority_number=(b->>'seniority_number')::bigint,
          prep_booth_qualified=e.department='CI' and coalesce((b->>'prep_booth_qualified')::boolean,false)
          where id=e.id;
      elsif op='ot-hours-adjust' then
        hours:=(b->>'adjustment_hours')::bigint;
        if coalesce(hours,0)=0 or e.department='CTA' then raise exception 'Invalid adjustment'; end if;
        update public.employees set ci_ot_hours=ci_ot_hours+case when department='CI' then hours else 0 end,
          painter_ot_hours=painter_ot_hours+case when department='Painter' then hours else 0 end where id=e.id;
        insert into ot_private.ot_hour_adjustments(employee_id,employee_name,department,adjustment_hours)
          values(e.id,e.employee_name,e.department,hours);
      else raise exception 'Unknown operation';
      end if;
  end case;
  return ok;
end $$;
revoke all on function ot_private.admin_request(text,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function ot_private.admin_request(text,jsonb,text) to ot_auth_backend;
revoke all on public.ot_history_display from public,anon,authenticated;
grant select on public.ot_history_display to anon,authenticated;
insert into public.employees(employee_name,seniority_number,department,prep_booth_qualified) values
('Synthetic CI A',1,'CI',true),('Synthetic CI B',2,'CI',false),
('Synthetic Painter A',1,'Painter',false),('Synthetic Painter B',2,'Painter',false),
('Synthetic CTA A',1,'CTA',false);
