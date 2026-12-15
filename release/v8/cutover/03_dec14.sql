-- Optional one-time historical import. Same transaction as 02, before any live OT.
-- Never use this with balances that already include the Dec 14 award.
do $$
declare h dec14%rowtype; sid bigint; d constant date := date '2026-12-14';
begin
 select * into strict h from dec14;
 if h.finished>clock_timestamp() or exists(select from public.ot_sessions)
    or exists(select from public.ot_calls) or exists(select from public.ot_history)
 then raise exception 'Historical session not eligible or already imported'; end if;
 if (select count(*) from dec14_detail)<>(select count(*) from roster)
    or (select count(*) from crosswalk)<>(select count(*) from roster)
    or (select count(*) from public.employees where active)<>(select count(*) from roster)
    or (select count(*) from dec14_detail where action<>'NONE')<>h.offers
    or (select count(*) from dec14_detail join roster using(ref) where department<>'CTA' and action in ('P','S','C'))<>h.awards
    or exists(select from roster r join dec14_detail a using(ref)
       where (a.action<>'NONE' and not ot_private.eligible(h.scope,r.department))
       or a.closing<>r.opening+case when r.department<>'CTA' and a.action in ('P','S','C') then 8 else 0 end)
 then raise exception 'Check dates, scope, opening basis, awards or closing controls'; end if;
 insert into public.ot_sessions(created_at,session_date,started_by,call_scope,status)
 values(h.started,d,'admin',h.scope,'in_progress') returning id into sid;
 insert into public.ot_calls(session_id,employee_id,job_type,response,tour_change,hours_changed)
 select sid,m.employee_id,r.department,a.action,a.tour_change,
        case when r.department='CTA' or a.action='N/C' then 0 else 8 end
 from roster r join crosswalk m using(ref) join dec14_detail a using(ref) where a.action<>'NONE';
 -- The approved completion routine is the sole writer of awards and snapshots.
 perform public.complete_ot_session(sid);
 update public.ot_sessions set completed_at=h.finished where id=sid and status='completed';
 if not found or (select count(*) from public.ot_calls where session_id=sid)<>h.offers
    or (select sum(hours_changed) from public.ot_calls where session_id=sid)<>8::bigint*h.awards
    or (select count(*) from public.ot_history where snapshot_date=d)<>(select count(*) from roster where department<>'CTA')
    or exists(select from roster r join crosswalk m using(ref) join dec14_detail a using(ref)
       left join public.employees e on e.id=m.employee_id
       left join public.ot_history b on b.employee_id=m.employee_id and b.snapshot_date=d
       left join public.ot_calls c on c.employee_id=m.employee_id and c.session_id=sid
       where e.active is not true or e.department is distinct from r.department
       or e.ci_ot_hours is distinct from case when r.department='CI' then a.closing else 0 end
       or e.painter_ot_hours is distinct from case when r.department='Painter' then a.closing else 0 end
       or (r.department='CTA' and b.employee_id is not null)
       or (r.department<>'CTA' and (b.ci_ot_hours,b.painter_ot_hours) is distinct from (e.ci_ot_hours,e.painter_ot_hours))
       or c.response is distinct from nullif(a.action,'NONE')
       or (a.action<>'NONE' and c.tour_change is distinct from a.tour_change))
 then raise exception 'Historical reconciliation failed'; end if;
end $$;
