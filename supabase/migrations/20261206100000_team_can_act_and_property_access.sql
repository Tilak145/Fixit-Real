-- Teammates can answer prices and message professionals, and an owner or
-- administrator can limit a teammate to chosen properties.
--
-- Answering a price: owner, administrator, property manager.
-- Messaging a professional: those three and the maintenance coordinator.
-- Accounting and read-only change nothing, even on a repair they once sent.

-- ---- Which properties each person sees ------------------------------------

alter table public.organization_members add column if not exists all_properties boolean not null default true;

create table if not exists public.property_access (
  organization_id uuid not null,
  user_id uuid not null,
  property_id uuid not null references public.properties(id) on delete cascade,
  primary key (user_id, property_id),
  foreign key (organization_id, user_id) references public.organization_members(organization_id, user_id) on delete cascade
);
alter table public.property_access enable row level security;
revoke all on public.property_access from anon, authenticated;

-- False only for a teammate who is limited to other properties. Everyone else
-- (tenants, professionals, scheduled jobs) is left to the other rules.
create or replace function public.property_allowed(p_org uuid, p_property uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.organization_members m
    where m.organization_id = p_org and m.user_id = (select auth.uid())
      and not m.all_properties and m.role not in ('owner', 'administrator')
      and not exists (select 1 from public.property_access a
        where a.organization_id = p_org and a.user_id = m.user_id and a.property_id = p_property)
  );
$$;

create or replace function public.request_ok(p_request uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.maintenance_requests r
    where r.id = p_request and not public.property_allowed(r.organization_id, r.property_id)
  );
$$;

-- For a job sent from a property account: not for a limited teammate on another
-- property, and not for someone who has left the team, even if they sent it.
create or replace function public.job_ok(p_job uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select public.is_admin()) or not exists (
    select 1 from public.quote_requests j
    where j.id = p_job and j.organization_id is not null and (
      not public.property_allowed(j.organization_id,
        (select r.property_id from public.maintenance_requests r where r.quote_request_id = j.id limit 1))
      or (j.customer_user_id = (select auth.uid()) and not exists (
        select 1 from public.organization_members m
        where m.organization_id = j.organization_id and m.user_id = (select auth.uid())))
    )
  );
$$;

-- ---- Who may act on a sent job --------------------------------------------

create or replace function public.can_work_job(p_job uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.quote_requests j
    where j.id = p_job and j.organization_id is not null and public.can_manage_org(j.organization_id))
    and public.job_ok(p_job);
$$;

create or replace function public.can_accept_price(p_job uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.quote_requests j
    where j.id = p_job and public.org_role(j.organization_id) in ('owner', 'administrator', 'property_manager'))
    and public.job_ok(p_job);
$$;

-- False for a teammate whose role does not allow it, whoever sent the job.
create or replace function public.role_allows_on_job(p_job uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.quote_requests j
    join public.organization_members m on m.organization_id = j.organization_id
    where j.id = p_job and m.user_id = (select auth.uid()) and m.role <> all (p_roles)
  );
$$;

-- A property file's path says what it belongs to.
create or replace function public.property_file_ok(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_org uuid := public.property_file_org(p_name);
  v_kind text := split_part(p_name, '/', 2);
  v_id text := left(split_part(p_name, '/', 3), 36);
  v_uuid uuid;
begin
  if v_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then v_uuid := v_id::uuid; end if;
  if v_kind = 'properties' then return public.property_allowed(v_org, v_uuid); end if;
  if v_kind = 'repairs' then
    return public.property_allowed(v_org, (select r.property_id from public.maintenance_requests r where r.id = v_uuid));
  end if;
  return not exists (select 1 from public.expense_records e
    where e.file_path = p_name and not public.property_allowed(e.organization_id, e.property_id));
end;
$$;

revoke all on function public.property_allowed(uuid, uuid), public.request_ok(uuid), public.job_ok(uuid),
  public.can_work_job(uuid), public.can_accept_price(uuid), public.role_allows_on_job(uuid, text[]),
  public.property_file_ok(text) from public, anon;
grant execute on function public.property_allowed(uuid, uuid), public.request_ok(uuid), public.job_ok(uuid),
  public.can_work_job(uuid), public.can_accept_price(uuid), public.role_allows_on_job(uuid, text[]),
  public.property_file_ok(text) to authenticated;

-- ---- The property limit, on top of every existing rule ----------------------

create policy "property limit" on public.properties as restrictive for all to authenticated
  using (public.property_allowed(organization_id, id)) with check (public.property_allowed(organization_id, id));

do $$
declare t text;
begin
  foreach t in array array['property_units', 'maintenance_requests', 'recurring_maintenance',
    'tenant_invitations', 'tenant_memberships', 'tenant_reports', 'expense_records'] loop
    execute format('create policy "property limit" on public.%I as restrictive for all to authenticated
      using (public.property_allowed(organization_id, property_id))
      with check (public.property_allowed(organization_id, property_id))', t);
  end loop;
  foreach t in array array['maintenance_activity', 'maintenance_attachments', 'maintenance_notes'] loop
    execute format('create policy "property limit" on public.%I as restrictive for all to authenticated
      using (public.request_ok(request_id)) with check (public.request_ok(request_id))', t);
  end loop;
  foreach t in array array['quotes', 'appointments', 'messages', 'quote_request_contacts', 'quote_request_media'] loop
    execute format('create policy "property limit" on public.%I as restrictive for all to authenticated
      using (public.job_ok(quote_request_id)) with check (public.job_ok(quote_request_id))', t);
  end loop;
end $$;

create policy "property limit" on public.quote_requests as restrictive for all to authenticated
  using (organization_id is null or public.job_ok(id)) with check (organization_id is null or public.job_ok(id));

create policy "property files: property limit" on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'property-files' or public.property_file_ok(name))
  with check (bucket_id <> 'property-files' or public.property_file_ok(name));

create policy "request media: property limit" on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'request-media' or (storage.foldername(name))[1] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or public.job_ok(((storage.foldername(name))[1])::uuid));

-- The same limit on writes made by database functions, which skip the rules above.
create or replace function public.guard_property_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  v_ok boolean;
begin
  if tg_argv[0] = 'request' then
    v_ok := public.request_ok((v_row ->> 'request_id')::uuid);
  else
    v_ok := public.property_allowed((v_row ->> 'organization_id')::uuid, (v_row ->> tg_argv[0])::uuid);
  end if;
  if not v_ok then raise exception 'You do not have access to that property.' using errcode = 'insufficient_privilege'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.guard_property_write() from public, anon, authenticated;

create trigger a_property_limit before insert or update or delete on public.properties
  for each row execute function public.guard_property_write('id');
do $$
declare t text;
begin
  foreach t in array array['property_units', 'maintenance_requests', 'recurring_maintenance',
    'tenant_invitations', 'tenant_memberships', 'tenant_reports', 'expense_records'] loop
    execute format('create trigger a_property_limit before insert or update or delete on public.%I
      for each row execute function public.guard_property_write(''property_id'')', t);
  end loop;
  foreach t in array array['maintenance_attachments', 'maintenance_notes'] loop
    execute format('create trigger a_property_limit before insert or update or delete on public.%I
      for each row execute function public.guard_property_write(''request'')', t);
  end loop;
end $$;

-- ---- Teammates answering prices and messaging -------------------------------

create policy "property team answers prices" on public.quotes for update to authenticated
  using (status = 'sent' and public.can_accept_price(quote_request_id))
  with check (status in ('accepted', 'declined') and public.can_accept_price(quote_request_id));

-- A professional changing their own price is not a teammate, so passes.
create policy "property role: answering" on public.quotes as restrictive for update to authenticated
  using (public.role_allows_on_job(quote_request_id, array['owner', 'administrator', 'property_manager']));

create policy "property team reads messages" on public.messages for select to authenticated
  using (public.is_member_of_job(quote_request_id));

create policy "property team sends messages" on public.messages for insert to authenticated
  with check (sender_role = 'customer' and sender_user_id = (select auth.uid()) and public.can_work_job(quote_request_id));

create policy "property role: messaging" on public.messages as restrictive for insert to authenticated
  with check (public.role_allows_on_job(quote_request_id, array['owner', 'administrator', 'property_manager', 'coordinator']));

-- Accepting a price hands the job to that professional. Let a teammate who may
-- accept do that, not only the person who sent the repair.
create or replace function public.quote_requests_lock_for_pros()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null
     or (select public.is_admin())
     or (select auth.uid()) is not distinct from old.customer_user_id
     or (old.organization_id is not null and public.can_accept_price(old.id)) then
    return new;
  end if;
  if (to_jsonb(new) - 'status' - 'fingerprint') is distinct from (to_jsonb(old) - 'status' - 'fingerprint') then
    raise exception 'A professional cannot change a customer''s request.'
      using errcode = 'insufficient_privilege';
  end if;
  if new.status is distinct from old.status and new.status <> 'completed' then
    raise exception 'A professional can only mark a request completed.'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

-- ---- Functions that gather across properties --------------------------------

create or replace function public.make_due_repairs(p_org uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare r public.recurring_maintenance; v_made int := 0;
begin
  for r in
    select m.* from public.recurring_maintenance m join public.properties p on p.id = m.property_id
    where m.active and p.archived_at is null and m.next_due <= current_date + 14 and (p_org is null or m.organization_id = p_org)
      and public.property_allowed(m.organization_id, m.property_id)
    for update of m skip locked
  loop
    insert into public.maintenance_requests (organization_id, property_id, unit_id, category_slug, title, description, preferred_date)
    values (r.organization_id, r.property_id, r.unit_id, r.category_slug, r.title, r.description, r.next_due);
    update public.recurring_maintenance set next_due = (r.next_due + make_interval(months => r.every_months))::date where id = r.id;
    v_made := v_made + 1;
  end loop;
  return v_made;
end;
$$;

create or replace function public.can_manage_report(p_report uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tenant_reports r where r.id = p_report
    and public.can_manage_org(r.organization_id) and public.property_allowed(r.organization_id, r.property_id));
$$;

create or replace function public.my_org_pros(p_org uuid)
returns table (provider_id uuid, business_name text, listed boolean, prices bigint, jobs bigint, completed bigint, spent_cents bigint, last_at timestamptz, saved boolean)
language sql stable security definer set search_path = '' as $$
  with mine as (select j.id, j.claimed_by from public.quote_requests j where j.organization_id = p_org and public.job_ok(j.id)),
  known as (
    select q.provider_id as id from public.quotes q join mine on mine.id = q.quote_request_id
    union select claimed_by from mine where claimed_by is not null
  )
  select p.id, p.business_name, p.status = 'approved',
    (select count(*) from public.quotes q join mine on mine.id = q.quote_request_id where q.provider_id = p.id),
    (select count(*) from public.maintenance_requests m join mine on mine.id = m.quote_request_id where mine.claimed_by = p.id),
    (select count(*) from public.maintenance_requests m join mine on mine.id = m.quote_request_id where mine.claimed_by = p.id and m.status = 'completed'),
    (select coalesce(sum(coalesce(m.final_cost_cents, m.estimated_cost_cents)), 0)::bigint from public.maintenance_requests m join mine on mine.id = m.quote_request_id where mine.claimed_by = p.id and m.status = 'completed'),
    (select max(m.updated_at) from public.maintenance_requests m join mine on mine.id = m.quote_request_id where mine.claimed_by = p.id),
    exists (select 1 from public.favorite_pros f where f.organization_id = p_org and f.provider_id = p.id)
  from known join public.providers p on p.id = known.id
  where public.can_manage_org(p_org)
  order by 9 desc, 6 desc, 2;
$$;

-- ---- Choosing the properties ----------------------------------------------

create or replace function public.set_member_properties(p_org uuid, p_user uuid, p_all boolean, p_properties uuid[] default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare v_mine text := public.org_role(p_org); v_theirs text;
begin
  select role into v_theirs from public.organization_members where organization_id = p_org and user_id = p_user;
  if v_mine is null or v_mine not in ('owner', 'administrator') or v_theirs is null or v_theirs in ('owner', 'administrator') then
    raise exception 'Owners and administrators always see every property. You cannot make that change.';
  end if;
  if exists (select 1 from unnest(coalesce(p_properties, '{}')) as wanted(id)
             where not exists (select 1 from public.properties p where p.id = wanted.id and p.organization_id = p_org)) then
    raise exception 'That property is not part of this account.';
  end if;
  update public.organization_members set all_properties = p_all where organization_id = p_org and user_id = p_user;
  delete from public.property_access where organization_id = p_org and user_id = p_user;
  if not p_all then
    insert into public.property_access (organization_id, user_id, property_id)
    select p_org, p_user, wanted.id from unnest(coalesce(p_properties, '{}')) as wanted(id)
    on conflict do nothing;
  end if;
end;
$$;

drop function if exists public.my_team(uuid);
create function public.my_team(p_org uuid)
returns table (user_id uuid, name text, email text, role text, all_properties boolean, property_ids uuid[])
language sql stable security definer set search_path = '' as $$
  select m.user_id, coalesce(u.raw_user_meta_data ->> 'full_name', ''), u.email::text, m.role, m.all_properties,
    array(select a.property_id from public.property_access a where a.organization_id = p_org and a.user_id = m.user_id)
  from public.organization_members m join auth.users u on u.id = m.user_id
  where m.organization_id = p_org and public.org_role(p_org) in ('owner', 'administrator')
  order by (m.role = 'owner') desc, 2;
$$;

revoke all on function public.set_member_properties(uuid, uuid, boolean, uuid[]), public.my_team(uuid) from public, anon;
grant execute on function public.set_member_properties(uuid, uuid, boolean, uuid[]), public.my_team(uuid) to authenticated;

-- ---- The bell ---------------------------------------------------------------

create or replace function public.my_unread_messages()
returns table (quote_request_id uuid, unread_count bigint, last_body text, last_sender_role text, last_at timestamptz)
language sql stable set search_path = '' as $$
  select
    m.quote_request_id,
    count(*) as unread_count,
    (array_agg(m.body order by m.created_at desc))[1] as last_body,
    (array_agg(m.sender_role order by m.created_at desc))[1] as last_sender_role,
    max(m.created_at) as last_at
  from public.messages m
  left join public.message_reads r
    on r.quote_request_id = m.quote_request_id
   and r.user_id = (select auth.uid())
  where m.sender_user_id <> (select auth.uid())
    and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz)
    -- A teammate writing to a professional is not news for the rest of the team.
    and not (m.sender_role = 'customer' and public.is_member_of_job(m.quote_request_id))
  group by m.quote_request_id
  order by max(m.created_at) desc;
$$;
revoke all on function public.my_unread_messages() from public, anon;
grant execute on function public.my_unread_messages() to authenticated;
