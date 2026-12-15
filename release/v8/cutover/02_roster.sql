-- Run after private manifests and approved opening balances have been loaded.
lock table public.employees,public.ot_sessions,public.ot_calls,public.ot_history,
  ot_private.ot_hour_adjustments in share row exclusive mode;
do $$
declare r record; new_id bigint; n integer;
begin
 if exists (select from public.ot_sessions) or exists (select from public.ot_calls)
    or exists (select from public.ot_history) or exists(select from crosswalk)
 then raise exception 'Not an empty first-launch OT ledger'; end if;
 if (select count(*) from expected_test)<>13 or (select count(*) from expected_test where was_active)<>7
    or (select count(*) from expected_adjustment)<>4
    or (select count(distinct employee_id) from expected_adjustment)<>1
    or exists(select from public.employees e full join expected_test t on t.id=e.id
       where e.id is null or t.id is null or e.active is distinct from t.was_active
       or encode(sha256(convert_to(to_jsonb(e)::text,'UTF8')),'hex')<>t.fingerprint)
    or exists(select from ot_private.ot_hour_adjustments a full join expected_adjustment t on t.id=a.id
       where a.id is null or t.id is null or t.employee_id<>a.employee_id
       or encode(sha256(convert_to(to_jsonb(a)::text,'UTF8')),'hex')<>t.fingerprint)
 then raise exception 'Protected test inventory differs from approved manifest'; end if;
 if (select count(*) from controls)<>3 or not exists(select from roster)
    or exists(select from controls c where (c.staff,c.qualified,c.opening_total) is distinct from
      (select row(count(*)::integer,(count(*) filter(where prep))::integer,coalesce(sum(opening),0)) from roster r1 where r1.department=c.department))
 then raise exception 'Roster control mismatch'; end if;
 update public.employees e set active=false from expected_test t
 where e.id=t.id and e.active and t.was_active;
 get diagnostics n=row_count;
 if n<>7 or exists(select from public.employees where active) then raise exception 'Exclusion mismatch'; end if;
 for r in select * from roster order by ref loop
   insert into public.employees(employee_name,department,seniority_number,prep_booth_qualified,active,ci_ot_hours,painter_ot_hours)
   values (r.employee_name,r.department,r.seniority,r.prep,true,
     case when r.department='CI' then r.opening else 0 end,
     case when r.department='Painter' then r.opening else 0 end)
   returning id into new_id;
   if new_id not between 1 and 9007199254740991 then raise exception 'Invalid generated ID'; end if;
   insert into crosswalk values(r.ref,new_id);
 end loop;
 if (select count(*) from public.employees where active)<>(select count(*) from roster)
    or exists(select from roster x join crosswalk m using(ref) join public.employees e on e.id=m.employee_id
       where (e.employee_name,e.department,e.seniority_number,e.prep_booth_qualified,e.active,e.ci_ot_hours,e.painter_ot_hours)
       is distinct from (x.employee_name,x.department,x.seniority,x.prep,true,
       case when x.department='CI' then x.opening else 0 end,case when x.department='Painter' then x.opening else 0 end))
 then raise exception 'Opening roster mismatch'; end if;
end $$;
