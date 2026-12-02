-- Waiting lists for places FixIt has not opened, and the owner's view of demand
-- by state and city. Customers and contractors can join only where the market is
-- not active; where it is active they use the normal request and sign-up.

create table if not exists public.market_waitlist (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('customer', 'contractor')),
  state text not null references public.service_states (code),
  city text check (city is null or length(btrim(city)) between 2 and 80),
  zip text check (zip is null or zip ~ '^[0-9]{5}$'),
  email text not null check (position('@' in email) > 1 and length(email) <= 254),
  name text check (name is null or length(name) <= 120),
  phone text check (phone is null or length(phone) <= 40),
  business_name text check (business_name is null or length(business_name) <= 150),
  trade text references public.service_categories (slug) on delete set null,
  note text check (note is null or length(note) <= 500),
  user_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index if not exists market_waitlist_once on public.market_waitlist (lower(email), kind, state, lower(coalesce(city, '')));
create index if not exists market_waitlist_place on public.market_waitlist (state, created_at desc);

alter table public.market_waitlist enable row level security;
revoke all on public.market_waitlist from anon, authenticated;
grant insert (kind, state, city, zip, email, name, phone, business_name, trade, note) on public.market_waitlist to anon, authenticated;
grant select, delete on public.market_waitlist to authenticated;

-- Only for places that are not open. The state and city are read in the same
-- way as the rest of the site, so "Austin" in an active state that has not
-- listed it still counts as a place to wait for.
create or replace function public.market_accepts_waitlist(p_state text, p_city text)
returns boolean language sql stable security definer set search_path = ''
as $$ select public.market_status(p_state, p_city) <> 'active'; $$;
revoke all on function public.market_accepts_waitlist(text, text) from public;
grant execute on function public.market_accepts_waitlist(text, text) to anon, authenticated;

drop policy if exists "join a waiting list" on public.market_waitlist;
create policy "join a waiting list" on public.market_waitlist for insert to anon, authenticated
  with check (public.market_accepts_waitlist(state, city));
drop policy if exists "staff read waiting lists" on public.market_waitlist;
create policy "staff read waiting lists" on public.market_waitlist for select to authenticated using ((select public.is_admin()));
drop policy if exists "owner removes waiting list rows" on public.market_waitlist;
create policy "owner removes waiting list rows" on public.market_waitlist for delete to authenticated using ((select public.is_owner()));

create or replace function public.market_waitlist_tidy()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.state := upper(btrim(new.state));
  new.email := lower(btrim(new.email));
  new.city := nullif(regexp_replace(btrim(coalesce(new.city, '')), '\s+', ' ', 'g'), '');
  if (select public.is_admin()) then return new; end if;
  if (select count(*) from public.market_waitlist w where w.email = new.email and w.created_at > now() - interval '1 day') >= 5
     or (select count(*) from public.market_waitlist w where w.created_at > now() - interval '1 hour') >= 120 then
    raise exception 'That is a lot of sign-ups in a short time. Please try again later.';
  end if;
  return new;
end;
$$;
revoke all on function public.market_waitlist_tidy() from public, anon, authenticated;
drop trigger if exists market_waitlist_tidy on public.market_waitlist;
create trigger market_waitlist_tidy before insert on public.market_waitlist
  for each row execute function public.market_waitlist_tidy();

-- Demand and contractors by state and by city, for the owner and staff.
create or replace function public.market_demand()
returns table (state text, city text, status text, customers integer, contractors integer,
               providers_listed integer, providers_approved integer, requests_open integer, requests_total integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then raise exception 'Only dashboard staff may see demand.'; end if;
  return query
    select s.code::text, null::text, s.status::text,
      (select count(*)::int from public.market_waitlist w where w.state = s.code and w.kind = 'customer'),
      (select count(*)::int from public.market_waitlist w where w.state = s.code and w.kind = 'contractor'),
      (select count(distinct a.provider_id)::int from public.provider_service_areas a where a.city like '%, ' || s.code),
      (select count(distinct a.provider_id)::int from public.provider_service_areas a join public.providers p on p.id = a.provider_id
         where a.city like '%, ' || s.code and p.status = 'approved'),
      (select count(*)::int from public.quote_requests q where q.city like '%, ' || s.code and q.status <> 'completed'),
      (select count(*)::int from public.quote_requests q where q.city like '%, ' || s.code)
    from public.service_states s
    where s.status <> 'inactive'
       or exists (select 1 from public.market_waitlist w where w.state = s.code)
       or exists (select 1 from public.service_cities c where c.state = s.code)
    union all
    select p.state::text, p.city::text, coalesce(c.status, 'coming_soon')::text,
      (select count(*)::int from public.market_waitlist w where w.state = p.state and lower(coalesce(w.city, '')) = lower(p.city) and w.kind = 'customer'),
      (select count(*)::int from public.market_waitlist w where w.state = p.state and lower(coalesce(w.city, '')) = lower(p.city) and w.kind = 'contractor'),
      (select count(distinct a.provider_id)::int from public.provider_service_areas a where lower(a.city) = lower(p.label)),
      (select count(distinct a.provider_id)::int from public.provider_service_areas a join public.providers pr on pr.id = a.provider_id
         where lower(a.city) = lower(p.label) and pr.status = 'approved'),
      (select count(*)::int from public.quote_requests q where lower(q.city) = lower(p.label) and q.status <> 'completed'),
      (select count(*)::int from public.quote_requests q where lower(q.city) = lower(p.label))
    from (
      select c2.state, split_part(c2.label, ',', 1) as city, c2.label from public.service_cities c2
      union
      select w.state, w.city, w.city || ', ' || w.state from public.market_waitlist w where w.city is not null
    ) p
    left join public.service_cities c on lower(c.label) = lower(p.label)
    order by 1, 2 nulls first;
end;
$$;
revoke all on function public.market_demand() from public, anon;
grant execute on function public.market_demand() to authenticated;
