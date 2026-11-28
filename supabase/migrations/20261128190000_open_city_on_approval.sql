-- A city marked "coming soon" opens by itself once an approved professional
-- serves it: when a business is approved, or when an approved business adds the
-- city. Only staff can approve, so a sign-up alone opens nothing. A city stays
-- open afterwards; the owner can close it again on the Cities screen.

create or replace function public.open_cities_of_approved_pro()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    update public.service_cities c set is_active = true
    where not c.is_active
      and c.label in (select a.city from public.provider_service_areas a where a.provider_id = new.id);
  end if;
  return null;
end;
$$;
revoke all on function public.open_cities_of_approved_pro() from public, anon, authenticated;
drop trigger if exists providers_open_cities on public.providers;
create trigger providers_open_cities after update of status on public.providers
  for each row execute function public.open_cities_of_approved_pro();

create or replace function public.open_city_added_by_approved_pro()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.service_cities c set is_active = true
  where not c.is_active and c.label = new.city
    and exists (select 1 from public.providers p where p.id = new.provider_id and p.status = 'approved');
  return null;
end;
$$;
revoke all on function public.open_city_added_by_approved_pro() from public, anon, authenticated;
drop trigger if exists provider_areas_open_city on public.provider_service_areas;
create trigger provider_areas_open_city after insert on public.provider_service_areas
  for each row execute function public.open_city_added_by_approved_pro();
