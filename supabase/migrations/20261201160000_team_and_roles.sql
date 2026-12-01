-- Phase 3, part A, first step: teammates join a property account with a code and
-- get a role. Spending limits and per-property access come in the next steps.

alter table public.property_features drop constraint if exists property_features_feature_check;
alter table public.property_features add constraint property_features_feature_check
  check (feature in ('tenants', 'calendar', 'pros', 'money', 'team'));
insert into public.property_features (feature, free) values ('team', false) on conflict (feature) do nothing;

create or replace function public.org_role(p_org uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select m.role from public.organization_members m where m.organization_id = p_org and m.user_id = (select auth.uid());
$$;
revoke all on function public.org_role(uuid) from public, anon;
grant execute on function public.org_role(uuid) to authenticated;

-- ---- Money follows the role ------------------------------------------------

create or replace function public.can_see_money(p_org uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(public.org_role(p_org) in ('owner', 'administrator', 'accounting', 'property_manager', 'read_only'), false); $$;
create or replace function public.can_manage_money(p_org uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(public.org_role(p_org) in ('owner', 'administrator', 'accounting'), false); $$;
revoke all on function public.can_see_money(uuid), public.can_manage_money(uuid) from public, anon;
grant execute on function public.can_see_money(uuid), public.can_manage_money(uuid) to authenticated;

drop policy if exists "money: managers" on public.expense_records;
drop policy if exists "money: see" on public.expense_records;
create policy "money: see" on public.expense_records for select to authenticated using (public.can_see_money(organization_id));
drop policy if exists "money: add" on public.expense_records;
create policy "money: add" on public.expense_records for insert to authenticated with check (public.can_manage_money(organization_id));
drop policy if exists "money: change" on public.expense_records;
create policy "money: change" on public.expense_records for update to authenticated
  using (public.can_manage_money(organization_id)) with check (public.can_manage_money(organization_id));
drop policy if exists "money: remove" on public.expense_records;
create policy "money: remove" on public.expense_records for delete to authenticated using (public.can_manage_money(organization_id));

-- Accounting people can attach and remove bills, and nothing else in storage.
drop policy if exists "property files: money upload" on storage.objects;
create policy "property files: money upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'property-files' and split_part(name, '/', 2) = 'money' and public.can_manage_money(public.property_file_org(name)));
drop policy if exists "property files: money delete" on storage.objects;
create policy "property files: money delete" on storage.objects for delete to authenticated
  using (bucket_id = 'property-files' and split_part(name, '/', 2) = 'money' and public.can_manage_money(public.property_file_org(name)));

-- ---- Teammates can follow the account's jobs ---------------------------------

create or replace function public.is_member_of_job(p_job uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.quote_requests j
    join public.organization_members m on m.organization_id = j.organization_id
    where j.id = p_job and m.user_id = (select auth.uid()));
$$;
revoke all on function public.is_member_of_job(uuid) from public, anon;
grant execute on function public.is_member_of_job(uuid) to authenticated;

drop policy if exists "property team reads job" on public.quote_requests;
create policy "property team reads job" on public.quote_requests for select to authenticated
  using (organization_id is not null and public.is_org_member(organization_id));
drop policy if exists "property team reads prices" on public.quotes;
create policy "property team reads prices" on public.quotes for select to authenticated using (public.is_member_of_job(quote_request_id));
drop policy if exists "property team reads visits" on public.appointments;
create policy "property team reads visits" on public.appointments for select to authenticated using (public.is_member_of_job(quote_request_id));

-- ---- Invitations --------------------------------------------------------------

create table if not exists public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  person_name text not null check (length(btrim(person_name)) between 2 and 120),
  role text not null check (role in ('administrator', 'property_manager', 'coordinator', 'accounting', 'read_only')),
  token_hash text not null unique,
  code text,
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists team_invitations_org_idx on public.team_invitations (organization_id, created_at);
alter table public.team_invitations enable row level security;
revoke all on public.team_invitations from anon, authenticated;
grant select (id, organization_id, person_name, role, code, expires_at, accepted_at, revoked_at, created_at) on public.team_invitations to authenticated;
drop policy if exists "team invitations: owners and admins read" on public.team_invitations;
create policy "team invitations: owners and admins read" on public.team_invitations for select to authenticated
  using (public.org_role(organization_id) in ('owner', 'administrator'));
drop trigger if exists team_invitations_forget_code on public.team_invitations;
create trigger team_invitations_forget_code before update on public.team_invitations
  for each row execute function public.keep_waiting_tenant_codes_only();
drop trigger if exists team_invitations_feature on public.team_invitations;
create trigger team_invitations_feature before insert on public.team_invitations
  for each row execute function public.require_property_feature('team');

create or replace function public.create_team_invitation(p_org uuid, p_name text, p_role text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_mine text := public.org_role(p_org);
  v_letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_random bytea := uuid_send(gen_random_uuid());
  v_code text := '';
  v_at int;
begin
  if v_mine is null or v_mine not in ('owner', 'administrator') then raise exception 'Only the owner or an administrator can invite people.'; end if;
  if p_role = 'administrator' and v_mine <> 'owner' then raise exception 'Only the owner can invite an administrator.'; end if;
  if (select count(*) from public.team_invitations i where i.organization_id = p_org and i.created_at > now() - interval '1 day') >= 50 then
    raise exception 'That is a lot of invitations for one day. Try again tomorrow.';
  end if;
  foreach v_at in array array[0, 1, 2, 3, 4, 5, 9, 10] loop
    v_code := v_code || substr(v_letters, 1 + get_byte(v_random, v_at) % length(v_letters), 1);
  end loop;
  insert into public.team_invitations (organization_id, person_name, role, token_hash, code, created_by)
  values (p_org, btrim(p_name), p_role, public.tenant_token_hash(v_code), v_code, (select auth.uid()));
  return v_code;
end;
$$;

create or replace function public.cancel_team_invitation(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.team_invitations set revoked_at = now()
  where id = p_id and accepted_at is null and revoked_at is null and public.org_role(organization_id) in ('owner', 'administrator');
  if not found then raise exception 'That invitation cannot be cancelled.'; end if;
end;
$$;

-- Wrong codes are counted together with wrong tenant codes: 10 an hour.
create or replace function public.find_team_invitation(p_code text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_id uuid;
begin
  if v_user is null then raise exception 'Log in first.'; end if;
  if (select count(*) from public.tenant_code_misses m where m.user_id = v_user and m.at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many wrong codes. Wait an hour, or ask for the code again.';
  end if;
  select i.id into v_id from public.team_invitations i
  where i.token_hash = public.tenant_token_hash(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')))
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now();
  if v_id is null then insert into public.tenant_code_misses (user_id) values (v_user); end if;
  return v_id;
end;
$$;
revoke all on function public.find_team_invitation(text) from public, anon, authenticated;

create or replace function public.team_invitation_preview(p_code text)
returns table (account_name text, person_name text, role text)
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid := public.find_team_invitation(p_code);
begin
  return query select o.name, i.person_name, i.role from public.team_invitations i
    join public.organizations o on o.id = i.organization_id where i.id = v_id;
end;
$$;

create or replace function public.accept_team_invitation(p_code text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_id uuid; v_invite public.team_invitations;
begin
  if v_user is null or not exists (select 1 from auth.users where id = v_user and email_confirmed_at is not null) then
    raise exception 'Confirm your email and log in first.';
  end if;
  v_id := public.find_team_invitation(p_code);
  if v_id is null then return false; end if;
  select * into v_invite from public.team_invitations where id = v_id for update;
  if v_invite.accepted_at is not null or v_invite.revoked_at is not null then return false; end if;
  if exists (select 1 from public.organization_members m where m.user_id = v_user) then
    raise exception 'This login already belongs to a property account. Use a different email to join a team.';
  end if;
  insert into public.organization_members (organization_id, user_id, role) values (v_invite.organization_id, v_user, v_invite.role);
  update public.team_invitations set accepted_at = now() where id = v_invite.id;
  return true;
end;
$$;

-- ---- The team ------------------------------------------------------------

create or replace function public.my_team(p_org uuid)
returns table (user_id uuid, name text, email text, role text)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, coalesce(u.raw_user_meta_data ->> 'full_name', ''), u.email::text, m.role
  from public.organization_members m join auth.users u on u.id = m.user_id
  where m.organization_id = p_org and public.org_role(p_org) in ('owner', 'administrator')
  order by (m.role = 'owner') desc, 2;
$$;

-- The owner can never be changed or removed here. Administrators cannot touch
-- other administrators, or make one.
create or replace function public.set_member_role(p_org uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_mine text := public.org_role(p_org); v_theirs text;
begin
  select role into v_theirs from public.organization_members where organization_id = p_org and user_id = p_user;
  if v_mine is null or v_mine not in ('owner', 'administrator') or v_theirs is null or v_theirs = 'owner'
     or p_role not in ('administrator', 'property_manager', 'coordinator', 'accounting', 'read_only')
     or (v_mine <> 'owner' and (v_theirs = 'administrator' or p_role = 'administrator')) then
    raise exception 'You cannot make that change.';
  end if;
  update public.organization_members set role = p_role where organization_id = p_org and user_id = p_user;
end;
$$;

create or replace function public.remove_member(p_org uuid, p_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_mine text := public.org_role(p_org); v_theirs text;
begin
  select role into v_theirs from public.organization_members where organization_id = p_org and user_id = p_user;
  if v_mine is null or v_mine not in ('owner', 'administrator') or v_theirs is null or v_theirs = 'owner'
     or (v_mine <> 'owner' and v_theirs = 'administrator') then
    raise exception 'You cannot remove that person.';
  end if;
  delete from public.organization_members where organization_id = p_org and user_id = p_user;
end;
$$;

revoke all on function public.create_team_invitation(uuid, text, text), public.cancel_team_invitation(uuid),
  public.team_invitation_preview(text), public.accept_team_invitation(text), public.my_team(uuid),
  public.set_member_role(uuid, uuid, text), public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.create_team_invitation(uuid, text, text), public.cancel_team_invitation(uuid),
  public.team_invitation_preview(text), public.accept_team_invitation(text), public.my_team(uuid),
  public.set_member_role(uuid, uuid, text), public.remove_member(uuid, uuid) to authenticated;
