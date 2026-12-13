-- New-job alerts stop when a pro's working hours are over.
--
-- Until now a pro was alerted (email and phone) for every matching job whenever
-- they were approved and accepting work, whatever hours they had published.
-- Now, a pro who has saved weekly hours is alerted for ordinary jobs only while
-- the current time in Akron falls inside those hours. It takes effect with the
-- next once-a-minute check.
--
--   * Emergency jobs are not affected: a pro who opted in to emergencies is
--     alerted at any hour, which is what the opt-in is for.
--   * A pro who has saved no hours at all is not affected either, so nobody who
--     has not set up hours suddenly hears nothing.
--   * A job that arrived while they were closed is still alerted when they open,
--     as long as it is under 3 hours old (the existing window).
--   * Nothing is hidden: the leads list on the dashboard is unchanged.

create or replace function public.provider_open_for_alerts(p_provider uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    not exists (select 1 from public.provider_availability v where v.provider_id = p_provider)
    or exists (
      select 1
      from public.provider_availability v
      where v.provider_id = p_provider
        and v.weekday = extract(dow from (now() at time zone 'America/New_York'))::int
        and v.start_minute <= (extract(hour from (now() at time zone 'America/New_York')) * 60
              + extract(minute from (now() at time zone 'America/New_York')))::int
        and v.end_minute > (extract(hour from (now() at time zone 'America/New_York')) * 60
              + extract(minute from (now() at time zone 'America/New_York')))::int
    );
$$;
revoke all on function public.provider_open_for_alerts(uuid) from public, anon, authenticated;

create or replace function public.queue_lead_alerts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  queued integer;
begin
  with due as (
    select r.id as request_id, p.id as provider_id
    from public.quote_requests r
    join public.provider_service_areas a on a.city = r.city
    join public.providers p on p.id = a.provider_id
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
      -- Ordinary jobs wait for the pro's working hours; emergencies do not.
      and (r.is_emergency or public.provider_open_for_alerts(p.id))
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

revoke all on function public.queue_lead_alerts() from public, anon, authenticated;
grant execute on function public.queue_lead_alerts() to service_role;
