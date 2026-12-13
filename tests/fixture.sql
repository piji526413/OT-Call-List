-- Minimal disposable PostgreSQL fixture. No external connections.
create role anon; create role authenticated; create role service_role; create role ot_auth_backend login;
create schema ot_private;
grant usage on schema ot_private to ot_auth_backend;
create function ot_private.is_admin_session_valid(text) returns boolean language sql as $$ select $1='test' $$;
create table employees(id bigint primary key, employee_name text, seniority_number bigint, department text, prep_booth_qualified boolean, active boolean default true, ci_ot_hours bigint default 0,painter_ot_hours bigint default 0);
create table ot_sessions(id bigserial primary key,session_date date,status text,started_by text,completed_at timestamptz);
create unique index one_active_ot_session on ot_sessions((1)) where status='in_progress';
create table ot_calls(id bigserial primary key,session_id bigint references ot_sessions,employee_id bigint references employees,job_type text constraint ot_calls_valid_job_type check(job_type in ('CI','Painter','Combined')),response text,hours_changed bigint,tour_change boolean, unique(session_id,employee_id), constraint ot_calls_valid_hours check ((response in ('P','S','C') and hours_changed=8) or (response='N/C' and hours_changed=0)));
create table ot_history(employee_id bigint,snapshot_date date,ci_ot_hours bigint,painter_ot_hours bigint,unique(employee_id,snapshot_date));
create function ot_private.start_ot_session(text) returns bigint language sql as $$ select 1::bigint $$;
create function public.cancel_ot_session(p_session_id bigint) returns void language plpgsql as $$
BEGIN
    -- Lock the session and verify it is unfinished.
    PERFORM 1
    FROM public.ot_sessions
    WHERE id = p_session_id
      AND status = 'in_progress'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
        'Session not found or already completed';
    END IF;

    -- Delete pending call records.
    DELETE FROM public.ot_calls
    WHERE session_id = p_session_id;

    -- Delete the unfinished session.
    DELETE FROM public.ot_sessions
    WHERE id = p_session_id
      AND status = 'in_progress';
END;
$$;
create function public.prevent_duplicate_daily_ot_call() returns trigger language plpgsql as $$
DECLARE
    v_session_date date;
    v_session_status text;
BEGIN
    SELECT session_date, status
    INTO v_session_date, v_session_status
    FROM public.ot_sessions
    WHERE id = NEW.session_id
    FOR UPDATE;

    IF NOT FOUND OR v_session_date IS NULL THEN
        RAISE EXCEPTION
            'Invalid OT session or missing session date';
    END IF;

    IF v_session_status <> 'in_progress' THEN
        RAISE EXCEPTION
            'OT session is not in progress';
    END IF;

    PERFORM 1
    FROM public.employees
    WHERE id = NEW.employee_id
    FOR UPDATE;

    IF EXISTS (
        SELECT 1
        FROM public.ot_calls c
        JOIN public.ot_sessions s
            ON s.id = c.session_id
        WHERE c.employee_id = NEW.employee_id
          AND s.session_date = v_session_date
          AND s.status IN ('completed', 'in_progress')
          AND c.id IS DISTINCT FROM NEW.id
    ) THEN
        RAISE EXCEPTION
            'Employee has already received an OT offer for this date';
    END IF;

    RETURN NEW;
END;
$$;
create function public.prevent_inactive_ot_call() returns trigger language plpgsql as $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.employees
        WHERE id = NEW.employee_id
          AND active = true
        FOR UPDATE
    ) THEN
        RAISE EXCEPTION
            'Cannot assign OT call: employee is inactive or does not exist';
    END IF;

    RETURN NEW;
END;
$$;
create function ot_private.clear_ot_action(p_token_hash text,p_session_id bigint,p_employee_id bigint) returns void language plpgsql security definer as $$
BEGIN
    IF p_token_hash IS NULL
       OR NOT ot_private.is_admin_session_valid(p_token_hash)
    THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    PERFORM 1
    FROM public.ot_sessions
    WHERE id = p_session_id
      AND status = 'in_progress'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'OT session is not in progress';
    END IF;

    PERFORM 1
    FROM public.employees
    WHERE id = p_employee_id
      AND active = true
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Employee not found or inactive';
    END IF;

    DELETE FROM public.ot_calls
    WHERE session_id = p_session_id
      AND employee_id = p_employee_id;
END;
$$;
create function ot_private.cancel_ot_session(p_token_hash text,p_session_id bigint) returns void language plpgsql security definer as $$
BEGIN
    -- Verify administrator authorization.
    IF p_token_hash IS NULL
       OR NOT ot_private.is_admin_session_valid(p_token_hash)
    THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    -- Validate the session ID.
    IF p_session_id IS NULL OR p_session_id <= 0 THEN
        RAISE EXCEPTION 'Invalid session ID';
    END IF;

    -- Execute the existing cancellation operation.
    PERFORM public.cancel_ot_session(p_session_id);
END;
$$;
create function ot_private.complete_ot_session(p_token_hash text,p_session_id bigint) returns void language plpgsql security definer as $$
BEGIN
    -- Verify administrator authorization.
    IF p_token_hash IS NULL
       OR NOT ot_private.is_admin_session_valid(p_token_hash)
    THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    -- Validate the session ID.
    IF p_session_id IS NULL OR p_session_id <= 0 THEN
        RAISE EXCEPTION 'Invalid session ID';
    END IF;

    -- Complete the existing OT session.
    PERFORM public.complete_ot_session(p_session_id);
END;
$$;
CREATE TRIGGER trg_prevent_inactive_ot_call BEFORE INSERT OR UPDATE OF employee_id ON public.ot_calls FOR EACH ROW EXECUTE FUNCTION prevent_inactive_ot_call();
CREATE TRIGGER trg_daily_ot_offer_guard BEFORE INSERT OR UPDATE ON public.ot_calls FOR EACH ROW EXECUTE FUNCTION prevent_duplicate_daily_ot_call();

-- Match production SELECT filters for the two browser roles.
grant select on employees,ot_sessions,ot_calls,ot_history to anon,authenticated;
alter table employees enable row level security;
alter table ot_sessions enable row level security;
alter table ot_calls enable row level security;
alter table ot_history enable row level security;
create policy roster on employees for select to anon,authenticated using(active);
create policy completed on ot_sessions for select to anon,authenticated using(status='completed');
create policy published on ot_calls for select to anon,authenticated using(
  exists(select from ot_sessions where id=ot_calls.session_id and status='completed'));
create policy active_history on ot_history for select to anon,authenticated using(
  exists(select from employees where id=ot_history.employee_id and active));
