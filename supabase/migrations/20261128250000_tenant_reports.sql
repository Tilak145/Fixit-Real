-- Phase 2: a tenant reports a problem; the landlord approves it before any
-- professional sees it. Tenants never see prices, costs or private notes.

create table if not exists public.tenant_reports (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.tenant_memberships (id) on delete cascade,
  organization_id uuid not null,
  property_id uuid not null,
  unit_id uuid,
  category_slug text not null references public.service_categories (slug),
  title text not null check (length(btrim(title)) between 3 and 150),
  description text not null check (length(btrim(description)) between 5 and 5000),
  urgent boolean not null default false,
  availability text check (availability is null or length(availability) <= 500),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'declined', 'withdrawn')),
  decline_reason text check (decline_reason is null or length(decline_reason) <= 500),
  maintenance_request_id uuid unique references public.maintenance_requests (id) on delete set null,
  confirmed_fixed boolean,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade
);
create index if not exists tenant_reports_org_idx on public.tenant_reports (organization_id, status, created_at);
create index if not exists tenant_reports_membership_idx on public.tenant_reports (membership_id);

create table if not exists public.tenant_report_messages (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.tenant_reports (id) on delete cascade,
  from_tenant boolean not null,
  author_id uuid not null,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists tenant_report_messages_idx on public.tenant_report_messages (report_id, created_at);

-- True only while the tenant still lives there.
create or replace function public.is_my_report(p_report uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.tenant_reports r
    join public.tenant_memberships m on m.id = r.membership_id
    where r.id = p_report and m.user_id = (select auth.uid()) and m.ended_at is null);
$$;
create or replace function public.can_manage_report(p_report uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.tenant_reports r where r.id = p_report and public.can_manage_org(r.organization_id));
$$;

alter table public.tenant_reports enable row level security;
alter table public.tenant_report_messages enable row level security;
revoke all on public.tenant_reports, public.tenant_report_messages from anon, authenticated;
grant select on public.tenant_reports, public.tenant_report_messages to authenticated;
drop policy if exists "tenant reports: managers read" on public.tenant_reports;
create policy "tenant reports: managers read" on public.tenant_reports for select to authenticated
  using (public.can_manage_org(organization_id));
drop policy if exists "report messages: both sides read" on public.tenant_report_messages;
create policy "report messages: both sides read" on public.tenant_report_messages for select to authenticated
  using (public.is_my_report(report_id) or public.can_manage_report(report_id));

create or replace function public.report_problem(p_membership uuid, p_category text, p_title text, p_description text, p_urgent boolean, p_availability text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_m public.tenant_memberships; v_id uuid;
begin
  select * into v_m from public.tenant_memberships where id = p_membership and user_id = (select auth.uid()) and ended_at is null;
  if not found then raise exception 'You are no longer linked to this home.'; end if;
  if (select count(*) from public.tenant_reports r where r.membership_id = p_membership and r.created_at > now() - interval '1 day') >= 10 then
    raise exception 'That is a lot of reports for one day. Message your landlord on an existing one.';
  end if;
  insert into public.tenant_reports (membership_id, organization_id, property_id, unit_id, category_slug, title, description, urgent, availability)
  values (v_m.id, v_m.organization_id, v_m.property_id, v_m.unit_id, p_category, btrim(p_title), btrim(p_description), coalesce(p_urgent, false), nullif(btrim(p_availability), ''))
  returning id into v_id;
  -- An urgent report also emails the landlord.
  if coalesce(p_urgent, false) then
    insert into public.property_notices (organization_id, title, body)
    values (v_m.organization_id, 'Urgent report from a tenant',
      v_m.tenant_name || ' reported an urgent problem: ' || btrim(p_title) || '. Open your FixIt dashboard, then Tenants, to answer.');
  end if;
  return v_id;
end;
$$;

create or replace function public.withdraw_report(p_report uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.tenant_reports set status = 'withdrawn' where id = p_report and status = 'waiting' and public.is_my_report(p_report);
  if not found then raise exception 'This report can no longer be withdrawn.'; end if;
end;
$$;

-- Approving makes an ordinary repair. The landlord still chooses when to send it to professionals.
create or replace function public.decide_report(p_report uuid, p_approve boolean, p_reason text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_r public.tenant_reports; v_repair uuid;
begin
  select * into v_r from public.tenant_reports where id = p_report for update;
  if not found or not public.can_manage_org(v_r.organization_id) then raise exception 'That report is not yours.'; end if;
  if v_r.status <> 'waiting' then raise exception 'This report was already answered.'; end if;
  if not p_approve then
    if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Tell your tenant why.'; end if;
    update public.tenant_reports set status = 'declined', decline_reason = btrim(p_reason) where id = p_report;
    return null;
  end if;
  insert into public.maintenance_requests (organization_id, property_id, unit_id, category_slug, title, description, priority, availability, created_by)
  values (v_r.organization_id, v_r.property_id, v_r.unit_id, v_r.category_slug, v_r.title, v_r.description,
          case when v_r.urgent then 'urgent' else 'normal' end, v_r.availability, (select auth.uid()))
  returning id into v_repair;
  update public.tenant_reports set status = 'approved', maintenance_request_id = v_repair where id = p_report;
  return v_repair;
end;
$$;

create or replace function public.send_report_message(p_report uuid, p_body text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_tenant boolean := public.is_my_report(p_report);
begin
  if not v_tenant and not public.can_manage_report(p_report) then raise exception 'That report is not yours.'; end if;
  if (select count(*) from public.tenant_report_messages m where m.author_id = (select auth.uid()) and m.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Too many messages. Wait a little.';
  end if;
  insert into public.tenant_report_messages (report_id, from_tenant, author_id, body)
  values (p_report, v_tenant, (select auth.uid()), btrim(p_body));
end;
$$;

create or replace function public.confirm_report(p_report uuid, p_fixed boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.tenant_reports r set confirmed_fixed = p_fixed, confirmed_at = now()
  where r.id = p_report and public.is_my_report(p_report)
    and exists (select 1 from public.maintenance_requests q where q.id = r.maintenance_request_id and q.status = 'completed');
  if not found then raise exception 'There is nothing to confirm yet.'; end if;
end;
$$;

-- What a tenant may know: progress, who is coming and when. No money, no notes.
create or replace function public.my_reports()
returns table (id uuid, membership_id uuid, category_slug text, title text, description text, urgent boolean, status text,
  decline_reason text, repair_status text, pro_name text, visit_at timestamptz, confirmed_fixed boolean, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.membership_id, r.category_slug, r.title, r.description, r.urgent, r.status, r.decline_reason,
    q.status, p.business_name,
    (select min(a.scheduled_for) from public.appointments a where a.quote_request_id = q.quote_request_id and a.status = 'scheduled'),
    r.confirmed_fixed, r.created_at
  from public.tenant_reports r
  join public.tenant_memberships m on m.id = r.membership_id
  left join public.maintenance_requests q on q.id = r.maintenance_request_id
  left join public.quote_requests j on j.id = q.quote_request_id
  left join public.providers p on p.id = j.claimed_by
  where m.user_id = (select auth.uid()) and m.ended_at is null
  order by r.created_at desc;
$$;

revoke all on function public.is_my_report(uuid), public.can_manage_report(uuid), public.report_problem(uuid, text, text, text, boolean, text),
  public.withdraw_report(uuid), public.decide_report(uuid, boolean, text), public.send_report_message(uuid, text),
  public.confirm_report(uuid, boolean), public.my_reports() from public, anon;
grant execute on function public.is_my_report(uuid), public.can_manage_report(uuid), public.report_problem(uuid, text, text, text, boolean, text),
  public.withdraw_report(uuid), public.decide_report(uuid, boolean, text), public.send_report_message(uuid, text),
  public.confirm_report(uuid, boolean), public.my_reports() to authenticated;

-- Photos and short videos, private. The folder is the report's id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tenant-files', 'tenant-files', false, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime'])
on conflict (id) do nothing;
drop policy if exists "tenant files: tenant adds" on storage.objects;
create policy "tenant files: tenant adds" on storage.objects for insert to authenticated
  with check (bucket_id = 'tenant-files' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.is_my_report(((storage.foldername(name))[1])::uuid));
drop policy if exists "tenant files: both sides read" on storage.objects;
create policy "tenant files: both sides read" on storage.objects for select to authenticated
  using (bucket_id = 'tenant-files' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and (public.is_my_report(((storage.foldername(name))[1])::uuid) or public.can_manage_report(((storage.foldername(name))[1])::uuid)));
