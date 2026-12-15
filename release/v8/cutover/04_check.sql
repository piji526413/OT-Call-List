-- Active flags are the only permissible changes to the test inventory.
do $$
begin
 if exists(select from expected_test t left join public.employees e on t.id=e.id
    where e.active is not false or
    encode(sha256(convert_to((to_jsonb(e)||jsonb_build_object('active',t.was_active))::text,'UTF8')),'hex')<>t.fingerprint)
    or exists(select from expected_adjustment t full join ot_private.ot_hour_adjustments a on t.id=a.id
    where a.id is null or t.id is null or encode(sha256(convert_to(to_jsonb(a)::text,'UTF8')),'hex')<>t.fingerprint)
 then raise exception 'Protected history changed'; end if;
end $$;
select department,count(*) staff,sum(ci_ot_hours) ci,sum(painter_ot_hours) painter
from public.employees where active group by department order by department;
-- No implicit commit. Review privately or roll back.
