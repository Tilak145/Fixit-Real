-- A customer's or pro's name, phone and email are changed by FixIt only after
-- the person reads back a code emailed to them. The owner alone may do it
-- without one, with a written reason, when the person has lost their email.
-- The change-details function does the work; these are its records and locks.

-- A permission that nobody has until the owner switches it on.
create or replace function public.grantable_staff_permissions()
returns text[] language sql immutable set search_path = ''
as $$ select public.default_staff_permissions() || array['change_details']::text[]; $$;

alter table public.app_roles drop constraint if exists app_roles_permissions_check;
alter table public.app_roles add constraint app_roles_permissions_check check (
  permissions is null or permissions <@ array[
    'overview', 'dispatch', 'pro_lookup', 'lead_integrity', 'providers', 'quote_requests',
    'quote_request_contacts', 'provider_availability', 'quotes', 'appointments',
    'provider_documents', 'reviews', 'messages', 'lead_disputes', 'activity', 'change_details'
  ]::text[]);

create or replace function public.set_staff_permissions(p_user_id uuid, p_permissions text[])
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_role text;
  v_clean text[];
begin
  if not (select public.is_owner()) then raise exception 'Only the owner may change staff access.'; end if;
  select r.role into v_role from public.app_roles r where r.user_id = p_user_id;
  if v_role is null then raise exception 'That account does not work in the dashboard.'; end if;
  if v_role = 'admin' then raise exception 'Owners always have every screen; staff access does not apply to them.'; end if;
  if p_permissions is null then
    update public.app_roles set permissions = null where user_id = p_user_id;
    return;
  end if;
  if not (p_permissions <@ public.grantable_staff_permissions()) then
    raise exception 'Those screens can only be opened by the owner.';
  end if;
  select coalesce(array_agg(kept.p order by kept.first_at), '{}') into v_clean
  from (select t.p, min(t.i) as first_at from unnest(p_permissions) with ordinality as t(p, i) group by t.p) kept;
  update public.app_roles set permissions = v_clean where user_id = p_user_id;
end;
$$;

-- ---- Codes and the record of changes ----------------------------------------

create table if not exists public.detail_change_codes (
  id uuid primary key default gen_random_uuid(),
  target_number text not null,
  staff_id uuid not null,
  code_hash text,
  attempts integer not null default 0,
  expires_at timestamptz not null default now() + interval '15 minutes',
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists detail_change_codes_target_idx on public.detail_change_codes (target_number, created_at desc);
alter table public.detail_change_codes enable row level security;
revoke all on public.detail_change_codes from anon, authenticated;

create table if not exists public.detail_changes (
  id uuid primary key default gen_random_uuid(),
  target_number text not null,
  kind text not null check (kind in ('customer', 'pro')),
  changed_by uuid not null,
  changed_by_email text,
  method text not null check (method in ('code', 'owner_override')),
  reason text,
  before jsonb not null,
  after jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.detail_changes enable row level security;
revoke all on public.detail_changes from anon, authenticated;
grant select on public.detail_changes to authenticated;
drop policy if exists "owner reads detail changes" on public.detail_changes;
create policy "owner reads detail changes" on public.detail_changes for select to authenticated using ((select public.is_owner()));

-- ---- For the function only (service role) -----------------------------------

-- A six-digit customer number or a nine-digit business number.
create or replace function public.detail_target(p_number text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_out jsonb;
begin
  if p_number ~ '^[0-9]{6}$' then
    select jsonb_build_object('kind', 'customer', 'user_id', c.user_id, 'provider_id', null,
      'name', coalesce(c.full_name, ''), 'contact_name', null, 'phone', coalesce(c.phone, ''),
      'email', coalesce(u.email, ''), 'login_email', u.email)
    into v_out
    from public.customer_profiles c join auth.users u on u.id = c.user_id
    where c.customer_number = p_number::integer;
  elsif p_number ~ '^[0-9]{9}$' then
    select jsonb_build_object('kind', 'pro', 'user_id', p.auth_user_id, 'provider_id', p.id,
      'name', coalesce(p.business_name, ''), 'contact_name', coalesce(p.contact_name, ''), 'phone', coalesce(p.phone, ''),
      'email', coalesce(u.email, p.email, ''), 'login_email', u.email)
    into v_out
    from public.providers p left join auth.users u on u.id = p.auth_user_id
    where p.pro_number::text = p_number;
  end if;
  return v_out;
end;
$$;

-- Spends one try. Five wrong tries or fifteen minutes end the code, and it
-- works once, only for the member of staff who asked for it.
create or replace function public.use_detail_code(p_id uuid, p_staff uuid, p_number text, p_hash text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_code public.detail_change_codes;
begin
  select * into v_code from public.detail_change_codes
  where id = p_id and staff_id = p_staff and target_number = p_number for update;
  if v_code.id is null or v_code.used_at is not null or v_code.expires_at <= now() or v_code.code_hash is null then return 'expired'; end if;
  if v_code.attempts >= 5 then return 'locked'; end if;
  if v_code.code_hash <> p_hash then
    update public.detail_change_codes set attempts = attempts + 1 where id = p_id;
    return case when v_code.attempts >= 4 then 'locked' else 'wrong' end;
  end if;
  update public.detail_change_codes set used_at = now(), code_hash = null where id = p_id;
  return 'ok';
end;
$$;

-- Writes the new name and phone (and the pro's contact email) in one step.
create or replace function public.apply_detail_change(p_number text, p_name text, p_contact_name text, p_phone text, p_email text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_target jsonb := public.detail_target(p_number);
begin
  if v_target is null then raise exception 'No account with that number.'; end if;
  if v_target ->> 'kind' = 'customer' then
    update public.customer_profiles set full_name = p_name, phone = p_phone where customer_number = p_number::integer;
  else
    update public.providers set business_name = p_name, contact_name = nullif(p_contact_name, ''), phone = p_phone, email = p_email
    where id = (v_target ->> 'provider_id')::uuid;
  end if;
end;
$$;

create or replace function public.email_in_use(p_email text, p_except uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from auth.users u where lower(u.email) = lower(p_email) and u.id <> p_except); $$;

revoke all on function public.detail_target(text), public.use_detail_code(uuid, uuid, text, text),
  public.apply_detail_change(text, text, text, text, text), public.email_in_use(text, uuid) from public, anon, authenticated;
grant execute on function public.detail_target(text), public.use_detail_code(uuid, uuid, text, text),
  public.apply_detail_change(text, text, text, text, text), public.email_in_use(text, uuid) to service_role;

-- ---- Close every other way in -----------------------------------------------

-- The person may still change their own details. Anyone else signed in, the
-- owner included, may not; the change-details function runs with no signed-in
-- user and so passes.
create or replace function public.lock_personal_details()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
  v_old jsonb := to_jsonb(old);
  v_new jsonb := to_jsonb(new);
  v_owner uuid;
  v_column text;
begin
  if v_caller is null then return new; end if;
  if tg_table_name = 'quote_request_contacts' then
    select q.customer_user_id into v_owner from public.quote_requests q where q.id = (v_old ->> 'quote_request_id')::uuid;
  else
    v_owner := coalesce(v_old ->> 'auth_user_id', v_old ->> 'user_id')::uuid;
  end if;
  if v_caller = v_owner then return new; end if;
  foreach v_column in array tg_argv loop
    if coalesce(v_old ->> v_column, '') is distinct from coalesce(v_new ->> v_column, '') then
      raise exception 'Name, phone and email can only be changed under Change details, with the code sent to the person.';
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.lock_personal_details() from public, anon, authenticated;

drop trigger if exists providers_lock_personal_details on public.providers;
create trigger providers_lock_personal_details before update on public.providers
  for each row execute function public.lock_personal_details('business_name', 'contact_name', 'phone', 'email');
drop trigger if exists customer_profiles_lock_personal_details on public.customer_profiles;
create trigger customer_profiles_lock_personal_details before update on public.customer_profiles
  for each row execute function public.lock_personal_details('full_name', 'phone');
drop trigger if exists contacts_lock_personal_details on public.quote_request_contacts;
create trigger contacts_lock_personal_details before update on public.quote_request_contacts
  for each row execute function public.lock_personal_details('customer_email', 'customer_phone');
