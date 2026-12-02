-- Property management goes live for testing: reachable by its address, but only
-- for accounts the owner approves, and with every section switched on for them.
-- Nothing here is permanent: the owner can open it up, or restrict sections
-- again, from the dashboard.

-- Every new property account waits for the owner, landlords included.
create or replace function public.create_organization(p_kind text, p_name text, p_phone text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_org uuid;
begin
  if v_user is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from auth.users u where u.id = v_user and u.email_confirmed_at is not null) then raise exception 'Confirm your email address first.'; end if;
  perform pg_advisory_xact_lock(hashtext('fixit.org.' || v_user::text));
  if exists (select 1 from public.organization_members m where m.user_id = v_user and m.role = 'owner') then raise exception 'You already have a property account.'; end if;
  insert into public.organizations (kind, name, phone, status)
  values (p_kind, btrim(p_name), nullif(btrim(p_phone), ''), 'pending')
  returning id into v_org;
  insert into public.organization_members (organization_id, user_id, role) values (v_org, v_user, 'owner');
  return v_org;
end;
$$;

-- Until the owner approves an account, nobody in it can work: no properties, no
-- repairs, no tenants, no team, no costs. Reading stays as it was.
create or replace function public.can_manage_org(p_org uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = p_org and m.user_id = (select auth.uid()) and o.status = 'approved'
      and m.role in ('owner', 'administrator', 'property_manager', 'coordinator'));
$$;

create or replace function public.org_role(p_org uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select m.role from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  where m.organization_id = p_org and m.user_id = (select auth.uid()) and o.status = 'approved';
$$;

-- Testers get every section. The owner can switch any of them back to paid.
update public.property_features set free = true;