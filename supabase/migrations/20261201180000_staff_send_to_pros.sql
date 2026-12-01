-- Staff can send a request to chosen pros when a customer calls to say nobody
-- has been in touch. A chosen pro may then see it and send a price, even if the
-- customer's city is not one they listed. The pro is alerted by the same
-- email and app alert as any new lead.

create table if not exists public.lead_sends (
  request_id uuid not null references public.quote_requests (id) on delete cascade,
  provider_id uuid not null references public.providers (id) on delete cascade,
  sent_by uuid not null,
  sent_at timestamptz not null default now(),
  primary key (request_id, provider_id)
);
create index if not exists lead_sends_provider_idx on public.lead_sends (provider_id);
alter table public.lead_sends enable row level security;
revoke all on public.lead_sends from anon, authenticated;
grant select (request_id, provider_id, sent_at) on public.lead_sends to authenticated;
drop policy if exists "pros see what was sent to them" on public.lead_sends;
create policy "pros see what was sent to them" on public.lead_sends for select to authenticated
  using (provider_id in (select p.id from public.providers p where p.auth_user_id = (select auth.uid())));

-- A paused, unapproved or lapsed business gets nothing this way either.
create or replace function public.staff_sent_to_me(p_request uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.lead_sends s
    join public.providers p on p.id = s.provider_id
    where s.request_id = p_request
      and p.auth_user_id = (select auth.uid())
      and p.status = 'approved'
      and p.billing_lapsed_at is null
      and not public.provider_leads_paused(p.plan, p.trial_ends_at));
$$;
revoke all on function public.staff_sent_to_me(uuid) from public, anon;
grant execute on function public.staff_sent_to_me(uuid) to authenticated;

drop policy if exists "providers see sent leads" on public.quote_requests;
create policy "providers see sent leads" on public.quote_requests for select to authenticated
  using (public.staff_sent_to_me(id) and not public.quote_request_is_withheld(id));

drop policy if exists "quotes_provider_insert_sent" on public.quotes;
create policy "quotes_provider_insert_sent" on public.quotes for insert to authenticated
  with check (
    provider_id in (select p.id from public.providers p where p.auth_user_id = (select auth.uid()))
    and public.staff_sent_to_me(quote_request_id));

-- Every approved pro who does this work, with why one cannot be chosen.
create or replace function public.send_options(p_request uuid)
returns table (provider_id uuid, business_name text, phone text, in_city boolean, blocked text, takes_emergency boolean, sent_at timestamptz, alert text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (select public.can_open('quote_requests')) then raise exception 'You do not have access to quote requests.'; end if;
  return query
    select p.id, p.business_name::text, p.phone::text,
      exists (select 1 from public.provider_service_areas a where a.provider_id = p.id and a.city = r.city),
      case
        when p.billing_lapsed_at is not null or public.provider_leads_paused(p.plan, p.trial_ends_at) then 'Plan is not active'
        when not p.accepting_work then 'Not taking new work'
      end,
      (not r.is_emergency or p.accepts_emergency),
      s.sent_at,
      l.status::text
    from public.quote_requests r
    join public.providers p on p.status = 'approved' and public.provider_offers_trade(p.id, r.category_slug)
    left join public.lead_sends s on s.request_id = r.id and s.provider_id = p.id
    left join public.lead_alerts l on l.request_id = r.id and l.provider_id = p.id
    where r.id = p_request
    order by 4 desc, 2;
end;
$$;

create or replace function public.send_request_to_pros(p_request uuid, p_providers uuid[])
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_request public.quote_requests;
  v_provider uuid;
  v_count integer := 0;
begin
  if not (select public.can_open('quote_requests')) then raise exception 'You do not have access to quote requests.'; end if;
  select * into v_request from public.quote_requests where id = p_request;
  if v_request.id is null then raise exception 'That request no longer exists.'; end if;
  if v_request.status <> 'new' or v_request.claimed_by is not null then raise exception 'This request already has a pro or is finished.'; end if;
  if public.quote_request_is_withheld(p_request) then raise exception 'This request is held for review. Check Lead integrity first.'; end if;
  if (select count(*) from public.quotes q where q.quote_request_id = p_request and q.status in ('sent', 'accepted')) >= 4 then
    raise exception 'This request already has four prices.';
  end if;
  if coalesce(cardinality(p_providers), 0) not between 1 and 10 then raise exception 'Choose between 1 and 10 pros.'; end if;

  foreach v_provider in array p_providers loop
    if not exists (
      select 1 from public.providers p where p.id = v_provider and p.status = 'approved' and p.accepting_work
        and p.billing_lapsed_at is null and not public.provider_leads_paused(p.plan, p.trial_ends_at)
        and public.provider_offers_trade(p.id, v_request.category_slug)) then
      raise exception 'One of the pros chosen cannot receive this request. Open the list again.';
    end if;
    -- Pressing the button twice must not email a pro twice.
    continue when exists (select 1 from public.lead_sends s where s.request_id = p_request and s.provider_id = v_provider and s.sent_at > now() - interval '10 minutes');
    insert into public.lead_sends (request_id, provider_id, sent_by) values (p_request, v_provider, (select auth.uid()))
      on conflict (request_id, provider_id) do update set sent_by = excluded.sent_by, sent_at = now();
    insert into public.lead_alerts (request_id, provider_id) values (p_request, v_provider)
      on conflict (request_id, provider_id) do update set status = 'pending', emailed = false, pushed = false, detail = null, sent_at = null, created_at = now();
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.send_options(uuid), public.send_request_to_pros(uuid, uuid[]) from public, anon;
grant execute on function public.send_options(uuid), public.send_request_to_pros(uuid, uuid[]) to authenticated;
