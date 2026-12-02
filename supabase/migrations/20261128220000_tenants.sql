-- Phase 2, step 1: a landlord invites a tenant to a home with a private link.
--
-- Rules:
--   * The link is random, works once, runs out after 14 days and can be
--     cancelled. Only a fingerprint of it is stored.
--   * Nobody writes these tables directly: every change goes through the
--     functions below, which check who is asking.
--   * A tenant sees only their own home, through my_tenancies(). Nothing here
--     gives them the landlord's properties, repairs, notes or other tenants.

create table if not exists public.tenant_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  unit_id uuid,
  tenant_name text not null check (length(btrim(tenant_name)) between 2 and 120),
  token_hash text not null unique,
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade,
  foreign key (unit_id, property_id) references public.property_units (id, property_id) on delete cascade
);
create index if not exists tenant_invitations_org_idx on public.tenant_invitations (organization_id, created_at);

create table if not exists public.tenant_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  unit_id uuid,
  user_id uuid not null references auth.users (id) on delete cascade,
  tenant_name text not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade,
  foreign key (unit_id, property_id) references public.property_units (id, property_id) on delete cascade
);
create index if not exists tenant_memberships_org_idx on public.tenant_memberships (organization_id, ended_at);
create index if not exists tenant_memberships_user_idx on public.tenant_memberships (user_id);
-- One current tenancy per person and home.
create unique index if not exists tenant_memberships_current_idx
  on public.tenant_memberships (user_id, property_id, coalesce(unit_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where ended_at is null;

alter table public.tenant_invitations enable row level security;
alter table public.tenant_memberships enable row level security;
revoke all on public.tenant_invitations, public.tenant_memberships from anon, authenticated;
-- The fingerprint is never handed out, not even to the landlord.
grant select (id, organization_id, property_id, unit_id, tenant_name, expires_at, accepted_at, revoked_at, created_at)
  on public.tenant_invitations to authenticated;
grant select on public.tenant_memberships to authenticated;

drop policy if exists "tenant invitations: managers read" on public.tenant_invitations;
create policy "tenant invitations: managers read" on public.tenant_invitations for select to authenticated
  using (public.can_manage_org(organization_id));

drop policy if exists "tenancies: managers and the tenant read" on public.tenant_memberships;
create policy "tenancies: managers and the tenant read" on public.tenant_memberships for select to authenticated
  using (public.can_manage_org(organization_id) or user_id = (select auth.uid()));

create or replace function public.tenant_token_hash(p_token text)
returns text language sql immutable set search_path = ''
as $$ select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex'); $$;
revoke all on function public.tenant_token_hash(text) from public, anon, authenticated;

-- Returns the secret for the link. It is shown once and cannot be read again.
create or replace function public.create_tenant_invitation(p_property uuid, p_unit uuid, p_name text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_property public.properties;
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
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
  insert into public.tenant_invitations (organization_id, property_id, unit_id, tenant_name, token_hash, created_by)
  values (v_property.organization_id, p_property, p_unit, btrim(p_name), public.tenant_token_hash(v_token), (select auth.uid()));
  return v_token;
end;
$$;

create or replace function public.cancel_tenant_invitation(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.tenant_invitations set revoked_at = now()
  where id = p_id and accepted_at is null and revoked_at is null and public.can_manage_org(organization_id);
  if not found then
    raise exception 'That invitation cannot be cancelled.';
  end if;
end;
$$;

-- What the person with the link is being asked to join. Nothing for a link that
-- is used, cancelled, expired or made up.
create or replace function public.tenant_invitation_preview(p_token text)
returns table (tenant_name text, landlord_name text, property_name text, address text, city text, unit_label text)
language sql stable security definer set search_path = ''
as $$
  select i.tenant_name, o.name, p.name, p.address, p.city, u.label
  from public.tenant_invitations i
  join public.organizations o on o.id = i.organization_id
  join public.properties p on p.id = i.property_id
  left join public.property_units u on u.id = i.unit_id
  where i.token_hash = public.tenant_token_hash(p_token)
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
    and p.archived_at is null
    and (select auth.uid()) is not null;
$$;

create or replace function public.accept_tenant_invitation(p_token text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_invite public.tenant_invitations;
begin
  if v_user is null or not exists (select 1 from auth.users where id = v_user and email_confirmed_at is not null) then
    raise exception 'Confirm your email and log in first.';
  end if;
  select * into v_invite from public.tenant_invitations
  where token_hash = public.tenant_token_hash(p_token) for update;
  if not found or v_invite.accepted_at is not null or v_invite.revoked_at is not null or v_invite.expires_at <= now() then
    raise exception 'This invitation link no longer works. Ask your landlord for a new one.';
  end if;
  if public.can_manage_org(v_invite.organization_id) then
    raise exception 'This is your own property. Send the link to your tenant.';
  end if;
  insert into public.tenant_memberships (organization_id, property_id, unit_id, user_id, tenant_name)
  values (v_invite.organization_id, v_invite.property_id, v_invite.unit_id, v_user, v_invite.tenant_name)
  on conflict do nothing;
  update public.tenant_invitations set accepted_at = now() where id = v_invite.id;
end;
$$;

-- Moving out: access stops, the record stays for the landlord.
create or replace function public.end_tenancy(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.tenant_memberships set ended_at = now()
  where id = p_id and ended_at is null and public.can_manage_org(organization_id);
  if not found then
    raise exception 'That tenancy cannot be ended.';
  end if;
end;
$$;

create or replace function public.my_tenancies()
returns table (id uuid, landlord_name text, property_name text, address text, city text, unit_label text, started_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select m.id, o.name, p.name, p.address, p.city, u.label, m.started_at
  from public.tenant_memberships m
  join public.organizations o on o.id = m.organization_id
  join public.properties p on p.id = m.property_id
  left join public.property_units u on u.id = m.unit_id
  where m.user_id = (select auth.uid()) and m.ended_at is null
  order by m.started_at;
$$;

revoke all on function public.create_tenant_invitation(uuid, uuid, text), public.cancel_tenant_invitation(uuid),
  public.tenant_invitation_preview(text), public.accept_tenant_invitation(text), public.end_tenancy(uuid),
  public.my_tenancies() from public, anon;
grant execute on function public.create_tenant_invitation(uuid, uuid, text), public.cancel_tenant_invitation(uuid),
  public.tenant_invitation_preview(text), public.accept_tenant_invitation(text), public.end_tenancy(uuid),
  public.my_tenancies() to authenticated;
