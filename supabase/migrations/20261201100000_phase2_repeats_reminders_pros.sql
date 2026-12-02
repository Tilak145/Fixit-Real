-- The rest of Phase 2: repeating maintenance, reminder emails and saved pros.

-- ---- Repeating maintenance ------------------------------------------------

create table if not exists public.recurring_maintenance (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  unit_id uuid,
  category_slug text not null references public.service_categories (slug),
  title text not null check (length(btrim(title)) between 3 and 150),
  description text not null check (length(btrim(description)) between 5 and 5000),
  every_months int not null check (every_months in (1, 3, 6, 12)),
  next_due date not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade,
  foreign key (unit_id, property_id) references public.property_units (id, property_id) on delete cascade
);
create index if not exists recurring_maintenance_due_idx on public.recurring_maintenance (active, next_due);
alter table public.recurring_maintenance enable row level security;
revoke all on public.recurring_maintenance from anon, authenticated;
grant select, insert, update, delete on public.recurring_maintenance to authenticated;
drop policy if exists "repeats: managers" on public.recurring_maintenance;
create policy "repeats: managers" on public.recurring_maintenance for all to authenticated
  using (public.can_manage_org(organization_id)) with check (public.can_manage_org(organization_id));

-- Makes the repair two weeks before it is due. Nothing is sent to professionals:
-- the landlord decides that. One repair per schedule per run, then the date moves on.
create or replace function public.make_due_repairs(p_org uuid default null)
returns int language plpgsql security definer set search_path = ''
as $$
declare r public.recurring_maintenance; v_made int := 0;
begin
  for r in
    select m.* from public.recurring_maintenance m
    join public.properties p on p.id = m.property_id
    where m.active and p.archived_at is null and m.next_due <= current_date + 14
      and (p_org is null or m.organization_id = p_org)
    for update of m skip locked
  loop
    insert into public.maintenance_requests (organization_id, property_id, unit_id, category_slug, title, description, preferred_date)
    values (r.organization_id, r.property_id, r.unit_id, r.category_slug, r.title, r.description, r.next_due);
    update public.recurring_maintenance
    set next_due = (r.next_due + make_interval(months => r.every_months))::date
    where id = r.id;
    v_made := v_made + 1;
  end loop;
  return v_made;
end;
$$;
revoke all on function public.make_due_repairs(uuid) from public, anon, authenticated;

-- So the dashboard shows a due repair at once, without waiting for the daily run.
create or replace function public.make_my_due_repairs(p_org uuid)
returns int language plpgsql security definer set search_path = ''
as $$
begin
  if not public.can_manage_org(p_org) then raise exception 'That account is not yours.'; end if;
  return public.make_due_repairs(p_org);
end;
$$;
revoke all on function public.make_my_due_repairs(uuid) from public, anon;
grant execute on function public.make_my_due_repairs(uuid) to authenticated;

-- ---- Reminders ------------------------------------------------------------

create table if not exists public.property_reminders_sent (
  key text primary key,
  at timestamptz not null default now()
);
alter table public.property_reminders_sent enable row level security;
revoke all on public.property_reminders_sent from anon, authenticated;

-- One email the day before a visit, and one when a repair first becomes overdue.
create or replace function public.queue_property_reminders()
returns int language plpgsql security definer set search_path = ''
as $$
declare r record; v_sent int := 0; v_today date := (now() at time zone 'America/New_York')::date;
begin
  for r in
    select 'visit:' || a.id || ':' || a.scheduled_for::text as key, m.organization_id,
      'Visit tomorrow: ' || m.title as title,
      'A professional is booked for ' || to_char(a.scheduled_for at time zone 'America/New_York', 'FMDay, FMMonth FMDD at FMHH12:MI AM')
        || ' for "' || m.title || '". Open your FixIt dashboard to see it.' as body
    from public.appointments a
    join public.maintenance_requests m on m.quote_request_id = a.quote_request_id
    where a.status = 'scheduled' and m.status not in ('completed', 'cancelled')
      and (a.scheduled_for at time zone 'America/New_York')::date = v_today + 1
    union all
    select 'overdue:' || m.id, m.organization_id,
      'Overdue: ' || m.title,
      '"' || m.title || '" was wanted by ' || to_char(m.preferred_date, 'FMMonth FMDD') || ' and is not finished. Open your FixIt dashboard to follow it up.'
    from public.maintenance_requests m
    where m.status not in ('completed', 'cancelled') and m.preferred_date < v_today and m.preferred_date >= v_today - 30
      and not exists (select 1 from public.appointments a
        where a.quote_request_id = m.quote_request_id and a.status = 'scheduled' and a.scheduled_for > now())
  loop
    insert into public.property_reminders_sent (key) values (r.key) on conflict do nothing;
    if found then
      insert into public.property_notices (organization_id, title, body) values (r.organization_id, left(r.title, 150), r.body);
      v_sent := v_sent + 1;
    end if;
  end loop;
  return v_sent;
end;
$$;
revoke all on function public.queue_property_reminders() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('property-daily');
exception when others then null;
end $$;
-- 13:00 UTC is morning in Ohio all year.
select cron.schedule('property-daily', '0 13 * * *', $cron$
  select public.make_due_repairs();
  select public.queue_property_reminders();
$cron$);

-- ---- Saved pros and work history ------------------------------------------

create table if not exists public.favorite_pros (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  provider_id uuid not null references public.providers (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (organization_id, provider_id)
);
alter table public.favorite_pros enable row level security;
revoke all on public.favorite_pros from anon, authenticated;
grant select, delete on public.favorite_pros to authenticated;
drop policy if exists "saved pros: managers read" on public.favorite_pros;
create policy "saved pros: managers read" on public.favorite_pros for select to authenticated using (public.can_manage_org(organization_id));
drop policy if exists "saved pros: managers remove" on public.favorite_pros;
create policy "saved pros: managers remove" on public.favorite_pros for delete to authenticated using (public.can_manage_org(organization_id));

-- Only a pro this account has had a price from or hired can be saved.
create or replace function public.save_pro(p_org uuid, p_provider uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.can_manage_org(p_org) then raise exception 'That account is not yours.'; end if;
  if not exists (select 1 from public.quotes q join public.quote_requests j on j.id = q.quote_request_id
                 where j.organization_id = p_org and q.provider_id = p_provider)
     and not exists (select 1 from public.quote_requests j where j.organization_id = p_org and j.claimed_by = p_provider) then
    raise exception 'Save a professional after they have quoted or worked for you.';
  end if;
  insert into public.favorite_pros (organization_id, provider_id) values (p_org, p_provider) on conflict do nothing;
end;
$$;
revoke all on function public.save_pro(uuid, uuid) from public, anon;
grant execute on function public.save_pro(uuid, uuid) to authenticated;

-- Every pro who quoted or worked for the account, with what they did.
create or replace function public.my_org_pros(p_org uuid)
returns table (provider_id uuid, business_name text, listed boolean, prices bigint, jobs bigint, completed bigint,
  spent_cents bigint, last_at timestamptz, saved boolean)
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select j.id, j.claimed_by from public.quote_requests j where j.organization_id = p_org
  ), known as (
    select q.provider_id as id from public.quotes q join mine on mine.id = q.quote_request_id
    union
    select claimed_by from mine where claimed_by is not null
  )
  select p.id, p.business_name, p.status = 'approved',
    (select count(*) from public.quotes q join mine on mine.id = q.quote_request_id where q.provider_id = p.id),
    (select count(*) from public.maintenance_requests m join mine on mine.id = m.quote_request_id where mine.claimed_by = p.id),
    (select count(*) from public.maintenance_requests m join mine on mine.id = m.quote_request_id where mine.claimed_by = p.id and m.status = 'completed'),
    (select coalesce(sum(coalesce(m.final_cost_cents, m.estimated_cost_cents)), 0)::bigint from public.maintenance_requests m
      join mine on mine.id = m.quote_request_id where mine.claimed_by = p.id and m.status = 'completed'),
    (select max(m.updated_at) from public.maintenance_requests m join mine on mine.id = m.quote_request_id where mine.claimed_by = p.id),
    exists (select 1 from public.favorite_pros f where f.organization_id = p_org and f.provider_id = p.id)
  from known join public.providers p on p.id = known.id
  where public.can_manage_org(p_org)
  order by 9 desc, 6 desc, 2;
$$;
revoke all on function public.my_org_pros(uuid) from public, anon;
grant execute on function public.my_org_pros(uuid) to authenticated;
