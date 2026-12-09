-- Every person who works in the dashboard gets a nine-digit staff number, and
-- every change they make is recorded with it automatically, so there is a
-- trustworthy trail of who did what and when. Nobody types the number: it comes
-- from the account they are signed in with.

alter table public.app_roles add column if not exists staff_number bigint;

-- Numbers of people who have left are kept so a number is never handed out twice.
create table if not exists public.retired_staff_numbers (
  staff_number bigint primary key,
  user_id uuid not null,
  retired_at timestamptz not null default now()
);
alter table public.retired_staff_numbers enable row level security;
revoke all on public.retired_staff_numbers from anon, authenticated;

-- Spread rather than counted up, so a number does not reveal how many staff there are.
create or replace function public.new_staff_number(p_user uuid)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  candidate bigint := 500000000 + ((abs(hashtext(p_user::text))::bigint * 7919) % 100000000);
  attempts int := 0;
begin
  loop
    exit when not exists (select 1 from public.app_roles r where r.staff_number = candidate)
      and not exists (select 1 from public.retired_staff_numbers t where t.staff_number = candidate);
    candidate := case when candidate >= 599999999 then 500000000 else candidate + 1 end;
    attempts := attempts + 1;
    if attempts > 1000000 then raise exception 'No staff numbers are available.'; end if;
  end loop;
  return candidate;
end;
$$;
revoke all on function public.new_staff_number(uuid) from public, anon, authenticated;

do $$
declare r record;
begin
  for r in select user_id from public.app_roles where staff_number is null order by created_at loop
    update public.app_roles set staff_number = public.new_staff_number(r.user_id) where user_id = r.user_id;
  end loop;
end $$;

alter table public.app_roles alter column staff_number set not null;
create unique index if not exists app_roles_staff_number_key on public.app_roles (staff_number);

-- A number is given when someone joins, never changes, and is retired when they leave.
create or replace function public.app_roles_staff_number()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.staff_number := public.new_staff_number(new.user_id);
    return new;
  elsif tg_op = 'UPDATE' then
    new.staff_number := old.staff_number;
    return new;
  end if;
  insert into public.retired_staff_numbers (staff_number, user_id) values (old.staff_number, old.user_id) on conflict do nothing;
  return old;
end;
$$;
revoke all on function public.app_roles_staff_number() from public, anon, authenticated;
drop trigger if exists app_roles_staff_number on public.app_roles;
create trigger app_roles_staff_number before insert or update or delete on public.app_roles
  for each row execute function public.app_roles_staff_number();

-- ---- The record of changes ----------------------------------------------------

alter table public.activity_log add column if not exists actor_number bigint;

create or replace function public.log_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  summary jsonb;
  record_id text;
begin
  if tg_op = 'DELETE' then
    summary := to_jsonb(old);
  else
    summary := to_jsonb(new);
  end if;
  record_id := coalesce(summary ->> 'id', summary ->> 'slug', '');
  summary := jsonb_strip_nulls(summary);
  summary := summary - 'id' - 'created_at' - 'updated_at';

  insert into public.activity_log (table_name, action, row_id, actor_id, actor_email, actor_number, detail)
  values (
    tg_table_name,
    lower(tg_op),
    nullif(record_id, ''),
    (select auth.uid()),
    (select u.email::text from auth.users u where u.id = (select auth.uid())),
    (select r.staff_number from public.app_roles r where r.user_id = (select auth.uid())),
    summary
  );
  return coalesce(new, old);
end;
$$;

-- For tables everyone writes to, only a staff member's own changes are recorded.
-- Secrets are never copied into the record.
create or replace function public.log_staff_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_number bigint;
  summary jsonb;
  record_id text;
begin
  select r.staff_number into v_number from public.app_roles r where r.user_id = (select auth.uid());
  if v_number is null then return coalesce(new, old); end if;
  summary := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  record_id := coalesce(summary ->> 'id', summary ->> 'user_id', summary ->> 'organization_id', summary ->> 'key', '');
  summary := jsonb_strip_nulls(summary) - 'id' - 'created_at' - 'updated_at' - 'api_key' - 'token' - 'token_hash' - 'code' - 'secret';
  insert into public.activity_log (table_name, action, row_id, actor_id, actor_email, actor_number, detail)
  values (
    tg_table_name,
    lower(tg_op),
    nullif(record_id, ''),
    (select auth.uid()),
    (select u.email::text from auth.users u where u.id = (select auth.uid())),
    v_number,
    summary
  );
  return coalesce(new, old);
end;
$$;
revoke all on function public.log_staff_change() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['app_roles', 'organizations', 'no_show_reports', 'lead_disputes', 'lead_flags', 'lead_sends',
    'mail_settings', 'pro_trial_reminders', 'property_features'] loop
    execute format('drop trigger if exists log_staff_change on public.%I', t);
    execute format('create trigger log_staff_change after insert or update or delete on public.%I
      for each row execute function public.log_staff_change()', t);
  end loop;
end $$;

-- ---- The team list shows each number ------------------------------------------

drop function if exists public.admin_team_roles();
create function public.admin_team_roles()
returns table (user_id uuid, role text, created_at timestamptz, staff_number bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.is_owner()) then
    raise exception 'Only the owner may see the dashboard team.';
  end if;
  return query select r.user_id, r.role, r.created_at, r.staff_number from public.app_roles r order by r.created_at asc;
end;
$$;
revoke all on function public.admin_team_roles() from public, anon;
grant execute on function public.admin_team_roles() to authenticated, service_role;
