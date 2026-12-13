-- Local Docker test database only.
create role local_api login noinherit;
grant anon to local_api;
insert into employees (id,employee_name,department) values
  (1,'Synthetic CI','CI'),(2,'Synthetic Painter','Painter'),(3,'Synthetic CTA','CTA');
create or replace function ot_private.is_admin_session_valid(text) returns boolean
language sql as $$select $1=encode(sha256(convert_to(repeat('f',64),'UTF8')),'hex')$$;
