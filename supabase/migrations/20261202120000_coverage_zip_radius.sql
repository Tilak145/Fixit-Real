-- Who gets a request: a pro is matched by the cities they listed, by extra ZIP
-- codes they list, or by how far they will travel from their business. Nothing
-- changes for a pro who sets none of the new ones: the city list works as before.

alter table public.providers add column if not exists service_radius_miles integer
  check (service_radius_miles is null or service_radius_miles between 1 and 250);

create table if not exists public.provider_service_zips (
  provider_id uuid not null references public.providers (id) on delete cascade,
  zip text not null check (zip ~ '^[0-9]{5}$'),
  primary key (provider_id, zip)
);
alter table public.provider_service_zips enable row level security;
revoke all on public.provider_service_zips from anon, authenticated;
grant select, insert, delete on public.provider_service_zips to authenticated;
drop policy if exists "pros manage their zips" on public.provider_service_zips;
create policy "pros manage their zips" on public.provider_service_zips for all to authenticated
  using (exists (select 1 from public.providers p where p.id = provider_service_zips.provider_id and p.auth_user_id = (select auth.uid())))
  with check (exists (select 1 from public.providers p where p.id = provider_service_zips.provider_id and p.auth_user_id = (select auth.uid())));
drop policy if exists "staff read zips" on public.provider_service_zips;
create policy "staff read zips" on public.provider_service_zips for select to authenticated using ((select public.is_admin()));
create or replace function public.provider_zips_limit()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.provider_service_zips z where z.provider_id = new.provider_id) >= 100 then
    raise exception 'You can list up to 100 ZIP codes.';
  end if;
  return new;
end;
$$;
revoke all on function public.provider_zips_limit() from public, anon, authenticated;
drop trigger if exists provider_service_zips_limit on public.provider_service_zips;
create trigger provider_service_zips_limit before insert on public.provider_service_zips
  for each row execute function public.provider_zips_limit();

-- The ZIP code of a request, read from the address the customer gave.
alter table public.quote_requests add column if not exists zip text;
create or replace function public.address_zip(p_address text)
returns text language sql immutable set search_path = ''
as $$
  -- Only a ZIP at the very end of the address, as "..., OH 44308" or "...-1234".
  select substring(coalesce(p_address, '') from '(?:^|[\s,])([0-9]{5})(?:-[0-9]{4})?\s*$');
$$;create or replace function public.quote_requests_set_zip()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.zip := public.address_zip(new.customer_address);
  return new;
end;
$$;
drop trigger if exists quote_requests_a_zip on public.quote_requests;
create trigger quote_requests_a_zip before insert or update of customer_address on public.quote_requests
  for each row execute function public.quote_requests_set_zip();
update public.quote_requests set zip = public.address_zip(customer_address) where zip is null and customer_address is not null;

-- One answer to "does this pro cover this request", used everywhere a request
-- is shown to or priced by a pro.
create or replace function public.provider_covers(p_provider uuid, p_city text, p_request uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.provider_service_areas a where a.provider_id = p_provider and a.city = p_city)
    or exists (
      select 1 from public.provider_service_zips z join public.quote_requests r on r.id = p_request
      where z.provider_id = p_provider and r.zip = z.zip)
    or exists (
      select 1 from public.providers pr join public.quote_requests r on r.id = p_request
      where pr.id = p_provider and pr.service_radius_miles is not null
        and public.miles_between(pr.lat, pr.lng, public.request_origin_lat(r), public.request_origin_lng(r)) <= pr.service_radius_miles);
$$;
revoke all on function public.provider_covers(uuid, text, uuid) from public, anon;
grant execute on function public.provider_covers(uuid, text, uuid) to authenticated;

drop policy if exists "providers see matching leads" on public.quote_requests;
create policy "providers see matching leads" on public.quote_requests for select using (
  (
    exists (
      select 1 from public.providers p
      cross join lateral public.plan_entitlements(p.plan) e (max_cities, max_categories, placement, first_pick_minutes)
      where p.auth_user_id = (select auth.uid())
        and p.status = 'approved'
        and not public.provider_leads_paused(p.plan, p.trial_ends_at)
        and p.billing_lapsed_at is null
        and public.provider_offers_trade(p.id, quote_requests.category_slug)
        and public.provider_covers(p.id, quote_requests.city, quote_requests.id)
        and p.accepting_work
        and (quote_requests.is_emergency = false or p.accepts_emergency)
        and (quote_requests.is_emergency or quote_requests.created_at <= now() - make_interval(mins => e.first_pick_minutes)))
    and not public.quote_request_is_withheld(id)
  )
  or claimed_by in (select providers.id from public.providers where providers.auth_user_id = (select auth.uid()))
);

drop policy if exists "quotes_provider_insert" on public.quotes;
create policy "quotes_provider_insert" on public.quotes for insert to authenticated
  with check (
    provider_id in (select providers.id from public.providers where providers.auth_user_id = (select auth.uid()))
    and exists (
      select 1 from public.quote_requests q
      join public.providers p on p.auth_user_id = (select auth.uid())
      where q.id = quotes.quote_request_id
        and public.provider_offers_trade(p.id, q.category_slug)
        and public.provider_covers(p.id, q.city, q.id)
        and (p.accepting_work or q.claimed_by = p.id)));

create or replace function public.queue_lead_alerts()
returns integer language plpgsql security definer set search_path = ''
as $$
declare queued integer;
begin
  with due as (
    select r.id as request_id, p.id as provider_id
    from public.quote_requests r
    join public.providers p on public.provider_covers(p.id, r.city, r.id)
    cross join lateral public.plan_entitlements(p.plan) e (max_cities, max_categories, placement, first_pick_minutes)
    where r.status = 'new'
      and r.claimed_by is null
      and r.created_at > now() - interval '3 hours'
      and p.status = 'approved'
      and p.accepting_work and p.billing_lapsed_at is null
      and not public.provider_leads_paused(p.plan, p.trial_ends_at)
      and public.provider_offers_trade(p.id, r.category_slug)
      and (r.is_emergency = false or p.accepts_emergency)
      and (r.is_emergency or r.created_at <= now() - make_interval(mins => e.first_pick_minutes))
      and not public.quote_request_is_withheld(r.id)
  ), added as (
    insert into public.lead_alerts (request_id, provider_id)
    select request_id, provider_id from due
    on conflict do nothing
    returning 1
  )
  select count(*) into queued from added;
  return queued;
end;
$$;
