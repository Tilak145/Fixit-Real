-- Markets: every US state, each with a status the owner sets. Nothing here
-- opens a new market: Ohio stays active, every other state starts inactive, and
-- only the owner can change a status.
--
-- Status for a state or a city:
--   active       customers can pick it and pros are matched there
--   coming_soon  shown as on its way; people can join a waiting list
--   inactive     not offered at all; people can still join a waiting list
-- A city is open to the public only when its own status AND its state are active.

create table if not exists public.service_states (
  code text primary key check (code ~ '^[A-Z]{2}$'),
  name text not null,
  status text not null default 'inactive' check (status in ('active', 'coming_soon', 'inactive')),
  timezone text not null default 'America/New_York',
  status_changed_at timestamptz not null default now()
);
alter table public.service_states enable row level security;
revoke all on public.service_states from anon, authenticated;
grant select on public.service_states to anon, authenticated;
grant update (status, timezone) on public.service_states to authenticated;
drop policy if exists "states are public" on public.service_states;
create policy "states are public" on public.service_states for select to anon, authenticated using (true);
drop policy if exists "owner sets states" on public.service_states;
create policy "owner sets states" on public.service_states for update to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

insert into public.service_states (code, name, timezone, status) values
  ('AL','Alabama','America/Chicago','inactive'), ('AK','Alaska','America/Anchorage','inactive'),
  ('AZ','Arizona','America/Phoenix','inactive'), ('AR','Arkansas','America/Chicago','inactive'),
  ('CA','California','America/Los_Angeles','inactive'), ('CO','Colorado','America/Denver','inactive'),
  ('CT','Connecticut','America/New_York','inactive'), ('DE','Delaware','America/New_York','inactive'),
  ('DC','District of Columbia','America/New_York','inactive'), ('FL','Florida','America/New_York','inactive'),
  ('GA','Georgia','America/New_York','inactive'), ('HI','Hawaii','Pacific/Honolulu','inactive'),
  ('ID','Idaho','America/Boise','inactive'), ('IL','Illinois','America/Chicago','inactive'),
  ('IN','Indiana','America/Indiana/Indianapolis','inactive'), ('IA','Iowa','America/Chicago','inactive'),
  ('KS','Kansas','America/Chicago','inactive'), ('KY','Kentucky','America/New_York','inactive'),
  ('LA','Louisiana','America/Chicago','inactive'), ('ME','Maine','America/New_York','inactive'),
  ('MD','Maryland','America/New_York','inactive'), ('MA','Massachusetts','America/New_York','inactive'),
  ('MI','Michigan','America/Detroit','inactive'), ('MN','Minnesota','America/Chicago','inactive'),
  ('MS','Mississippi','America/Chicago','inactive'), ('MO','Missouri','America/Chicago','inactive'),
  ('MT','Montana','America/Denver','inactive'), ('NE','Nebraska','America/Chicago','inactive'),
  ('NV','Nevada','America/Los_Angeles','inactive'), ('NH','New Hampshire','America/New_York','inactive'),
  ('NJ','New Jersey','America/New_York','inactive'), ('NM','New Mexico','America/Denver','inactive'),
  ('NY','New York','America/New_York','inactive'), ('NC','North Carolina','America/New_York','inactive'),
  ('ND','North Dakota','America/Chicago','inactive'), ('OH','Ohio','America/New_York','active'),
  ('OK','Oklahoma','America/Chicago','inactive'), ('OR','Oregon','America/Los_Angeles','inactive'),
  ('PA','Pennsylvania','America/New_York','inactive'), ('RI','Rhode Island','America/New_York','inactive'),
  ('SC','South Carolina','America/New_York','inactive'), ('SD','South Dakota','America/Chicago','inactive'),
  ('TN','Tennessee','America/Chicago','inactive'), ('TX','Texas','America/Chicago','inactive'),
  ('UT','Utah','America/Denver','inactive'), ('VT','Vermont','America/New_York','inactive'),
  ('VA','Virginia','America/New_York','inactive'), ('WA','Washington','America/Los_Angeles','inactive'),
  ('WV','West Virginia','America/New_York','inactive'), ('WI','Wisconsin','America/Chicago','inactive'),
  ('WY','Wyoming','America/Denver','inactive')
on conflict (code) do nothing;

-- Cities keep their own status; is_active stays as the one flag the rest of the
-- site already reads, and is now worked out from the city and its state.
alter table public.service_cities add column if not exists status text;
update public.service_cities set status = case when is_active then 'active' else 'coming_soon' end where status is null;
alter table public.service_cities alter column status set default 'coming_soon';
alter table public.service_cities alter column status set not null;
alter table public.service_cities drop constraint if exists service_cities_status_check;
alter table public.service_cities add constraint service_cities_status_check check (status in ('active', 'coming_soon', 'inactive'));
update public.service_cities set state = upper(btrim(state)) where state is distinct from upper(btrim(state));
-- A city whose state was never written takes it from its label ("Akron, OH").
update public.service_cities set state = upper(substring(label from ',\s*([A-Za-z]{2})\s*$')) where coalesce(state, '') = '';
insert into public.service_states (code, name)
  select distinct c.state, c.state from public.service_cities c
  where c.state ~ '^[A-Z]{2}$' and not exists (select 1 from public.service_states s where s.code = c.state);

create or replace function public.service_city_effective()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.is_active := new.status = 'active'
    and exists (select 1 from public.service_states s where s.code = new.state and s.status = 'active');
  return new;
end;
$$;
revoke all on function public.service_city_effective() from public, anon, authenticated;
drop trigger if exists service_cities_effective on public.service_cities;
create trigger service_cities_effective before insert or update on public.service_cities
  for each row execute function public.service_city_effective();

-- Changing a state recalculates every city in it. The cities are recalculated
-- after the state's new status is saved, so they read the new value.
create or replace function public.service_state_stamp()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status then new.status_changed_at := now(); end if;
  return new;
end;
$$;
create or replace function public.service_state_changed()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    update public.service_cities set status = status where state = new.code;
  end if;
  return null;
end;
$$;
revoke all on function public.service_state_stamp(), public.service_state_changed() from public, anon, authenticated;
drop trigger if exists service_states_changed on public.service_states;
drop trigger if exists service_states_stamp on public.service_states;
create trigger service_states_stamp before update on public.service_states
  for each row execute function public.service_state_stamp();
create trigger service_states_changed after update on public.service_states
  for each row execute function public.service_state_changed();

-- Make sure the effective flag matches today's rule, with Ohio untouched.
update public.service_cities set status = status;

-- A pro being approved may open a "coming soon" city, as before, but only inside
-- a state the owner has already opened. Inactive cities never open this way.
create or replace function public.open_cities_of_approved_pro()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    update public.service_cities c set status = 'active'
    where c.status = 'coming_soon'
      and exists (select 1 from public.service_states s where s.code = c.state and s.status = 'active')
      and c.label in (select a.city from public.provider_service_areas a where a.provider_id = new.id);
  end if;
  return null;
end;
$$;

create or replace function public.open_city_added_by_approved_pro()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.service_cities c set status = 'active'
  where c.status = 'coming_soon' and c.label = new.city
    and exists (select 1 from public.service_states s where s.code = c.state and s.status = 'active')
    and exists (select 1 from public.providers p where p.id = new.provider_id and p.status = 'approved');
  return null;
end;
$$;

-- The status of any place, for the pages that decide what to show.
create or replace function public.market_status(p_state text, p_city text default null)
returns text language sql stable security definer set search_path = ''
as $$
  select case
    when s.code is null then 'inactive'
    when p_city is null or btrim(p_city) = '' then s.status
    when s.status <> 'active' then s.status
    else coalesce((select c.status from public.service_cities c
      where lower(c.label) = lower(case when position(',' in p_city) > 0 then btrim(p_city) else btrim(p_city) || ', ' || s.code end) limit 1), 'coming_soon')
  end
  from (select 1) one left join public.service_states s on s.code = upper(btrim(p_state));
$$;
revoke all on function public.market_status(text, text) from public;
grant execute on function public.market_status(text, text) to anon, authenticated;

-- Owner changes are written to the activity trail.
drop trigger if exists log_activity on public.service_states;
create trigger log_activity after update on public.service_states for each row execute function public.log_activity();
drop trigger if exists log_activity on public.service_cities;
create trigger log_activity after insert or update or delete on public.service_cities for each row execute function public.log_activity();
