-- Operator-only template. Run in one fresh private session, outside migrations.
begin;
set local timezone='UTC';
set local lock_timeout='5s';
set local search_path=pg_catalog,pg_temp;
create temporary table expected_test (
  id bigint primary key, was_active boolean not null,
  fingerprint text not null check (fingerprint ~ '^[a-f0-9]{64}$')
) on commit drop;
create temporary table expected_adjustment (
  id bigint primary key, employee_id bigint not null references expected_test,
  fingerprint text not null check (fingerprint ~ '^[a-f0-9]{64}$')
) on commit drop;
create temporary table roster (
  ref text primary key check (ref=btrim(ref) and ref<>''),
  employee_name text not null check (employee_name=btrim(employee_name) and length(employee_name) between 1 and 120 and employee_name !~ '[[:cntrl:]]'),
  department text not null check (department in ('CI','Painter','CTA')),
  seniority bigint not null check (seniority between 1 and 9007199254740991),
  prep boolean not null check (not prep or department='CI'),
  opening bigint not null check (opening between 0 and 9007199254740983),
  check (department<>'CTA' or opening=0), unique(department,seniority)
) on commit drop;
create temporary table controls (
  department text primary key check (department in ('CI','Painter','CTA')),
  staff integer not null, qualified integer not null, opening_total numeric not null
) on commit drop;
create temporary table crosswalk (
  ref text primary key references roster, employee_id bigint unique not null
) on commit drop;
create temporary table dec14 (
  singleton boolean primary key default true check (singleton),
  scope text not null check (scope in ('CI','Painter','Combined')),
  started timestamptz not null check ((started at time zone 'America/New_York')::date=date '2026-12-14'),
  finished timestamptz not null check (finished>=started and isfinite(finished)),
  offers integer not null check (offers>0), awards integer not null check (awards between 0 and offers)
) on commit drop;
-- One control row for EVERY roster member, including those with no offer.
create temporary table dec14_detail (
  ref text primary key references roster,
  action text not null check (action in ('P','S','C','N/C','NONE')),
  tour_change boolean not null check (not tour_change or action<>'NONE'),
  closing bigint not null check (closing between 0 and 9007199254740991)
) on commit drop;
