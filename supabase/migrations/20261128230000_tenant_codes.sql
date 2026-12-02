-- A tenant can type a short code instead of opening a link. The code only links
-- a signed-in account to a home: logging in is still email and password.
--
-- A short code could be guessed, so each account gets 10 wrong tries an hour.
-- It still works once, runs out after 14 days and can be cancelled.

create table if not exists public.tenant_code_misses (
  user_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists tenant_code_misses_idx on public.tenant_code_misses (user_id, at);
alter table public.tenant_code_misses enable row level security;
revoke all on public.tenant_code_misses from anon, authenticated;

-- Eight characters with no look-alikes (no I, L, O, 0 or 1). Returned once.
create or replace function public.create_tenant_invitation(p_property uuid, p_unit uuid, p_name text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_property public.properties;
  v_letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_random bytea := uuid_send(gen_random_uuid());
  v_code text := '';
  v_at int;
begin
  select * into v_property from public.properties where id = p_property;
  if not found or not public.can_manage_org(v_property.organization_id) then
    raise exception 'That property is not yours.';
  end if;
  if v_property.archived_at is not null then
    raise exception 'Restore the property before inviting a tenant.';
  end if;
  if p_unit is not null and not exists (
    select 1 from public.property_units u where u.id = p_unit and u.property_id = p_property and u.archived_at is null
  ) then
    raise exception 'That unit is not part of this property.';
  end if;
  if (select count(*) from public.tenant_invitations i
      where i.organization_id = v_property.organization_id and i.created_at > now() - interval '1 day') >= 200 then
    raise exception 'That is a lot of invitations for one day. Try again tomorrow.';
  end if;
  -- Bytes 6 and 8 of a random UUID are partly fixed, so they are skipped.
  foreach v_at in array array[0, 1, 2, 3, 4, 5, 9, 10] loop
    v_code := v_code || substr(v_letters, 1 + get_byte(v_random, v_at) % length(v_letters), 1);
  end loop;
  insert into public.tenant_invitations (organization_id, property_id, unit_id, tenant_name, token_hash, created_by)
  values (v_property.organization_id, p_property, p_unit, btrim(p_name), public.tenant_token_hash(v_code), (select auth.uid()));
  return v_code;
end;
$$;

-- The one place a code is looked up, so every wrong try is counted. Returns null
-- for a wrong, used, cancelled or expired code.
create or replace function public.find_tenant_invitation(p_code text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Log in first.';
  end if;
  if (select count(*) from public.tenant_code_misses m where m.user_id = v_user and m.at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many wrong codes. Wait an hour, or ask your landlord to check the code.';
  end if;
  select i.id into v_id
  from public.tenant_invitations i
  join public.properties p on p.id = i.property_id
  where i.token_hash = public.tenant_token_hash(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')))
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now() and p.archived_at is null;
  if v_id is null then
    insert into public.tenant_code_misses (user_id) values (v_user);
  end if;
  return v_id;
end;
$$;
revoke all on function public.find_tenant_invitation(text) from public, anon, authenticated;

drop function if exists public.tenant_invitation_preview(text);
create function public.tenant_invitation_preview(p_token text)
returns table (tenant_name text, landlord_name text, property_name text, address text, city text, unit_label text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := public.find_tenant_invitation(p_token);
begin
  return query
  select i.tenant_name, o.name, p.name, p.address, p.city, u.label
  from public.tenant_invitations i
  join public.organizations o on o.id = i.organization_id
  join public.properties p on p.id = i.property_id
  left join public.property_units u on u.id = i.unit_id
  where i.id = v_id;
end;
$$;

-- Answers false for a code that does not work, rather than raising: an error
-- would undo the record of the wrong try.
drop function if exists public.accept_tenant_invitation(text);
create function public.accept_tenant_invitation(p_token text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
  v_invite public.tenant_invitations;
begin
  if v_user is null or not exists (select 1 from auth.users where id = v_user and email_confirmed_at is not null) then
    raise exception 'Confirm your email and log in first.';
  end if;
  v_id := public.find_tenant_invitation(p_token);
  if v_id is null then
    return false;
  end if;
  select * into v_invite from public.tenant_invitations where id = v_id for update;
  if v_invite.accepted_at is not null or v_invite.revoked_at is not null then
    return false;
  end if;
  if public.can_manage_org(v_invite.organization_id) then
    raise exception 'This is your own property. Give the code to your tenant.';
  end if;
  insert into public.tenant_memberships (organization_id, property_id, unit_id, user_id, tenant_name)
  values (v_invite.organization_id, v_invite.property_id, v_invite.unit_id, v_user, v_invite.tenant_name)
  on conflict do nothing;
  update public.tenant_invitations set accepted_at = now() where id = v_invite.id;
  return true;
end;
$$;

revoke all on function public.tenant_invitation_preview(text), public.accept_tenant_invitation(text) from public, anon;
grant execute on function public.tenant_invitation_preview(text), public.accept_tenant_invitation(text) to authenticated;
